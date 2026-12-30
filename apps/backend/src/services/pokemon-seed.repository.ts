// ==============================================================================
// Repositorio de Seeding y Enriquecimiento del Catálogo (Drizzle ORM + Memoria)
// ==============================================================================
// Extraído de `pokemon.repository.ts` (AUD-QUAL-GOD-001) para separar las
// operaciones batch de siembra/enriquecimiento del camino crítico CRUD en runtime.
import { eq, sql } from 'drizzle-orm';
import type { MegaEvolution, Pokemon, PokemonClassification } from '../types.js';
import type { SampleTextAlignment, SampleTextSnapshot } from '../data/seed-catalog.js';
import { pokedexEntries } from '../db/index.js';
import { getDrizzleDb, isPgConnectedStatus, isPgConfigured } from './postgres.js';
import { invalidateCache } from './cache.js';

export class DatabaseUnavailableError extends Error {
  constructor(message = 'Base de datos PostgreSQL temporalmente no disponible (Fail-Closed).') {
    super(message);
    this.name = 'DatabaseUnavailableError';
  }
}

export interface MemoryMapAccess {
  keys(): IterableIterator<number>;
  entries(): IterableIterator<[number, Pokemon]>;
  has(id: number): boolean;
  get(id: number): Pokemon | undefined;
  set(id: number, pokemon: Pokemon): void;
}

export function createSeedRepository(memoryMap: MemoryMapAccess) {
  /**
   * IDs presentes en el almacenamiento de verdad (PostgreSQL o, sin él, memoria).
   * Lo usa el seed job para insertar solo las entradas que faltan sin pisar
   * las ediciones hechas desde el backoffice.
   */
  async function listPersistedPokemonIds(): Promise<Set<number>> {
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
  async function listPersistedMegaEvolutions(): Promise<Map<number, MegaEvolution[]>> {
    const drizzleDb = getDrizzleDb();
    const result = new Map<number, MegaEvolution[]>();
    if (isPgConnectedStatus() && drizzleDb) {
      const rows = await drizzleDb
        .select({
          id: pokedexEntries.id,
          megas: sql<MegaEvolution[] | null>`${pokedexEntries.data}->'megaevoluciones'`,
        })
        .from(pokedexEntries);
      for (const row of rows) {
        if (Array.isArray(row.megas) && row.megas.length > 0) result.set(row.id, row.megas);
      }
      return result;
    }
    for (const [id, pokemon] of memoryMap.entries()) {
      if (pokemon.megaevoluciones && pokemon.megaevoluciones.length > 0) result.set(id, pokemon.megaevoluciones);
    }
    return result;
  }

  /**
   * Reemplaza SOLO las megaevoluciones de una entrada ya persistida, sin tocar el resto de sus
   * campos (las ediciones del backoffice se conservan). En PostgreSQL usa `jsonb_set` en una
   * sola sentencia, sin ciclo leer-modificar-escribir. Devuelve `false` si la entrada no existe.
   */
  async function setPokemonMegaEvolutions(id: number, megaevoluciones: MegaEvolution[]): Promise<boolean> {
    const drizzleDb = getDrizzleDb();
    if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
      throw new DatabaseUnavailableError(
        'Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.',
      );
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
  async function listPersistedClassifications(): Promise<Map<number, PokemonClassification>> {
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
    for (const [id, pokemon] of memoryMap.entries()) {
      if (pokemon.clasificacion) result.set(id, pokemon.clasificacion);
    }
    return result;
  }

  /**
   * Fija SOLO la clasificación de una entrada ya persistida, sin tocar el resto de sus campos
   * (las ediciones del backoffice se conservan). En PostgreSQL usa `jsonb_set` en una sola
   * sentencia. Devuelve `false` si la entrada no existe.
   */
  async function setPokemonClassification(id: number, clasificacion: PokemonClassification): Promise<boolean> {
    const drizzleDb = getDrizzleDb();
    if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
      throw new DatabaseUnavailableError(
        'Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.',
      );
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
  async function listPersistedSampleTexts(): Promise<Map<number, SampleTextSnapshot>> {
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
    for (const [id, pokemon] of memoryMap.entries()) {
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
  async function setPokemonSampleTexts(alignment: SampleTextAlignment): Promise<boolean> {
    const { id, descripcion, categoria, habilidades } = alignment;
    if (descripcion === undefined && categoria === undefined && habilidades === undefined) return false;

    const drizzleDb = getDrizzleDb();
    if (isPgConfigured() && (!isPgConnectedStatus() || !drizzleDb)) {
      throw new DatabaseUnavailableError(
        'Almacenamiento persistente (PostgreSQL) no disponible para escritura. Operación cancelada.',
      );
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

  return {
    listPersistedPokemonIds,
    listPersistedMegaEvolutions,
    setPokemonMegaEvolutions,
    listPersistedClassifications,
    setPokemonClassification,
    listPersistedSampleTexts,
    setPokemonSampleTexts,
  };
}
