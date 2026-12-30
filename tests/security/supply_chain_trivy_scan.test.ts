import { test } from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import * as yaml from 'js-yaml';
import { ROOT_DIR } from '../helpers/repo.js';

/**
 * Normaliza una referencia de imagen a su forma canónica `repository:tag@sha256:...`.
 */
function canonicalImageRef(repository: string, tag: string, digest?: string): string {
  const found = digest?.match(/(sha256:[a-f0-9]{64})$/)?.[1] ?? tag.match(/@?(sha256:[a-f0-9]{64})$/)?.[1];
  const cleanTag = tag.replace(/@sha256:[a-f0-9]{64}$/, '');
  return found ? `${repository}:${cleanTag}@${found}` : `${repository}:${cleanTag}`;
}

/** Extrae `repository` + `tag` + `digest` de una ruta de objeto en values.yaml. */
function readDeployedImage(values: Record<string, any>, pathParts: string[]): string | null {
  let node: any = values;
  for (const part of pathParts) {
    node = node?.[part];
    if (!node) return null;
  }
  const img = node.image;
  if (!img?.repository || !img?.tag) return null;
  return canonicalImageRef(String(img.repository), String(img.tag), img.digest ? String(img.digest) : undefined);
}

/** Extrae las referencias del matrix `image:` del workflow de Trivy. */
function readScannedImages(workflow: string): string[] {
  const matrixBlock = workflow.slice(workflow.indexOf('matrix:'));
  const imageBlock = matrixBlock.slice(matrixBlock.indexOf('image:'));
  const end = imageBlock.indexOf('\n    steps:');
  const scoped = end === -1 ? imageBlock : imageBlock.slice(0, end);
  return [...scoped.matchAll(/-\s*'([^']+)'/g)].map((m) => m[1]);
}

test('🚨 WF-001: el scan de Trivy cubre exactamente las imágenes que el Chart despliega', () => {
  const values = yaml.load(fs.readFileSync(path.join(ROOT_DIR, 'infra/helm/pokedex/values.yaml'), 'utf-8')) as Record<
    string,
    any
  >;
  const workflow = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/security-trivy.yaml'), 'utf-8');

  // `backup` es la imagen de los CronJobs de backup y DR Verify (`backup.image`):
  // difiere de `postgresql.image` porque necesita el CLI openssl.
  // `backup.gdrive` es la imagen de rclone para sincronización off-site.
  const deployed = [['postgresql'], ['redis'], ['pgbouncer'], ['backup'], ['backup', 'gdrive']]
    .map((parts) => readDeployedImage(values, parts))
    .filter((v): v is string => v !== null);

  assert.equal(deployed.length, 5, 'values.yaml debe declarar las 5 imágenes de infraestructura');

  const scanned = readScannedImages(workflow);
  assert.equal(scanned.length, 5, 'El matrix de Trivy debe escanear las 5 imágenes');

  for (const image of deployed) {
    assert.ok(
      scanned.includes(image),
      `El scan de Trivy debe incluir la imagen desplegada ${image}. Revisar el matrix de security-trivy.yaml.`,
    );
  }
  for (const image of scanned) {
    assert.ok(
      deployed.includes(image),
      `El scan de Trivy escanea ${image}, que NO es la imagen desplegada (falso positivo de seguridad).`,
    );
  }
});

test('🚨 WF-001: las imágenes escaneadas están fijadas por digest inmutable', () => {
  const workflow = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/security-trivy.yaml'), 'utf-8');
  const scanned = readScannedImages(workflow);

  assert.equal(scanned.length, 5);
  for (const image of scanned) {
    assert.match(
      image,
      /^[^:@]+:[a-z0-9._-]+@sha256:[a-f0-9]{64}$/i,
      `${image} debe fijarse por tag y digest (repo:tag@sha256:...): Renovate necesita el tag para distinguir variantes y el digest evita etiquetas móviles`,
    );
  }
  assert.doesNotMatch(
    scanned.join('\n'),
    /edoburu/,
    'El repositorio despliega la imagen oficial pgbouncer/pgbouncer, no edoburu/pgbouncer',
  );
});
