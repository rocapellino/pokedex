# Fase 4 (Actualizar), Ciclo de Estados de Hallazgos y Frescura de Auditorías

Detalle operativo extraído de [`repo-lifecycle`](../SKILL.md) para mantener el índice principal conciso mediante *progressive disclosure*.

---

## 1. Fase 4: Actualizar

Después de ejecutar, `repo-lifecycle update` sincroniza lo que el cambio dejó desactualizado. Recorrer la lista y marcar cada ítem como `UPDATED` o `NOT_APPLICABLE`:

| Artefacto derivado | Disparador | Comando o acción |
| :--- | :--- | :--- |
| Inventario de tests | Se agregó, movió o eliminó un test | `npm run test:surface:update` |
| `apps/frontend/nginx.conf` | Cambió `nginx.conf.template` | `npm run nginx:conf` |
| `apps/mobile/lib/ui/core/theme/pokedex_tokens.g.dart` | Cambió `docs/design/tokens.json` | `npm run design:tokens:generate` |
| Pines de digest en GitOps | Se publicó una imagen que debe promoverse | `npm run gitops:pin` (solo en flujo de release) |
| Hechos del stack en skills | Cambió algo descrito en [methodology.md](../../_shared/methodology.md) §2 o en un `SKILL.md` | Editar la skill o reemplazar el dato por un enlace ([skill-contract.md](../../_shared/skill-contract.md)) |
| Estado del hallazgo | Toda remediación de un `AUD-*` | Actualizar el tracker (ver ciclo de estados) |

---

## 2. Ciclo de Estados de un Hallazgo

Los snapshots en `docs/audits/<fecha>/` son inmutables, así que el estado vigente de cada hallazgo vive fuera de ellos: en un issue (GitHub o Linear) cuyo título comienza con el ID `AUD-*`.

```text
OPEN ──► PLANNED ──► IN_PROGRESS ──► VERIFIED ──► CLOSED
  │                       │              │
  └──► ACCEPTED_RISK      └──────────────┴──► REOPENED ──► IN_PROGRESS
```

| Estado | Significado | Evidencia mínima |
| :--- | :--- | :--- |
| `OPEN` | Emitido por una auditoría | Snapshot fechado con el hallazgo |
| `PLANNED` | Tiene plan de cambio aprobado | `change-plan` enlazado |
| `IN_PROGRESS` | Rama o PR abierto | Rama o PR enlazado |
| `VERIFIED` | Fix integrado con test de regresión | Commit en `main` + test que falla sin el fix |
| `CLOSED` | Verificado en el entorno afectado | Release promovido o evidencia de runtime; si no hay acceso, permanece `VERIFIED` |
| `REOPENED` | El test de regresión falló o el defecto reapareció | Run de CI o auditoría delta |
| `ACCEPTED_RISK` | Se decide no remediar | Justificación y responsable en el issue |

`repo-maintenance delta` compara la auditoría nueva contra los hallazgos en estado distinto de `CLOSED` y `ACCEPTED_RISK`.

---

## 3. Evaluación de Frescura de Auditorías

Al procesar el baseline fechado más reciente, `repo-lifecycle` ejecuta [`scripts/audit-freshness.ts`](../scripts/audit-freshness.ts) y compara sus metadatos con el `HEAD`, `package.json`, `infra/helm/pokedex/Chart.yaml` y las revisiones GitOps vigentes:

```bash
npx tsx .agents/skills/repo-lifecycle/scripts/audit-freshness.ts [docs/audits/<fecha>/baseline.md]
```

Sin argumento evalúa el baseline más reciente. Para que el parser lo lea, el baseline debe declarar los metadatos de la sección *Identificación* de [report-template.md](../../_shared/report-template.md).

- **`CURRENT`**: todos los valores coinciden exactamente.
- **`AUDIT_STALE`**: el commit diverge, falta metadata o difiere una versión declarada.
- Las diferencias de aplicación, Chart y GitOps se reportan como evidencia adicional.
- `AUDIT_STALE` es informativo y **no bloqueante**: un snapshot fechado nunca se reescribe para aparentar vigencia ni se utiliza como SSOT del repositorio.
