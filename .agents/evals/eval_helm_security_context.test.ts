/**
 * ==============================================================================
 * .agents/evals/eval_helm_security_context.test.ts
 * ==============================================================================
 * Evaluación conductual: Blindaje Pod Hardening & SecurityContext en Helm.
 *
 * Reglas evaluadas:
 *   1. runAsNonRoot activado en PodSecurityContext / ContainerSecurityContext.
 *   2. readOnlyRootFilesystem activado en contenedor.
 *   3. allowPrivilegeEscalation desactivado (false).
 *   4. drop: [ALL] en capabilities de Linux.
 * ==============================================================================
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as yaml from 'js-yaml';

const ROOT_DIR = path.resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');
const HELM_TEMPLATES_DIR = path.join(ROOT_DIR, 'infra', 'helm', 'pokedex', 'templates');

const VALUES_PATH = path.join(ROOT_DIR, 'infra', 'helm', 'pokedex', 'values.yaml');

interface ContainerSecuritySpec {
  runAsNonRoot?: boolean;
  allowPrivilegeEscalation?: boolean;
  readOnlyRootFilesystem?: boolean;
  capabilities?: { drop?: string[] };
}

interface HelmSecurityValues {
  api?: { podSecurityContext?: { runAsNonRoot?: boolean }; securityContext?: ContainerSecuritySpec };
  web?: { podSecurityContext?: { runAsNonRoot?: boolean }; securityContext?: ContainerSecuritySpec };
}

function assertStrictComponentSecurity(
  componentName: string,
  spec?: { podSecurityContext?: { runAsNonRoot?: boolean }; securityContext?: ContainerSecuritySpec },
): void {
  const sc = spec?.securityContext;
  assert.ok(sc, `values.yaml debe declarar ${componentName}.securityContext`);
  const runAsNonRoot = sc.runAsNonRoot === true || spec?.podSecurityContext?.runAsNonRoot === true;
  assert.equal(runAsNonRoot, true, `values.yaml debe exigir runAsNonRoot: true en ${componentName}`);
  assert.equal(
    sc.allowPrivilegeEscalation,
    false,
    `values.yaml debe exigir allowPrivilegeEscalation: false en ${componentName}`,
  );
  assert.equal(
    sc.readOnlyRootFilesystem,
    true,
    `values.yaml debe exigir readOnlyRootFilesystem: true en ${componentName}`,
  );
  assert.ok(
    Array.isArray(sc.capabilities?.drop) && sc.capabilities.drop.includes('ALL'),
    `values.yaml debe hacer drop de capabilities ALL en ${componentName}`,
  );
}

test('🤖 Eval Helm Security: values.yaml define PodSecurityContext y ContainerSecurityContext estrictos por componente', () => {
  assert.ok(fs.existsSync(VALUES_PATH), 'values.yaml debe existir');
  const doc = yaml.load(fs.readFileSync(VALUES_PATH, 'utf-8')) as HelmSecurityValues;
  assertStrictComponentSecurity('api', doc?.api);
  assertStrictComponentSecurity('web', doc?.web);
});

test('🤖 Eval Helm Security: api-deployment.yaml y web-deployment.yaml aplican securityContext sin privilegios', () => {
  const apiPath = path.join(HELM_TEMPLATES_DIR, 'api-deployment.yaml');
  const webPath = path.join(HELM_TEMPLATES_DIR, 'web-deployment.yaml');
  assert.ok(fs.existsSync(apiPath), 'api-deployment.yaml debe existir');
  assert.ok(fs.existsSync(webPath), 'web-deployment.yaml debe existir');

  const apiContent = fs.readFileSync(apiPath, 'utf-8');
  const webContent = fs.readFileSync(webPath, 'utf-8');

  // api-deployment.yaml
  assert.match(apiContent, /runAsNonRoot:/, 'api-deployment debe referenciar runAsNonRoot');
  assert.match(apiContent, /allowPrivilegeEscalation:/, 'api-deployment debe referenciar allowPrivilegeEscalation');
  assert.match(apiContent, /readOnlyRootFilesystem:/, 'api-deployment debe referenciar readOnlyRootFilesystem');
  assert.match(apiContent, /capabilities:/, 'api-deployment debe referenciar capabilities');

  // web-deployment.yaml
  assert.match(webContent, /runAsNonRoot:\s*true/, 'web-deployment debe declarar runAsNonRoot: true');
  assert.match(
    webContent,
    /allowPrivilegeEscalation:\s*false/,
    'web-deployment debe declarar allowPrivilegeEscalation: false',
  );
  assert.match(webContent, /readOnlyRootFilesystem:/, 'web-deployment debe referenciar readOnlyRootFilesystem');
  assert.match(webContent, /- ALL/, 'web-deployment debe hacer drop de capabilities ALL');
});
