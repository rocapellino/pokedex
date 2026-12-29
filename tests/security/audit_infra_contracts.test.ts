import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PROFILES, renderChart } from '../helpers/helm-render.js';
import { ROOT_DIR } from '../helpers/repo.js';

interface K8sResource {
  kind: string;
  metadata: { name: string; annotations?: Record<string, string> };
  spec?: {
    ingress?: Array<{ from?: unknown[]; ports?: unknown[] }>;
    template?: {
      spec?: {
        initContainers?: Array<{ name: string; resources?: { requests?: { cpu?: string; memory?: string } } }>;
        containers?: Array<{ name: string; resources?: { requests?: { cpu?: string; memory?: string } } }>;
      };
    };
  };
}

function parseCpuMillicores(val: string | undefined): number {
  if (!val) return 0;
  return val.endsWith('m') ? Number.parseInt(val.slice(0, -1), 10) : Number.parseFloat(val) * 1000;
}

function parseMemoryMi(val: string | undefined): number {
  if (!val) return 0;
  if (val.endsWith('Gi')) return Number.parseFloat(val.slice(0, -2)) * 1024;
  if (val.endsWith('Mi')) return Number.parseFloat(val.slice(0, -2));
  return 0;
}

test('🛡️ AUD-INF-LIM-001 & AUD-INF-PGB-001: PgBouncer cumple LimitRange, sync-wave, Reloader y PDB en cloud', () => {
  const docs = renderChart(PROFILES.prod) as unknown as K8sResource[];
  const pgbouncer = docs.find((d) => d.kind === 'Deployment' && d.metadata.name === 'pgbouncer');
  assert.ok(pgbouncer, 'el perfil prod/cloud debe renderizar Deployment/pgbouncer');
  assert.equal(pgbouncer.metadata.annotations?.['argocd.argoproj.io/sync-wave'], '1');
  assert.equal(pgbouncer.metadata.annotations?.['reloader.stakater.com/auto'], 'true');

  const initContainer = pgbouncer.spec?.template?.spec?.initContainers?.find((c) => c.name === 'render-userlist');
  assert.ok(initContainer, 'debe existir initContainer render-userlist');
  assert.ok(parseCpuMillicores(initContainer.resources?.requests?.cpu) >= 50, 'cpu request >= 50m');
  assert.ok(parseMemoryMi(initContainer.resources?.requests?.memory) >= 64, 'memory request >= 64Mi');

  const pdb = docs.find((d) => d.kind === 'PodDisruptionBudget' && d.metadata.name.endsWith('-pgbouncer-pdb'));
  assert.ok(pdb, 'prod/cloud debe renderizar PDB para pgbouncer');
});

test('🛡️ AUD-INF-NET-001 & AUD-INF-WEB-001: allow-redis-ingress admite db-seeder y allow-web-ingress restringe from', () => {
  const docs = renderChart(PROFILES.preprod) as unknown as K8sResource[];
  const redisNetpol = docs.find((d) => d.kind === 'NetworkPolicy' && d.metadata.name.endsWith('-allow-redis-ingress'));
  assert.ok(redisNetpol, 'preprod debe renderizar allow-redis-ingress');
  const fromJson = JSON.stringify(redisNetpol.spec?.ingress ?? []);
  assert.ok(fromJson.includes('db-seeder'), 'allow-redis-ingress debe permitir tráfico desde db-seeder');

  const webNetpol = docs.find((d) => d.kind === 'NetworkPolicy' && d.metadata.name.endsWith('-allow-web-ingress'));
  assert.ok(webNetpol, 'preprod debe renderizar allow-web-ingress');
  assert.ok(
    Array.isArray(webNetpol.spec?.ingress?.[0]?.from) && webNetpol.spec.ingress[0].from.length > 0,
    'allow-web-ingress debe declarar selector from explícito',
  );
});

test('🛡️ AUD-INF-NET-002: egress-anti-ssrf-probe-job.yaml no define NetworkPolicy permisiva y cumple LimitRange', () => {
  const raw = fs.readFileSync(path.join(ROOT_DIR, 'infra/k8s/jobs/egress-anti-ssrf-probe-job.yaml'), 'utf-8');
  assert.ok(!raw.includes('kind: NetworkPolicy'), 'el job sonda no debe incluir una NetworkPolicy que anule anti-SSRF');
  assert.match(
    raw,
    /requests:\s*\n\s*cpu:\s*"50m"\s*\n\s*memory:\s*"64Mi"/,
    'debe cumplir mínimo LimitRange (50m/64Mi)',
  );
});
