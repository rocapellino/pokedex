---
name: devsecops-preflight
description: "Lista de comprobación de pre-vuelo obligatoria antes de abrir un Pull Request. Ejecuta linters de código, verificación estricta de tipos, calidad de Markdown, escaneo de secretos y suite multi-nivel de pruebas."
---

# devsecops-preflight

## Objetivo

Consolidar la compuerta de aseguramiento de calidad y seguridad previa al envío de Pull Requests, garantizando que ninguna regresión funcional, sintáctica, de tipos o de seguridad ingrese al repositorio.

> [!NOTE]
> Esta skill aplica a cambios multi-dominio o pre-PR con *Full Gate*. Los cambios puramente documentales aplican *Fast Track* según [change-impact-matrix.md](../_shared/change-impact-matrix.md) (`repo-docs`, `adr-manager` o `crafting-effective-readmes` + `npm run lint:md` + `npm run docs:validate`), sin exigir la batería técnica completa.

## Checklist Obligatorio de Pre-Vuelo

El agente o desarrollador debe ejecutar secuencialmente y validar en verde los siguientes pasos:

1. **Higiene de Trabajo y Worktree Canónico:**
   - Confirmar que la tarea se ejecuta en un worktree canónico bajo `../.worktrees/pokedex/` creado mediante `npm run worktree:create`.
   - Limpiar cualquier residuo en `tmp/` antes de concluir.

2. **Linters de Código, Formateo y Tipos:**

   ```bash
   npm run lint
   ```

   *Ejecuta Biome en el monorepo, linting por workspace y comprobación estricta de tipos (`typecheck`) en backend, frontend y contratos.*

3. **Calidad de Documentación Markdown:**

   ```bash
   npm run lint:md
   npm run docs:validate
   ```

   *0 violaciones MDxxx y 100% de cumplimiento en gobernanza documental sin drift.*

4. **Detección de Secretos y Fugas:**

   ```bash
   npm run tool:exec -- run gitleaks detect --no-git --redact
   ```

   *Verifica mediante binario local o contenedor efímero que no existan API keys, contraseñas ni tokens expuestos bajo las reglas de `.gitleaks.toml`.*

5. **Superficie de Pruebas y Evaluaciones de Agentes:**

   ```bash
   npm run test:surface:check
   npm run evals
   ```

   *Certifica la paridad del inventario de tests (`docs/testing/test-surface.json`) y las evaluaciones conductuales de `.agents/evals/`.*

6. **Suite Multi-Nivel de Pruebas:**

   ```bash
   npm test
   ```

   *Ejecuta pruebas unitarias, de integración, contratos arquitectónicos y pentest de seguridad.*

7. **Consistencia de Artefactos de Dependencias:**

   ```bash
   npm run lint:ignore
   npm run lint:yaml
   ```

   *Garantiza higiene en `.gitignore` / `.dockerignore` y cumplimiento de la política de extensión `.yaml`.*

## Criterio de Aceptación

Todos los comandos deben finalizar con código de salida `0`. Si algún paso falla, el agente debe corregir el hallazgo y reejecutar el preflight antes de declarar la tarea lista para Pull Request (`READY_FOR_PR`).

---

> [!NOTE]
> Esta skill cumple estrictamente el contrato transversal [`_shared/skill-contract.md`](../_shared/skill-contract.md).
