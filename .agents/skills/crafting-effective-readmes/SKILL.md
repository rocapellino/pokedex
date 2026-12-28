---
name: crafting-effective-readmes
description: "Redacción, estructuración por audiencia y mejora editorial de READMEs (raíz y satélites). Usar al crear, ampliar, actualizar o revisar cualquier README.md del repositorio bajo las reglas de documentation-governance."
---

# crafting-effective-readmes

## Objetivo

Guiar la **creación, ampliación, actualización y revisión editorial** de cualquier archivo `README.md` del repositorio `rocapellino/pokedex`, tanto del portal raíz como de los READMEs satélite (`apps/`, `packages/`, `infra/`, `gitops/`, `docs/`, `.agents/` y `.mcp/`). Prioriza la audiencia real, el enfoque de embudo cognitivo (*cognitive funneling*), la escaneabilidad y la verificación fáctica contra las Fuentes Únicas de Verdad (SSOT).

## Frontera con `repo-docs`

- **`crafting-effective-readmes`** gobierna la **autoría, estructura por audiencia y calidad editorial** de archivos `README.md`.
- **`repo-docs`** conserva la autoridad única sobre el ciclo de vida documental global: inventario completo, clasificación en 7 estados, detección de drift inter-capa, poda de referencias huérfanas, auditoría de ADRs y reportes en `docs/audits/`.
- Toda edición de `README.md` ejecutada con esta skill queda subordinada a [documentation-governance.md](../../rules/documentation-governance.md) y a [readme-policy.md](../repo-docs/references/readme-policy.md).

## Flujo de Trabajo en 4 Pasos

1. **Identificar la tarea y el objetivo:**
   - **Crear:** componente o directorio nuevo sin `README.md`.
   - **Añadir sección:** documentar una capacidad, entorno o contrato nuevo sin romper la jerarquía existente.
   - **Actualizar:** reflejar cambios recientes de código, infraestructura o comandos eliminando texto desfasado.
   - **Revisar:** auditar claridad, audiencia, enlaces y exactitud frente al estado actual del repositorio.
2. **Clasificar tipo de README y audiencia:**
   - Determinar si el documento es **Portal Raíz**, **App / Paquete**, **Infraestructura / Operación / GitOps** o **Configuración / Catálogo Interno** consultando [readme-types-and-checklist.md](references/readme-types-and-checklist.md).
   - Responder siempre: *¿quién leerá este archivo y qué decisión o acción necesita resolver en los primeros 2 minutos?*
3. **Contrastar contra SSOT antes de redactar:**
   - Código y contratos: `apps/`, `packages/contracts/` y esquemas vigentes.
   - Comandos y scripts: `package.json` y `Taskfile.yaml`.
   - Infraestructura y despliegue: `infra/`, `gitops/` y `docs/architecture/`.
   - **No copiar hechos volátiles** (versiones patch, UIDs, pines SHA256 ni listas duplicadas): enlazar a la fuente de verdad o indicar el comando que obtiene el valor.
4. **Redactar o editar y validar omisiones:**
   - Aplicar *cognitive funneling* y las pautas de [editorial-style-guide.md](references/editorial-style-guide.md).
   - Antes de cerrar un borrador nuevo o reestructuración relevante, preguntar: *"¿Hay alguna decisión clave, restricción o trampa operativa (*gotcha*) que convenga destacar?"*

## Reglas Inquebrantables

1. **Presupuesto y límites del `README.md` raíz:** respetar estrictamente [readme-policy.md](../repo-docs/references/readme-policy.md), [documentation-boundaries.md](../repo-docs/references/documentation-boundaries.md) y [documentation-contract.yaml](../repo-docs/references/documentation-contract.yaml): máximo 260 líneas, máximo 12 secciones `##` (sin contar la Tabla de Contenidos), máximo 1 diagrama Mermaid, ≤ 10 bloques de terminal y redacción agnóstica de proveedor cloud.
2. **Prohibido incluir información volátil o fuera de lugar:**
   - No añadir fechas manuales de mantenimiento como `Last reviewed` o `Última revisión` (la frescura se verifica en Git y en las auditorías de `repo-docs`).
   - No incluir hallazgos de auditoría, bitácoras cronológicas de commits, ADRs completos ni rutas hardcodeadas de secretos.
3. **Integridad de enlaces y comandos:**
   - Prohibido usar esquemas de archivo local o rutas absolutas de máquina.
   - Todo enlace relativo debe apuntar a un archivo existente en el repositorio.
   - Todo comando `npm run` documentado debe existir en `package.json`.
4. **Idioma operativo:**
   - Redactar en **español** toda la prosa, títulos y tablas explicativas, preservando identificadores técnicos, comandos, rutas y nombres de herramientas en inglés ([language-policy.md](../_shared/language-policy.md)).
5. **Alcance acotado de edición:**
   - Los cambios puramente en archivos `README.md` siguen el flujo *Fast Track*: no modificar código ni infraestructura salvo que el usuario lo solicite explícitamente.

## Verificación y Cierre

Tras crear o modificar cualquier `README.md`:

```bash
# 1. Validar calidad de Markdown (0 errores MDxxx)
npm run lint:md -- <archivos-readme-modificados>

# 2. Validar enlaces relativos, ausencia de esquemas de archivo local y gobernanza documental
npm run docs:validate
```

Si la edición también altera estructura o inventario de skills/reglas bajo `.agents/`, ejecutar además `npm run evals`.

## Referencias de Carga Progresiva

- **Tipos, audiencias, checklists y plantillas satélite:** [readme-types-and-checklist.md](references/readme-types-and-checklist.md)
- **Estilo editorial y checklist de revisión:** [editorial-style-guide.md](references/editorial-style-guide.md)
- **Política canónica del `README.md` raíz:** [readme-policy.md](../repo-docs/references/readme-policy.md)
- **Límites documentales por nivel:** [documentation-boundaries.md](../repo-docs/references/documentation-boundaries.md)
- **Contrato declarativo documental:** [documentation-contract.yaml](../repo-docs/references/documentation-contract.yaml)
- **Gobernanza documental transversal:** [documentation-governance.md](../../rules/documentation-governance.md)
- **Contrato común de skills:** [`skill-contract.md`](../_shared/skill-contract.md)
