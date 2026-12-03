import assert from 'node:assert';
import {
  buildMaterialSlug,
  getCanonicalTaxonomyIndex,
  resolveCanonicalFocusNode
} from '../src/utils/materialsTaxonomy';
import { buildFocusKey } from '../src/utils/studyScheduleStorage';

console.log('--- TEST SUITE: Materials Canonical Taxonomy & Sequential Ordering ---');

const index = getCanonicalTaxonomyIndex();

// 1. Exact canonical counts (6 specialties, 95 themes, 786 foci)
const specialties = new Set(index.flat.map((n) => n.especialidade));
const themes = new Set(index.flat.map((n) => `${n.especialidade}::${n.tema}`));

assert.strictEqual(specialties.size, 6, 'Deve conter exatamente 6 especialidades canônicas');
assert.strictEqual(themes.size, 95, 'Deve conter exatamente 95 temas canônicos');
assert.strictEqual(index.flat.length, 786, 'Deve conter exatamente 786 focos canônicos');

for (const expected of [
  'Clínica Médica',
  'Cirurgia Geral',
  'Pediatria',
  'Ginecologia',
  'Obstetrícia',
  'Medicina Preventiva e Social'
]) {
  assert.ok(specialties.has(expected), `Especialidade ausente: ${expected}`);
}

// 2. Unique slugs & focusKeys matching Cronograma SSOT
assert.strictEqual(index.bySlug.size, 786, 'Todos os 786 slugs devem ser únicos');
assert.strictEqual(index.byFocusKey.size, 786, 'Todos os 786 focusKeys devem ser únicos');

for (let i = 0; i < index.flat.length; i += 1) {
  const node = index.flat[i];
  assert.strictEqual(node.orderIndex, i);
  assert.strictEqual(
    node.focusKey,
    buildFocusKey(node.especialidade, node.tema, node.foco),
    `focusKey divergente do Cronograma em ${node.foco}`
  );
  assert.strictEqual(
    node.slug,
    buildMaterialSlug(node.especialidade, node.tema, node.foco),
    `slug divergente em ${node.foco}`
  );

  if (i === 0) {
    assert.strictEqual(node.prevSlug, null);
  } else {
    assert.strictEqual(node.prevSlug, index.flat[i - 1].slug);
  }

  if (i === index.flat.length - 1) {
    assert.strictEqual(node.nextSlug, null);
  } else {
    assert.strictEqual(node.nextSlug, index.flat[i + 1].slug);
  }
}

// 3. Legacy "Ginecologia e Obstetrícia" resolution into canonical split specialties
const obsSample = index.flat.find((n) => n.especialidade === 'Obstetrícia');
assert.ok(obsSample, 'Deve haver focos em Obstetrícia');
const resolvedLegacy = resolveCanonicalFocusNode({
  specialty: 'Ginecologia e Obstetrícia',
  theme: obsSample.tema,
  focus: obsSample.foco
});
assert.ok(resolvedLegacy, 'Deve resolver especialidade legada Ginecologia e Obstetrícia');
assert.strictEqual(resolvedLegacy.focusKey, obsSample.focusKey);

console.log('✅ All materials taxonomy tests passed! (6 specialties, 95 themes, 786 foci)');
