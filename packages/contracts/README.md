# 📦 Contratos Compartidos (`@pokedex/contracts`)

Paquete interno de **TypeScript** sin dependencias de runtime que actúa como fuente única de verdad para los tipos de dominio, sesión, IA y API REST compartidos entre `@pokedex/backend` y `@pokedex/frontend`.

---

## Alcance

- **Incluye:** interfaces y tipos TypeScript de dominio Pokémon (`Pokemon`, `PokemonCharacteristics`, `PokemonStats`, `EvolutionNode`, `MegaEvolution`, `PokemonClassification`), sesión (`SessionInfo`, `SessionUser`), IA (`AIMockupResponse`, `CircuitState`, `AICircuitBreakerConfig`) y API REST (`PaginatedResponse`, `ApiErrorResponse`, `ServiceVersionResponse`, `PokemonFilters`, `CreatePokemonDTO`, `UpdatePokemonDTO`).
- **No incluye:** validadores en tiempo de ejecución (como `zod`, que viven en `apps/backend/src/validation/`), clientes HTTP ni lógica de negocio.

---

## Estructura

| Ruta | Responsabilidad |
| :--- | :--- |
| `package.json` | Descriptor del workspace `@pokedex/contracts` (0 dependencias de runtime) |
| `src/index.ts` | Barrel de exportación principal del paquete |
| `src/pokemon.ts` | Tipos de catálogo, estadísticas, características, evoluciones, megaevoluciones y clasificación |
| `src/session.ts` | Contratos de autenticación y sesión administrativa |
| `src/ai.ts` | Tipos de respuestas de IA y configuración del circuit breaker |
| `src/api.ts` | Contratos de paginación, errores, versión de servicio, filtros y DTOs CRUD |

---

## Reglas de Pureza (*Gotchas*)

- **Cero dependencias de runtime (`AUD-DEP-ZOD-001`):** `package.json` no puede declarar `dependencies` ni importar `zod` u otras librerías externas; el gate `npm run evals` falla ante cualquier violación.
- **Impacto transversal en CI:** cualquier cambio bajo `packages/contracts/` dispara validación de `backend`, `frontend`, `tests`, `linting` y seguridad según [`.github/ci-impact.yaml`](../../.github/ci-impact.yaml).

---

## Validación

Desde la raíz del monorepo:

```bash
npm run typecheck
npm run test:contracts
npm run evals
```

---

## Referencias

- [Especificación de API REST](../../docs/api/API_SPECIFICATION.md)
- [Estructura del Monorepo](../../docs/architecture/MONOREPO_STRUCTURE.md)
- [Backend API (`@pokedex/backend`)](../../apps/backend/README.md)
- [Frontend Web (`@pokedex/frontend`)](../../apps/frontend/README.md)
