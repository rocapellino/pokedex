// ==============================================================================
// Repositorio de Dominio Pokémon (Drizzle ORM con Fallback Resiliente en Memoria)
// ==============================================================================
import { eq, ilike, and, or, asc, count, sql } from 'drizzle-orm';
import type { MegaEvolution, Pokemon, PokemonClassification } from '../types.js';
import type { SampleTextAlignment, SampleTextSnapshot } from '../data/seed-catalog.js';
import { initialPokemons } from '../data/initialPokemons.js';
import { logger } from '../utils/logger.js';
import { pokedexEntries } from '../db/index.js';
import { getDrizzleDb, isPgConnectedStatus, isPgConfigured, incrementPgCount, decrementPgCount } from './postgres.js';
import { invalidateCache, getRedisClient, isCacheConnected } from './cache.js';

// Almacén en memoria sincronizado como fallback resiliente
const memoryMap = new Map<number, Pokemon>();
for (const p of initialPokemons) {
  memoryMap.set(p.id, JSON.parse(JSON.stringify(p)));
}
let inMemorySequence = initialPokemons.reduce((max, p) => Math.max(max, p.id), 1008);

export class DatabaseUnavailableError extends Error {
  constructor(message = 'Base de datos PostgreSQL temporalmente no disponible (Fail-Closed).') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export function getMemoryMapSize(): number {
  return memoryMap.size;
}

export function isWritableStorageAvailable(): boolean {
  if (isPgConfigured()) {
    return isPgConnectedStatus() && getDrizzleDb() !== null;
  }
  return true;
}

export async function getAllPokemons(
  options: { limit?: number; offset?: number; type?: string; search?: string } = {},
): Promise<{ total: number; pokemons: Pokemon[] }> {
  const { limit = 20, offset = 0, type, search } = options;
  const redis = getRedisClient();
  const hasRedis = isCacheConnected() && redis !== null;

  // 1. Intentar consultar caché de Redis para listados con versionado O(1)
  let listCacheKey = '';
  if (hasRedis) {
    try {
      const version = (await redis.get('pokedex:list_version')) || '1';
      listCacheKey = `pokedex:list:v${version}:${(type || 'all').toLowerCase()}:${(search || 'all').toLowerCase()}:${limit}:${offset}`;
      const cached = await redis.get(listCacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      // Degradar silenciosamente ante fallo de lectura de Redis
    }
  }

  let resultData: { total: number; pokemons: Pokemon[] } | null = null;
  const drizzleDb = getDrizzleDb();
  let fromDb = false;

  // 2. Intentar consultar PostgreSQL vía Drizzle ORM
  if (isPgConnectedStatus() && drizzleDb) {
    try {
      const conditions = [];
      if (type) {
        conditions.push(
          or(
            ilike(pokedexEntries.tipo, type),
            sql`EXISTS (SELECT 1 FROM jsonb_array_elements_text(${pokedexEntries.data}->'tipos') elem WHERE elem ILIKE ${type})`,
          ),
        );
      }
      if (search) {
        conditions.push(ilike(pokedexEntries.nombre, `%${search}%`));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const [countRow] = await drizzleDb.select({ total: count() }).from(pokedexEntries).where(whereClause);
      const total = Number(countRow?.total ?? 0);

      const rows = await drizzleDb
        .select({ data: pokedexEntries.data })
        .from(pokedexEntries)
        .where(whereClause)
        .orderBy(asc(pokedexEntries.id))
        .limit(limit)
        .offset(offset);

      const pokemons = rows.map((r) => r.data);
      resultData = { total, pokemons };
      fromDb = true;
    } catch (err) {
      logger.error('[Storage: PostgreSQL Error] Fallo al consultar base de datos', { error: err });
    }
  }

  // Fail-Closed (ADR-027): en producción, si la base de datos está configurada pero inaccesible,
  // denegar la petición para prevenir servir datos inconsistentes o desactualizados.
  if (!fromDb && isPgConfigured() && process.env.NODE_ENV === 'production') {
    throw new DatabaseUnavailableError();
  }

  // 3. Fallback a Memoria si PostgreSQL no está configurado (modo desarrollo local sin base de datos)
  if (!resultData) {
    let list = Array.from(memoryMap.values());
    if (type) {
      list = list.filter(
        (p) =>
          p.tipo.toLowerCase() === type.toLowerCase() || p.tipos?.some((t) => t.toLowerCase() === type.toLowerCase()),
      );
    }
    if (search) {
      list = list.filter((p) => p.nombre.toLowerCase().includes(search.toLowerCase()));
    }
    list.sort((a, b) => a.id - b.id);
    const total = list.length;
    const pokemons = list.slice(offset, offset + limit);
    resultData = { total, pokemons };
  }

  // 4. Poblar caché de Redis con TTL de 60 segundos ÚNICAMENTE si provino de la base de datos real (AUD-DB-FAILOPEN-001)
  if (fromDb && hasRedis && resultData && listCacheKey) {
    redis.setex(listCacheKey, 60, JSON.stringify(resultData)).catch(() => {});
  }

  return resultData;
}

export async function getPokemonById(id: number): Promise<Pokemon | null> {
  const redis = getRedisClient();
  const hasRedis = isCacheConnected() && redis !== null;

  // Intentar caché de Redis primero
  const cacheKey = `pokedex:item:${id}`;
  if (hasRedis) {
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch {
      // Ignorar error de lectura de cache
    }
  }

  const drizzleDb = getDrizzleDb();
  let dbQueried = false;

  // Consultar PostgreSQL vía Drizzle ORM
  if (isPgConnectedStatus() && drizzleDb) {
    try {
      dbQueried = true;
      const [entry] = await drizzleDb
        .select({ data: pokedexEntries.data })
        .from(pokedexEntries)
        .where(eq(pokedexEntries.id, id))
        .limit(1);

      if (entry) {
        const item = entry.data;
        // Guardar en caché Redis por 5 minutos
        if (hasRedis) {
          redis.setex(cacheKey, 300, JSON.stringify(item)).catch(() => {});
        }
        return item;
      }
      return null;
    } catch (err) {
      logger.error('[Storage: PostgreSQL Error] Fallo al consultar Pokémon por ID', { error: err });
      dbQueried = false;
    }
  }

  // Fail-Closed (ADR-027): en producción, si la base de datos está configurada pero inaccesible,
  // denegar con error fail-closed para prevenir falsos 404 o fallback desactualizado.
  if (!dbQueried && isPgConfigured() && process.env.NODE_ENV === 'production') {
    throw new DatabaseUnavailableError();
  }

  // Fallback a Memoria únicamente en desarrollo local sin DB.
  // IMPORTANTE: NUNCA se cachea en Redis un fallback de memoria para evitar envenenamiento de caché (AUD-DB-FAILOPEN-001).
  const found = memoryMap.get(id) || null;
  return found;
}

/**
 * IDs presentes en el almacenamiento de verdad (PostgreSQL o, sin él, memoria).
 * Lo usa el seed job para insertar solo las entradas que faltan sin pisar
 * las ediciones hechas desde el backoffice.
 */
export async function listPersistedPokemonIds(): Promise<Set<number>> {
  const drizzleDb = getDrizzleDb();
  if (isPgConnectedStatus() && drizzleDb) {
    const rows = await drizzleDb.select({ id: pokedexEntries.id }).from(pokedexEntries);
    return new Set(rows.map((row) => row.id));
  }
  return new Set(memoryMap.keys());
}

/**
 * Megaevoluciones persistidas por ID (solo entradas que las tienen). Lo usa el seed job
 * para decidir qué filas existentes enriquecer.
 */
export async function listPersistedMegaEvolutions(): Promise<Map<number, MegaEvolution[]>> {
  const drizzleDb = getDrizzleDb();
  const result = new Map<number, MegaEvolution[]>();
  if (isPgConnectedStatus() && drizzleDb) {
    const rows = await drizzleDb
      .select({ id: pokedexEntries.id, megas: sql<MegaEvolution[] | null>`${pokedexEntries.data}->'megaevoluciones'` })
      .from(pokedexEntries);
    for (const row of rows) {
      if (Array.isArray(row.megas) && row.megas.length > 0) result.set(row.id, row.megas);
    }
    return result;
  }
  for (const [id, pokemon] of memoryMap) {
    if (pokemon.megaevoluciones && pokemon.megaevoluciones.length > 0) result.set(id, pokemon.megaevoluciones);
  }
  return result;
}

/**
 * Reemplaza SOLO las megaevoluciones de una entrada ya persistida, sin tocar el resto de sus
 * campos (las ediciones del backoffice se conservan). En PostgreSQL usa `jsonb_set` en una
 * sola sentencia, sin ciclo leer-modificar-escribir. Devuelve `false` si la entrada no existe.
 */
export async function setPokemonMegaEvolutions(id: number, megaevoluciones: MegaEvolution[]): Promise<boolean> {
  const drizzleDb = getDrizzleDb();
  if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
    throw new Error('Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.');
  }

  if (isPgConnectedStatus() && drizzleDb) {
    const updatedRows = await drizzleDb
      .update(pokedexEntries)
      .set({
        data: sql`jsonb_set(${pokedexEntries.data}, '{megaevoluciones}', ${JSON.stringify(megaevoluciones)}::jsonb, true)`,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(pokedexEntries.id, id))
      .returning({ id: pokedexEntries.id });
    if (updatedRows.length === 0) return false;
  } else if (!memoryMap.has(id)) {
    return false;
  }

  const inMemory = memoryMap.get(id);
  if (inMemory) memoryMap.set(id, { ...inMemory, megaevoluciones });
  await invalidateCache(id);
  return true;
}

/**
 * Clasificación (`legendario` / `mitico`) persistida por ID, solo para las entradas que la tienen.
 * Lo usa el seed job para decidir qué filas existentes enriquecer.
 */
export async function listPersistedClassifications(): Promise<Map<number, PokemonClassification>> {
  const drizzleDb = getDrizzleDb();
  const result = new Map<number, PokemonClassification>();
  if (isPgConnectedStatus() && drizzleDb) {
    const rows = await drizzleDb
      .select({ id: pokedexEntries.id, clase: sql<string | null>`${pokedexEntries.data}->>'clasificacion'` })
      .from(pokedexEntries);
    for (const row of rows) {
      if (row.clase === 'legendario' || row.clase === 'mitico') result.set(row.id, row.clase);
    }
    return result;
  }
  for (const [id, pokemon] of memoryMap) {
    if (pokemon.clasificacion) result.set(id, pokemon.clasificacion);
  }
  return result;
}

/**
 * Fija SOLO la clasificación de una entrada ya persistida, sin tocar el resto de sus campos
 * (las ediciones del backoffice se conservan). En PostgreSQL usa `jsonb_set` en una sola
 * sentencia. Devuelve `false` si la entrada no existe.
 */
export async function setPokemonClassification(id: number, clasificacion: PokemonClassification): Promise<boolean> {
  const drizzleDb = getDrizzleDb();
  if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
    throw new Error('Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.');
  }

  if (isPgConnectedStatus() && drizzleDb) {
    const updatedRows = await drizzleDb
      .update(pokedexEntries)
      .set({
        data: sql`jsonb_set(${pokedexEntries.data}, '{clasificacion}', ${JSON.stringify(clasificacion)}::jsonb, true)`,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(pokedexEntries.id, id))
      .returning({ id: pokedexEntries.id });
    if (updatedRows.length === 0) return false;
  } else if (!memoryMap.has(id)) {
    return false;
  }

  const inMemory = memoryMap.get(id);
  if (inMemory) memoryMap.set(id, { ...inMemory, clasificacion });
  await invalidateCache(id);
  return true;
}

/**
 * Textos (`descripcion`, `categoria` y `habilidades`) persistidos por ID. Lo usa el seed job
 * para detectar filas que aún conservan valores heredados de la muestra inicial.
 */
export async function listPersistedSampleTexts(): Promise<Map<number, SampleTextSnapshot>> {
  const drizzleDb = getDrizzleDb();
  const result = new Map<number, SampleTextSnapshot>();
  if (isPgConnectedStatus() && drizzleDb) {
    const rows = await drizzleDb
      .select({
        id: pokedexEntries.id,
        descripcion: sql<string | null>`${pokedexEntries.data}->'caracteristicas'->>'descripcion'`,
        categoria: sql<string | null>`${pokedexEntries.data}->'caracteristicas'->>'categoria'`,
        habilidades: sql<string[] | null>`${pokedexEntries.data}->'habilidades'`,
      })
      .from(pokedexEntries);
    for (const row of rows) {
      result.set(row.id, {
        ...(typeof row.descripcion === 'string' ? { descripcion: row.descripcion } : {}),
        ...(typeof row.categoria === 'string' ? { categoria: row.categoria } : {}),
        ...(Array.isArray(row.habilidades) ? { habilidades: row.habilidades } : {}),
      });
    }
    return result;
  }
  for (const [id, pokemon] of memoryMap) {
    result.set(id, {
      ...(pokemon.caracteristicas.descripcion !== undefined
        ? { descripcion: pokemon.caracteristicas.descripcion }
        : {}),
      ...(pokemon.caracteristicas.categoria !== undefined ? { categoria: pokemon.caracteristicas.categoria } : {}),
      ...(pokemon.habilidades !== undefined ? { habilidades: pokemon.habilidades } : {}),
    });
  }
  return result;
}

/**
 * Actualiza SOLO los campos de texto indicados (`descripcion`, `categoria`, `habilidades`) de una
 * entrada ya persistida con `jsonb_set`, conservando cualquier edición del resto de la fila e
 * invalidando la caché en Redis. Devuelve `false` si no hay campos a actualizar o si el ID no existe.
 */
export async function setPokemonSampleTexts(alignment: SampleTextAlignment): Promise<boolean> {
  const { id, descripcion, categoria, habilidades } = alignment;
  if (descripcion === undefined && categoria === undefined && habilidades === undefined) return false;

  const drizzleDb = getDrizzleDb();
  if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
    throw new Error('Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.');
  }

  if (isPgConnectedStatus() && drizzleDb) {
    let dataExpr = sql`${pokedexEntries.data}`;
    if (descripcion !== undefined) {
      dataExpr = sql`jsonb_set(${dataExpr}, '{caracteristicas,descripcion}', ${JSON.stringify(descripcion)}::jsonb, true)`;
    }
    if (categoria !== undefined) {
      dataExpr = sql`jsonb_set(${dataExpr}, '{caracteristicas,categoria}', ${JSON.stringify(categoria)}::jsonb, true)`;
    }
    if (habilidades !== undefined) {
      dataExpr = sql`jsonb_set(${dataExpr}, '{habilidades}', ${JSON.stringify(habilidades)}::jsonb, true)`;
    }
    const updatedRows = await drizzleDb
      .update(pokedexEntries)
      .set({
        data: dataExpr,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .where(eq(pokedexEntries.id, id))
      .returning({ id: pokedexEntries.id });
    if (updatedRows.length === 0) return false;
  } else if (!memoryMap.has(id)) {
    return false;
  }

  const inMemory = memoryMap.get(id);
  if (inMemory) {
    memoryMap.set(id, {
      ...inMemory,
      ...(habilidades !== undefined ? { habilidades } : {}),
      caracteristicas: {
        ...inMemory.caracteristicas,
        ...(descripcion !== undefined ? { descripcion } : {}),
        ...(categoria !== undefined ? { categoria } : {}),
      },
    });
  }
  await invalidateCache(id);
  return true;
}

export async function savePokemon(pokemon: Pokemon): Promise<void> {
  // Fail-Closed: si PostgreSQL está configurado pero desconectado, rechazar la escritura para evitar pérdida de datos
  const drizzleDb = getDrizzleDb();
  if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
    throw new Error('Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.');
  }

  // 1. Guardar primero en PostgreSQL vía Drizzle ORM (Source of Truth)
  if (isPgConnectedStatus() && drizzleDb) {
    const rows = await drizzleDb
      .insert(pokedexEntries)
      .values({
        id: pokemon.id,
        nombre: pokemon.nombre,
        tipo: pokemon.tipo,
        data: pokemon,
        updatedAt: sql`CURRENT_TIMESTAMP`,
      })
      .onConflictDoUpdate({
        target: pokedexEntries.id,
        set: {
          nombre: pokemon.nombre,
          tipo: pokemon.tipo,
          data: pokemon,
          updatedAt: sql`CURRENT_TIMESTAMP`,
        },
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` });

    if (rows[0]?.inserted === true) {
      incrementPgCount();
    }
  }

  // 2. Actualizar réplica en memoria y caché tras éxito en BD (o si BD está ausente en modo local)
  memoryMap.set(pokemon.id, pokemon);
  await invalidateCache(pokemon.id);
}

export async function deletePokemon(id: number): Promise<boolean> {
  // Fail-Closed: si PostgreSQL está configurado pero desconectado, rechazar eliminación
  const drizzleDb = getDrizzleDb();
  if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
    throw new Error('Almacenamiento persistente (PostgreSQL) no disponible para eliminación. Operación cancelada.');
  }

  let deleted = false;

  // 1. Eliminar primero en PostgreSQL vía Drizzle ORM (Source of Truth)
  if (isPgConnectedStatus() && drizzleDb) {
    const deletedRows = await drizzleDb
      .delete(pokedexEntries)
      .where(eq(pokedexEntries.id, id))
      .returning({ id: pokedexEntries.id });

    deleted = deletedRows.length > 0;
    if (deleted) {
      decrementPgCount();
    }
  } else {
    deleted = memoryMap.has(id);
  }

  // 2. Si la eliminación en BD fue exitosa, remover de memoria y desalojar caché
  if (deleted) {
    memoryMap.delete(id);
    await invalidateCache(id);
  }

  return deleted;
}

export async function getNextPokemonId(): Promise<number> {
  const drizzleDb = getDrizzleDb();
  if (isPgConnectedStatus() && drizzleDb) {
    try {
      const res = await drizzleDb.execute<{ next_id: string }>(sql`SELECT nextval('pokedex_id_seq') AS next_id`);
      if (res.rows.length > 0) {
        return Number.parseInt(res.rows[0].next_id, 10);
      }
      throw new DatabaseUnavailableError('La secuencia pokedex_id_seq no devolvió ningún valor.');
    } catch (err) {
      if (isPgConfigured()) {
        logger.error('[Storage: PostgreSQL Error] Fallo al obtener siguiente ID de pokedex_id_seq (Fail-Closed)', {
          error: err,
        });
        throw err instanceof DatabaseUnavailableError
          ? err
          : new DatabaseUnavailableError('No se pudo obtener el siguiente ID desde PostgreSQL (Fail-Closed).');
      }
      logger.warn('[Storage: PostgreSQL Error] Fallback a cálculo en memoria para getNextPokemonId', { error: err });
    }
  } else if (isPgConfigured() && process.env.NODE_ENV === 'production') {
    throw new DatabaseUnavailableError('PostgreSQL no disponible para generar siguiente ID (Fail-Closed).');
  }

  inMemorySequence =
    Math.max(
      inMemorySequence,
      Array.from(memoryMap.keys()).reduce((max, id) => Math.max(max, id), 1008),
    ) + 1;
  return inMemorySequence;
}
