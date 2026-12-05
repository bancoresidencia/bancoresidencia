import assert from 'node:assert/strict';
import { parseRecurrenceModalidade, parseYearParam } from '../src/lib/mapasAuth';
import {
  applyYearRangeToItems,
  mapMetricRow,
  mapProfileRow,
  mapSimilarityRow,
  mapSnapshotRow,
  mapTaxonomyNodeRow
} from '../src/services/recurrenceMapService';

// 1. parseRecurrenceModalidade
assert.equal(parseRecurrenceModalidade(null), 'ALL');
assert.equal(parseRecurrenceModalidade('R+'), 'R+');
assert.equal(parseRecurrenceModalidade('Revalida'), 'Revalida');
assert.equal(parseRecurrenceModalidade('invalida'), 'ALL');

// 2. mapSnapshotRow
const snap = mapSnapshotRow({
  id: 'uuid-1',
  run_key: 'census-v1',
  taxonomy_version: '3.0.0',
  year_min: 2018,
  year_max: 2026,
  total_questions_scanned: 1500,
  institutions_count: 12,
  status: 'certified',
  audit_hash: 'abc',
  notes: null,
  created_at: '2026-12-05T00:00:00Z',
  certified_at: '2026-12-05T00:01:00Z'
});
assert.equal(snap.runKey, 'census-v1');
assert.equal(snap.totalQuestionsScanned, 1500);

// 3. mapTaxonomyNodeRow
const node = mapTaxonomyNodeRow({
  node_key: 'l3::cm--cardio--has',
  level: 3,
  level_name: 'foco',
  parent_key: 'l2::cm--cardio',
  especialidade: 'Clínica Médica',
  tema: 'Cardiologia',
  foco: 'Hipertensão Arterial Sistêmica',
  subfoco: null,
  sub_subfoco: null,
  label: 'Hipertensão Arterial Sistêmica',
  slug: 'hipertensao-arterial-sistemica',
  material_slug: 'clinica-medica--cardiologia--hipertensao-arterial-sistemica',
  order_index: 0,
  taxonomy_version: '3.0.0',
  is_active: true
});
assert.equal(node.materialSlug, 'clinica-medica--cardiologia--hipertensao-arterial-sistemica');

// 4. mapMetricRow
const metric = mapMetricRow({
  snapshot_id: 'uuid-1',
  scope_type: 'institution',
  institution_key: 'USP-SP',
  modalidade: 'Acesso Direto',
  node_key: 'l3::cm--cardio--has',
  level: 3,
  parent_key: 'l2::cm--cardio',
  question_count: 24,
  parent_total_questions: 120,
  scope_total_questions: 1000,
  pct_within_parent: 20.0,
  pct_of_scope: 2.4,
  weighted_score: 52.5,
  heat_score: 88.5,
  priority_tier: 'critica',
  trend: 'alta',
  is_reliable_sample: true,
  by_year: { '2024': 10, '2025': 14 },
  difficulty_breakdown: { Médio: 18, Difícil: 6 }
});
assert.equal(metric.pctWithinParent, 20);
assert.equal(metric.byYear['2025'], 14);

// 5. mapProfileRow & mapSimilarityRow
const profile = mapProfileRow({
  snapshot_id: 'uuid-1',
  institution_key: 'ENARE',
  modalidade: 'ALL',
  institution_name: 'ENARE',
  uf: 'BR',
  macrorregiao: 'Nacional',
  banca_organizadora: 'FGV',
  total_questions: 500,
  year_min: 2020,
  year_max: 2026,
  by_year: { '2025': 120 },
  top_especialidades: [],
  top_temas: [],
  top_focos: [],
  is_reliable_sample: true
});
assert.equal(profile.bancaOrganizadora, 'FGV');

const sim = mapSimilarityRow({
  snapshot_id: 'uuid-1',
  modalidade: 'ALL',
  comparison_level: 2,
  institution_a: 'ENARE',
  institution_b: 'USP-SP',
  cosine_similarity: 0.91,
  js_similarity: 0.87,
  overlap_score: 0.82,
  composite_similarity: 0.8775,
  shared_top_nodes: [],
  divergent_nodes: [],
  sample_size_a: 500,
  sample_size_b: 450
});
assert.equal(sim.compositeSimilarity, 0.8775);

// 6. parseYearParam & applyYearRangeToItems
assert.equal(parseYearParam('2024'), 2024);
assert.equal(parseYearParam('1800'), null);
assert.equal(parseYearParam(null), null);

const filteredItems = applyYearRangeToItems(
  [
    {
      node,
      metric: {
        ...metric,
        nodeKey: node.nodeKey,
        byYear: { '2020': 10, '2024': 6, '2025': 4 }
      }
    },
    {
      node: { ...node, nodeKey: 'l3::cm--cardio--ic', orderIndex: 1 },
      metric: {
        ...metric,
        nodeKey: 'l3::cm--cardio--ic',
        byYear: { '2020': 20, '2024': 10 }
      }
    }
  ],
  2024,
  2025,
  { '2020': 30, '2024': 16, '2025': 4 }
);

assert.equal(filteredItems.length, 2);
const sumFilteredCount = filteredItems.reduce((a, b) => a + (b.metric?.questionCount ?? 0), 0);
assert.equal(sumFilteredCount, 20);
const sumFilteredPct = Number(
  filteredItems.reduce((a, b) => a + (b.metric?.pctWithinParent ?? 0), 0).toFixed(2)
);
assert.equal(sumFilteredPct, 100.0);

console.log('✓ recurrenceMapService.test.ts: todas as asserções passaram.');
