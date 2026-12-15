/**
 * Contrato CiliumNetworkPolicy: namespace kube-system en resolución DNS (AUD-INF-CILIUM-003).
 *
 * CiliumNetworkPolicy es namespaced (pokemon-app); sin "k8s:io.kubernetes.pod.namespace": kube-system
 * junto a k8s-app: kube-dns, Cilium busca CoreDNS dentro del mismo namespace y toFQDNs queda vacío.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from '../helpers/repo.ts';

const CILIUM_TEMPLATES = [
  'infra/helm/pokedex/templates/cilium-network-policies.yaml',
  'infra/helm/pokedex/templates/backup-gdrive-cronjob.yaml',
];

test('🛡️ Cilium L7 DNS: toda regla toEndpoints con k8s-app: kube-dns fija el namespace kube-system (AUD-INF-CILIUM-003)', () => {
  for (const relPath of CILIUM_TEMPLATES) {
    const content = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
    const docs = content.split(/^---\s*$/m).filter((doc) => /kind:\s*CiliumNetworkPolicy/.test(doc));
    assert.ok(docs.length > 0, `${relPath} debe definir al menos un documento CiliumNetworkPolicy`);

    let kubeDnsBlocks = 0;
    for (const doc of docs) {
      const lines = doc.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].includes('k8s-app: kube-dns')) {
          kubeDnsBlocks += 1;
          const window = lines.slice(Math.max(0, i - 3), Math.min(lines.length, i + 4)).join('\n');
          assert.ok(
            /"k8s:io\.kubernetes\.pod\.namespace":\s*"?kube-system"?/.test(window),
            `${relPath} (CiliumNetworkPolicy) declara k8s-app: kube-dns sin "k8s:io.kubernetes.pod.namespace": "kube-system"`,
          );
        }
      }
    }

    assert.ok(kubeDnsBlocks > 0, `${relPath} debe contener al menos una regla DNS Cilium con k8s-app: kube-dns`);
  }
});
