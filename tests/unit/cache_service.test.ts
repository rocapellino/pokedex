import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  connectRedis,
  closeRedis,
  isCacheConnected,
  getRedisClient,
  invalidateCache,
  consumeDistributedRateLimit,
  setRevokedJti,
  isJtiRevokedInRedis,
} from '../../apps/backend/src/services/cache.js';

test('⚡ CacheService [Unit]: estado desconectado por defecto y no-op seguro', async () => {
  // Aseguramos estado cerrado
  await closeRedis();

  assert.equal(isCacheConnected(), false);
  assert.equal(getRedisClient(), null);

  // InvalidateCache no debe lanzar excepciones sin conexión
  await assert.doesNotReject(async () => {
    await invalidateCache();
    await invalidateCache(25);
  });
});

test('⚡ CacheService [Unit]: rate limiter distribuido retorna null (fallback) sin Redis', async () => {
  await closeRedis();

  const rateLimitResult = await consumeDistributedRateLimit('192.168.1.100', 10, 60000);
  assert.equal(rateLimitResult, null, 'Debe retornar null para que el middleware use rate limit en memoria');
});

test('⚡ CacheService [Unit]: operaciones de revocación de JTI retornan falsy/null sin conexión', async () => {
  await closeRedis();

  // setRevokedJti retorna false
  const setResult = await setRevokedJti('0123456789abcdef0123456789abcdef', 3600);
  assert.equal(setResult, false);

  // jti vacío retorna false de inmediato
  const emptySetResult = await setRevokedJti('', 3600);
  assert.equal(emptySetResult, false);

  // isJtiRevokedInRedis retorna null (indica que Redis no está disponible)
  const isRevokedResult = await isJtiRevokedInRedis('0123456789abcdef0123456789abcdef');
  assert.equal(isRevokedResult, null);

  // jti vacío retorna null
  const emptyRevokedResult = await isJtiRevokedInRedis('');
  assert.equal(emptyRevokedResult, null);
});

test('⚡ CacheService [Unit]: connectRedis sin variables de entorno retorna false inmediatamente', async () => {
  const origUrl = process.env.REDIS_URL;
  const origHost = process.env.REDIS_HOST;

  try {
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;

    const connected = await connectRedis();
    assert.equal(connected, false);
    assert.equal(isCacheConnected(), false);
  } finally {
    if (origUrl) process.env.REDIS_URL = origUrl;
    if (origHost) process.env.REDIS_HOST = origHost;
  }
});

test('⚡ CacheService [Unit]: closeRedis es idempotente y seguro ante invocaciones repetidas', async () => {
  await assert.doesNotReject(async () => {
    await closeRedis();
    await closeRedis();
    await closeRedis();
  });
  assert.equal(isCacheConnected(), false);
  assert.equal(getRedisClient(), null);
});

test('⚡ CacheService [Unit]: evento close tardío del cliente anterior no invalida la nueva conexión', async () => {
  const origUrl = process.env.REDIS_URL;
  const origHost = process.env.REDIS_HOST;
  const sockets = new Set<net.Socket>();
  const timers: NodeJS.Timeout[] = [];

  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    let buffer = '';

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      while (buffer.length > 0) {
        let args: string[] = [];
        if (buffer.startsWith('*')) {
          const headerEnd = buffer.indexOf('\r\n');
          if (headerEnd === -1) return;
          const count = Number.parseInt(buffer.slice(1, headerEnd), 10);
          let pos = headerEnd + 2;
          let complete = true;
          for (let i = 0; i < count; i++) {
            const lenEnd = buffer.indexOf('\r\n', pos);
            if (lenEnd === -1) {
              complete = false;
              break;
            }
            const len = Number.parseInt(buffer.slice(pos + 1, lenEnd), 10);
            const dataStart = lenEnd + 2;
            const dataEnd = dataStart + len;
            if (buffer.length < dataEnd + 2) {
              complete = false;
              break;
            }
            args.push(buffer.slice(dataStart, dataEnd));
            pos = dataEnd + 2;
          }
          if (!complete) return;
          buffer = buffer.slice(pos);
        } else {
          const lineEnd = buffer.indexOf('\r\n');
          if (lineEnd === -1) return;
          args = buffer.slice(0, lineEnd).trim().split(/\s+/);
          buffer = buffer.slice(lineEnd + 2);
        }

        const cmd = (args[0] ?? '').toUpperCase();
        if (cmd === 'INFO') {
          socket.write('$0\r\n\r\n');
        } else if (cmd === 'PING') {
          socket.write('+PONG\r\n');
        } else if (cmd === 'QUIT') {
          socket.write('+OK\r\n');
          const timer = setTimeout(() => {
            if (!socket.destroyed) socket.end();
          }, 60);
          timers.push(timer);
        } else if (cmd.length > 0) {
          socket.write('+OK\r\n');
        }
      }
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');

  try {
    process.env.REDIS_URL = `redis://127.0.0.1:${address.port}`;
    delete process.env.REDIS_HOST;

    assert.equal(await connectRedis(), true);
    await closeRedis();
    assert.equal(await connectRedis(), true);

    await new Promise((resolve) => setTimeout(resolve, 150));

    assert.equal(isCacheConnected(), true, 'El evento close tardío del primer cliente no debe desconectar al nuevo');
    assert.ok(getRedisClient() !== null, 'El nuevo cliente Redis debe seguir registrado tras el close tardío');
  } finally {
    await closeRedis();
    for (const timer of timers) clearTimeout(timer);
    for (const socket of sockets) socket.destroy();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (origUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = origUrl;
    if (origHost === undefined) delete process.env.REDIS_HOST;
    else process.env.REDIS_HOST = origHost;
  }
});
