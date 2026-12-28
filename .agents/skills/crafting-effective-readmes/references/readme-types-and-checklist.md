# Tipos de README, Checklist por Audiencia y Plantillas Satélite

Adaptación de la taxonomía por proyecto y audiencia de `crafting-effective-readmes` al monorepo `rocapellino/pokedex`. No aplicar los requisitos del `README.md` raíz a un README de subcarpeta ni viceversa.

---

## 1. Clasificación de READMEs en el Monorepo

| Tipo | Ubicación típica | Audiencia principal | Propósito | Límites y autoridad |
| :--- | :--- | :--- | :--- | :--- |
| **Portal Raíz** | `README.md` | Desarrolladores, evaluadores técnicos y visitantes | Orientación global, quickstart local (≤ 5 min) y mapa hacia `docs/` | Regido por [readme-policy.md](../../repo-docs/references/readme-policy.md) (máx. 260 líneas, 12 secciones `##`) |
| **App / Paquete** | `apps/*/README.md`, `packages/*/README.md` | Desarrolladores de aplicación y revisores de PR | Alcance del módulo, scripts locales, contratos y pruebas | Enlazar contratos en `packages/contracts/` y `docs/architecture/`; no duplicar el quickstart global |
| **Infraestructura / Operación / GitOps** | `infra/**/README.md`, `gitops/README.md` | Operadores de plataforma y revisores de seguridad | Topología declarativa, flujo de reconciliación, prerequisitos y riesgos | Subordinado a manifests reales (`infra/`, `gitops/`); prohibido hardcodear rutas de secretos o usar `kubectl apply` manual como flujo normal |
| **Configuración / Catálogo Interno** | `docs/**/README.md`, `.agents/README.md`, `.mcp/README.md` | Mantenedores y agentes de IA | Qué contiene el directorio, reglas de uso, cómo extender y verificación | Conciso y navegable; las tablas de índice deben reflejar exactamente los archivos reales |

---

## 2. Checklist de Secciones por Tipo

| Sección | Portal Raíz | App / Paquete | Infra / GitOps | Config / Catálogo |
| :--- | :---: | :---: | :---: | :---: |
| Título y descripción (1-2 líneas) | Obligatoria | Obligatoria | Obligatoria | Obligatoria |
| Badges de estado esenciales | Obligatoria | No | No | No |
| Propósito / Alcance y qué **no** incluye | Obligatoria | Recomendada | Recomendada | Obligatoria |
| Requisitos previos | Obligatoria | Opcional | Obligatoria | Opcional |
| Inicio rápido / Comandos de uso | Obligatoria | Obligatoria | Obligatoria | Breve |
| Mapa de archivos (`Qué hay aquí`) | Breve | Recomendada | Obligatoria | Obligatoria |
| Arquitectura / Flujo (resumen) | Máx. 1 Mermaid | Opcional | Recomendada | No |
| Pruebas y validación | Obligatoria | Obligatoria | Obligatoria | Si aplica |
| Cómo extender o mantener | Enlace a `docs/` | Opcional | Recomendada | Obligatoria |
| Trampas operativas (*Gotchas*) | No (va a runbooks) | Opcional | Obligatoria | Recomendada |
| Enlaces a SSOT y `SECURITY.md` | Obligatoria | Recomendada | Obligatoria | Obligatoria |
| Fecha `Last reviewed` / `Última revisión` | Prohibida | Prohibida | Prohibida | Prohibida |

---

## 3. Estructura de Referencia para el Portal Raíz

No duplicar aquí las 12 secciones ni los presupuestos cuantitativos. La única Fuente de Verdad para `README.md` raíz es [readme-policy.md](../../repo-docs/references/readme-policy.md), junto con las prohibiciones de [documentation-boundaries.md](../../repo-docs/references/documentation-boundaries.md).

---

## 4. Plantillas Esqueleto para READMEs Satélite

Adaptar solo las secciones que aporten valor real a la audiencia. Los comandos citados en un README definitivo deben comprobarse previamente en `package.json` o `Taskfile.yaml`.

### A. App / Paquete

```markdown
# `<nombre-del-modulo>`

Descripción breve (1-2 líneas): qué hace este módulo y cuál es su rol en el monorepo.

## Alcance

- **Incluye:** responsabilidades principales.
- **No incluye:** qué delega a otros workspaces o capas.

## Estructura

| Ruta | Responsabilidad |
| :--- | :--- |
| `src/` | Código fuente principal |

## Desarrollo y Validación

Comandos verificados para ejecutar en local (por ejemplo, `npm run dev` o `npm test` según aplique al workspace).

## Referencias

- Enlaces relativos hacia `docs/architecture/` o contratos relacionados.
```

### B. Infraestructura / Operación / GitOps

```markdown
# `<componente-de-infra>`

Descripción breve (1-2 líneas): qué declara o reconcilia este directorio y en qué entorno aplica.

## Principios y SSOT

- Indicar qué manifiestos o *values* mandan sobre este directorio.
- Distinguir entornos activos de blueprints inactivos (sin hardcodear secretos).

## Estructura del Directorio

| Ruta | Rol |
| :--- | :--- |
| `<ruta>` | Descripción concisa |

## Prerequisitos y Validación

Listar herramientas requeridas (p. ej., `task`, `helm`, `tofu`) y comandos de validación en solo lectura o dry-run antes de abrir PR.

## Consideraciones Operativas (*Gotchas*)

- Restricciones de orden de despliegue, drift o dependencias externas.

## Referencias

- Enlaces relativos hacia `docs/operations/`, `docs/runbooks/` o `docs/decisions/`.
```

### C. Configuración / Catálogo Interno

````markdown
# `<directorio-o-catalogo>`

Descripción breve (1-2 líneas): qué contiene este directorio y quién lo consume.

## Qué hay aquí

| Archivo / Carpeta | Propósito |
| :--- | :--- |
| `<archivo>` | Qué define o indexa |

## Cómo Extender o Actualizar

1. Pasos mínimos y verificables para añadir o retirar entradas.
2. Qué índice o contrato hay que mantener sincronizado.

## Trampas Frecuentes (*Gotchas*)

- Reglas que suelen romper validaciones automáticas (por ejemplo, nombres, enlaces o sintaxis).

## Verificación

```bash
npm run lint:md -- <ruta-al-readme>
npm run docs:validate
```
````
