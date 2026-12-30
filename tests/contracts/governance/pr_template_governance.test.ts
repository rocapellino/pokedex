import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverPrTemplate, extractHeadings, validatePrBody } from '../../../scripts/validate-pr-body.js';
import { formatImpactMarkdown } from '../../../scripts/detect-change-impact.js';
import { ROOT_DIR } from '../../helpers/repo.js';

/**
 * ==============================================================================
 * tests/contracts/governance/pr_template_governance.test.ts
 * ==============================================================================
 * Suite contractual de gobernanza del Pull Request Template:
 *   - Verifica que el PR Template físico exista y actúe como SSOT.
 *   - Valida que el motor determinista validate-pr-body detecte desviaciones.
 *   - Previene que cuerpos no conformes (ej. PR #437 o #438) pasen el gate.
 *   - Comprueba que las skills repo-pr y repo-lifecycle no hardcodeen templates
 *     sintéticos ni autoricen estructuras arbitrarias.
 * ==============================================================================
 */

test('🛡️ Contrato de PR Template: el archivo físico existe en ruta SSOT y contiene secciones obligatorias', () => {
  const rootDir = ROOT_DIR;
  const templatePath = discoverPrTemplate(rootDir);

  assert.ok(fs.existsSync(templatePath), `El template físico debe existir: ${templatePath}`);
  const content = fs.readFileSync(templatePath, 'utf-8');

  // Comprobar headings H2 estructurales canónicos
  const headings = extractHeadings(content);
  const h2Normalized = headings.filter((h) => h.level === 2).map((h) => h.normalized);

  const mandatoryKeywords = [
    'issues vinculados',
    'tipo de cambio',
    'resumen de cambios',
    'componentes afectados',
    'ci impact analysis',
    'pruebas y verificaciones',
    'variables de entorno',
  ];

  for (const keyword of mandatoryKeywords) {
    const found = h2Normalized.some((h) => h.includes(keyword));
    assert.ok(found, `El template físico debe contener una sección H2 que incluya "${keyword}"`);
  }
});

test('🛡️ Contrato de PR Template: validate-pr-body aprueba un PR body completo y fiel al template', () => {
  const rootDir = ROOT_DIR;
  const templatePath = discoverPrTemplate(rootDir);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const validBody = `# Plantilla de Pull Request

## 📌 Issues Vinculados

- **Linear:** PEX-123
- **GitHub (opcional):** Closes #100

---

## 🏷️ Tipo de Cambio

- [x] \`refactor\`: Refactorización o mejora de código sin alterar comportamiento
- [ ] \`fix\`: Corrección de bug (genera release patch)

---

## 📝 Resumen de Cambios

Se consolida la gobernanza contractual del PR Template mediante validación determinista.

---

## 📦 Componentes Afectados

- [ ] \`apps/backend\`
- [ ] \`apps/frontend\`
- [x] \`scripts\` (Scripts de validación y gobernanza)
- [x] \`docs\` / \`.github\` (Documentación técnica y templates)

---

## 🎯 CI Impact Analysis

| Dominio / Calidad | Impacto | Pipeline / Quality Gate |
| :--- | :---: | :--- |
| **Documentation** | ✅ Afectado | \`docs-ci (Fast Track)\` |
| **Backend Core** | ⏭️ Omitido | \`ci.yaml (code-quality)\` |
| **Frontend MPA** | ⏭️ Omitido | \`ci.yaml & web.yaml\` |
| **Unit & Integration Tests** | ✅ Afectado | \`npm test\` |
| **PR Governance (always)** | ✅ Afectado | \`change-impact.yaml (pr-governance)\` |
| **Security: Secrets Scan (always)** | ✅ Afectado | \`Gitleaks Detector\` |

---

## 🧪 Pruebas y Verificaciones Realizadas

- [x] **Tests Unitarios y Cobertura:** \`npm test\`
- [x] **Verificación de Tipos y Linting:** \`npm run lint\`
- [ ] **Pruebas E2E (Playwright):** N/A: cambio no UI

---

## ⚠️ Variables de Entorno & Breaking Changes

- [ ] ¿Requiere nuevas variables en \`.env\`? No
- [ ] ¿Introduce algún cambio incompatible (Breaking Change)? No
`;

  const result = validatePrBody(templateContent, validBody, templatePath);
  assert.strictEqual(
    result.isValid,
    true,
    `El PR body válido debe pasar la validación sin errores: ${JSON.stringify(result.issues)}`,
  );
  assert.strictEqual(result.issues.length, 0);
});

test('🛡️ Contrato de PR Template: validate-pr-body RECHAZA la estructura no conforme observada en PR #438', () => {
  const rootDir = ROOT_DIR;
  const templatePath = discoverPrTemplate(rootDir);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  // Estructura idéntica a la que se publicó en el PR #438
  const pr438Body = `## Descripción del Cambio

Este Pull Request implementa la **Fase B** del plan de saneamiento:
1. Retiro del Dockerfile raíz
2. Consolidación de SSOT en apps/backend/Dockerfile

---

## Suite de Verificación Local

- npm run test:surface:check: ✅ PASS
- npm run lint:md: ✅ PASS
- npm run lint:ignore:strict: ✅ PASS
`;

  const result = validatePrBody(templateContent, pr438Body, templatePath);
  assert.strictEqual(result.isValid, false, 'El cuerpo tipo PR #438 debe ser rechazado');
  assert.ok(
    result.issues.length >= 7,
    `Debe reportar al menos 7 infracciones por secciones faltantes (obtenidas: ${result.issues.length})`,
  );

  const issueCodes = result.issues.map((i) => i.code);
  assert.ok(issueCodes.includes('MISSING_MANDATORY_SECTION'));
});

test('🛡️ Contrato de PR Template: validate-pr-body detecta tablas de CI Impact no resueltas o incompletas', () => {
  const rootDir = ROOT_DIR;
  const templatePath = discoverPrTemplate(rootDir);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  // Body que tiene placeholders "—" en CI Impact
  const bodyWithUnresolvedCi = `# Plantilla de Pull Request

## 📌 Issues Vinculados
- **Linear:** PEX-1

## 🏷️ Tipo de Cambio
- [x] \`chore\`: Tareas de mantenimiento

## 📝 Resumen de Cambios
Texto de resumen

## 📦 Componentes Afectados
- [x] \`docs\`

## 🎯 CI Impact Analysis
| Dominio | Estado | Pipeline |
| :--- | :---: | :--- |
| **PR Governance** | — | \`PR template\` |

## 🧪 Pruebas y Verificaciones Realizadas
- [x] **Linting:** \`npm run lint\`

## ⚠️ Variables de Entorno & Breaking Changes
- [ ] Ninguna
`;

  const result = validatePrBody(templateContent, bodyWithUnresolvedCi, templatePath);
  assert.strictEqual(result.isValid, false);
  const hasPlaceholderIssue = result.issues.some((i) => i.code === 'CI_IMPACT_UNRESOLVED_PLACEHOLDERS');
  assert.ok(hasPlaceholderIssue, 'Debe rechazar la presencia de placeholders "—" en CI Impact Analysis');
});

test('🛡️ Contrato de PR Template: validate-pr-body detecta corrupción UTF-8 y mojibake', () => {
  const rootDir = ROOT_DIR;
  const templatePath = discoverPrTemplate(rootDir);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const mojibakeBody = `# Plantilla de Pull Request

## 📌 Issues Vinculados
- **Linear:** PEX-1

## 🏷️ Tipo de Cambio
- [x] \`chore\`: ModificaciÃ³n de dependencias

## 📝 Resumen de Cambios
VerificaciÃ³n de cÃ³digo

## 📦 Componentes Afectados
- [x] \`docs\`

## 🎯 CI Impact Analysis
| Dominio | Estado | Pipeline |
| :--- | :---: | :--- |
| **PR Governance** | ✅ Afectado | \`PR template\` |

## 🧪 Pruebas y Verificaciones Realizadas
- [x] **Linting:** \`npm run lint\`

## ⚠️ Variables de Entorno & Breaking Changes
- [ ] Ninguna
`;

  const result = validatePrBody(templateContent, mojibakeBody, templatePath);
  assert.strictEqual(result.isValid, false);
  const hasMojibake = result.issues.some((i) => i.code === 'PR_MOJIBAKE_DETECTED');
  assert.ok(hasMojibake, 'Debe detectar y rechazar caracteres corruptos de mojibake');
});

test('🛡️ Contrato de Gobernanza en Skills: repo-pr y repo-lifecycle no albergan templates sintéticos y declaran el validador', () => {
  const rootDir = ROOT_DIR;
  const repoPrSkill = path.join(rootDir, '.agents', 'skills', 'repo-pr', 'SKILL.md');
  const templatePolicy = path.join(rootDir, '.agents', 'skills', 'repo-pr', 'references', 'pr-template-policy.md');
  const repoLifecycleSkill = path.join(rootDir, '.agents', 'skills', 'repo-lifecycle', 'SKILL.md');

  assert.ok(fs.existsSync(repoPrSkill));
  assert.ok(fs.existsSync(templatePolicy));
  assert.ok(fs.existsSync(repoLifecycleSkill));

  const prSkillContent = fs.readFileSync(repoPrSkill, 'utf-8');
  const lifecycleSkillContent = fs.readFileSync(repoLifecycleSkill, 'utf-8');
  const policyContent = fs.readFileSync(templatePolicy, 'utf-8');

  assert.ok(
    prSkillContent.includes('validate-pr-body') || prSkillContent.includes('pr:validate'),
    'repo-pr/SKILL.md debe referenciar el validador canónico validate-pr-body o pr:validate',
  );
  assert.equal(
    prSkillContent.includes('# Plantilla de Pull Request'),
    false,
    'repo-pr/SKILL.md no debe albergar un template sintético de PR',
  );
  assert.ok(
    lifecycleSkillContent.includes('validate-pr-body') ||
      lifecycleSkillContent.includes('pr:validate') ||
      lifecycleSkillContent.includes('repo-pr'),
    'repo-lifecycle/SKILL.md debe delegar o referenciar el contrato de PR',
  );
  assert.equal(
    lifecycleSkillContent.includes('# Plantilla de Pull Request'),
    false,
    'repo-lifecycle/SKILL.md no debe albergar un template sintético de PR',
  );
  assert.ok(
    policyContent.includes('validate-pr-body') || policyContent.includes('pr:validate'),
    'pr-template-policy.md debe referenciar el validador canónico validate-pr-body o pr:validate',
  );

  // Verificar que package.json declare el script pr:validate
  const pkgJsonPath = path.join(rootDir, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf-8'));
  assert.ok(pkg.scripts['pr:validate'], 'package.json debe registrar el script "pr:validate"');
});

test('🛡️ Contrato de PR Template: paridad 1:1 de la tabla CI Impact Analysis con formatImpactMarkdown()', () => {
  const templatePath = discoverPrTemplate(ROOT_DIR);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const extractImpactPairs = (markdown: string): Array<[string, string]> => {
    const pairs: Array<[string, string]> = [];
    for (const line of markdown.split(/\r?\n/)) {
      const match = line.match(/^\|\s*\*\*([^*]+)\*\*\s*\|\s*[^|]+\|\s*`?([^`|]+)`?\s*\|$/);
      if (match) {
        pairs.push([match[1].trim(), match[2].trim()]);
      }
    }
    return pairs;
  };

  const generated = formatImpactMarkdown(
    {
      documentation: true,
      agent_governance: true,
      backend: true,
      frontend: true,
      mobile: true,
      tests: true,
      docker: true,
      kubernetes: true,
      helm: true,
      opentofu: true,
      ansible: true,
      linting: true,
      pr_governance: true,
      security: true,
      security_secrets: true,
      security_sast: true,
      security_dependencies: true,
      security_container: true,
      security_iac: true,
      security_supply_chain: true,
    },
    ['global'],
    [],
  );

  const templateRows = extractImpactPairs(templateContent);
  const generatedRows = extractImpactPairs(generated);

  assert.ok(templateRows.length > 0, 'La plantilla debe contener filas de CI Impact Analysis');
  assert.deepEqual(
    templateRows,
    generatedRows,
    'La tabla por defecto de .github/pull_request_template.md debe coincidir 1:1 con formatImpactMarkdown()',
  );
});

test('🛡️ Contrato de PR Template: paridad de tipos de commitlint y workspaces de package.json', async () => {
  const templatePath = discoverPrTemplate(ROOT_DIR);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const commitlintMod = (await import(pathToFileURL(path.join(ROOT_DIR, 'commitlint.config.js')).href)) as {
    default: { rules: { 'type-enum': [number, string, string[]] } };
  };
  const typeEnum = commitlintMod.default.rules['type-enum'][2];
  for (const type of typeEnum) {
    assert.ok(
      templateContent.includes(`- [ ] \`${type}\`:`),
      `La sección Tipo de Cambio debe incluir el tipo de commitlint "${type}"`,
    );
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf-8')) as {
    workspaces: string[];
  };
  for (const workspace of pkg.workspaces) {
    assert.ok(
      templateContent.includes(`- [ ] \`${workspace}\``),
      `La sección Componentes Afectados debe incluir el workspace "${workspace}"`,
    );
  }
});

test('🛡️ Contrato de PR Template: SECTION_ORDER_VIOLATION reporta las secciones exactas aunque falte una previa', () => {
  const templatePath = discoverPrTemplate(ROOT_DIR);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  // Se omite "## 📌 Issues Vinculados" y se invierten "Resumen de Cambios" y "Componentes Afectados"
  const reorderedBody = `# Plantilla de Pull Request

## 🏷️ Tipo de Cambio
- [x] \`chore\`: Ajuste menor

## 📦 Componentes Afectados
- [x] \`scripts\`

## 📝 Resumen de Cambios
Texto válido de resumen.

## 🎯 CI Impact Analysis
| Dominio / Calidad | Impacto | Pipeline / Quality Gate |
| :--- | :---: | :--- |
| **PR Governance (always)** | ✅ Afectado | \`change-impact.yaml (pr-governance)\` |

## 🧪 Pruebas y Verificaciones Realizadas
- [x] **Linting:** \`npm run lint\`

## ⚠️ Variables de Entorno & Breaking Changes
- [ ] Ninguna
`;

  const result = validatePrBody(templateContent, reorderedBody, templatePath);
  assert.strictEqual(result.isValid, false);
  const orderIssue = result.issues.find((i) => i.code === 'SECTION_ORDER_VIOLATION');
  assert.ok(orderIssue, 'Debe detectar SECTION_ORDER_VIOLATION');
  assert.match(orderIssue.message, /Resumen de Cambios/);
  assert.match(orderIssue.message, /Componentes Afectados/);
});

test('🛡️ Contrato de PR Template: comentario HTML multilínea sin contenido visible dispara EMPTY_SECTION', () => {
  const templatePath = discoverPrTemplate(ROOT_DIR);
  const templateContent = fs.readFileSync(templatePath, 'utf-8');

  const bodyWithMultilineComment = `# Plantilla de Pull Request

## 📌 Issues Vinculados
- **Linear:** PEX-12

## 🏷️ Tipo de Cambio
- [x] \`docs\`: Actualización documental

## 📝 Resumen de Cambios
<!--
  Breve descripción pendiente de completar
  en varias líneas
-->

## 📦 Componentes Afectados
- [x] \`docs\` / \`.github\` / \`Taskfile\`

## 🎯 CI Impact Analysis
| Dominio / Calidad | Impacto | Pipeline / Quality Gate |
| :--- | :---: | :--- |
| **PR Governance (always)** | ✅ Afectado | \`change-impact.yaml (pr-governance)\` |

## 🧪 Pruebas y Verificaciones Realizadas
- [x] **Markdown:** \`npm run lint:md\`

## ⚠️ Variables de Entorno & Breaking Changes
- [ ] Ninguna
`;

  const result = validatePrBody(templateContent, bodyWithMultilineComment, templatePath);
  assert.strictEqual(result.isValid, false);
  const emptyIssue = result.issues.find((i) => i.code === 'EMPTY_SECTION' && i.section?.includes('Resumen de Cambios'));
  assert.ok(emptyIssue, 'Debe reportar EMPTY_SECTION para comentarios HTML multilínea vacíos');
});
