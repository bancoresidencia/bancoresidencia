import assert from 'node:assert/strict';
import {
  buildCanonicalTaxonomyNodes,
  toTaxonomyNodeDbRow
} from '../src/utils/recurrenceTaxonomyBuilder';
import { getCanonicalTaxonomyIndex } from '../src/utils/materialsTaxonomy';

const built = buildCanonicalTaxonomyNodes();

// 1. Contagem exata dos 5 níveis da taxonomia canônica v3.0.0
assert.equal(built.countsByLevel[1], 6, 'Deve haver 6 especialidades (L1)');
assert.equal(built.countsByLevel[2], 95, 'Deve haver 95 temas (L2)');
assert.equal(built.countsByLevel[3], 786, 'Deve haver 786 focos (L3)');
assert.equal(built.countsByLevel[4], 2471, 'Deve haver 2471 subfocos (L4)');
assert.equal(built.countsByLevel[5], 5116, 'Deve haver 5116 sub-subfocos (L5)');
assert.equal(built.nodes.length, 8474, 'Total deve ser exatamente 8474 nós');

// 2. Integridade referencial: todo nó L2..L5 aponta para um parentKey existente de nível L-1
const nodeByKey = new Map(built.nodes.map((n) => [n.nodeKey, n]));
for (const node of built.nodes) {
  if (node.level === 1) {
    assert.equal(node.parentKey, null, `L1 ${node.nodeKey} não deve ter parentKey`);
  } else {
    assert.ok(node.parentKey, `Nó ${node.nodeKey} deve ter parentKey`);
    const parent = nodeByKey.get(node.parentKey);
    assert.ok(parent, `Parent ${node.parentKey} não encontrado para ${node.nodeKey}`);
    assert.equal(parent.level, node.level - 1, `Parent de ${node.nodeKey} deve ser nível ${node.level - 1}`);
  }
}

// 3. Vínculo 1:1 com material_slug do catálogo /materiais no nível 3 (Foco)
const materialIndex = getCanonicalTaxonomyIndex();
const focusNodes = built.nodes.filter((n) => n.level === 3);
assert.equal(focusNodes.length, materialIndex.flat.length, 'Total de focos deve bater com materialsTaxonomy');
for (const fn of focusNodes) {
  assert.ok(fn.materialSlug, `Foco ${fn.nodeKey} deve ter materialSlug`);
  assert.ok(
    materialIndex.bySlug.has(fn.materialSlug),
    `materialSlug ${fn.materialSlug} deve existir em getCanonicalTaxonomyIndex()`
  );
}

// 4. Conversão para linha de banco (snake_case)
const sampleDbRow = toTaxonomyNodeDbRow(focusNodes[0]);
assert.equal(sampleDbRow.node_key, focusNodes[0].nodeKey);
assert.equal(sampleDbRow.material_slug, focusNodes[0].materialSlug);
assert.equal(sampleDbRow.level, 3);

console.log('✓ recurrenceTaxonomyBuilder.test.ts: todas as asserções passaram (8474 nós validados).');
