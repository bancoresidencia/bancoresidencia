import assert from 'node:assert';
import {
  classifySectionIncidence,
  selectQuestionsForMaterialSections,
  type CuratorCandidateQuestion,
  type CuratorDonutSlice
} from '../src/utils/materialQuestionCurator';
import type { MaterialSection } from '../src/utils/materialMarkdownParser';

console.log('--- TEST SUITE: Material Inline Question Curator (Incidence + Temporal >= 2020) ---');

const slices: CuratorDonutSlice[] = [
  { name: 'Endometrite Puerperal: Diagnóstico & Clínica', percentage: 26.1 },
  { name: 'Morbidade Febril Puerperal & Critérios', percentage: 10.4 },
  { name: 'Infecção de Ferida Operatória', percentage: 5.2 }
];

// 1. Proportionality rule
assert.strictEqual(
  classifySectionIncidence('1. O Que Mais Cai nas Provas de Residência Médica', slices).targetCount,
  0
);
assert.strictEqual(
  classifySectionIncidence('2. Morbidade Febril Puerperal: Critérios', slices).targetCount,
  3
);
assert.strictEqual(
  classifySectionIncidence('4. Endometrite Puerperal: Tríade de Bumm', slices).targetCount,
  5
);
assert.strictEqual(
  classifySectionIncidence('6. O Que Mudou na Diretriz Recente?', slices).targetCount,
  2
);
assert.strictEqual(
  classifySectionIncidence('7. Infecção de Ferida Operatória', slices).targetCount,
  2
);
assert.strictEqual(
  classifySectionIncidence('9. Diretrizes Oficiais & Consensos de Referência', slices).targetCount,
  0
);

// 2. Temporal priority (>= 2020 recent-first) + fallback (< 2020) + zero duplicates
const sections: MaterialSection[] = [
  {
    id: 'sec-morbidade',
    title: '2. Morbidade Febril Puerperal: Critérios Diagnósticos',
    blocks: [{ type: 'paragraph', text: 'Define-se **morbidade febril puerperal** como febre ≥ 38°C após 24h.' }],
    subtopics: []
  },
  {
    id: 'sec-endometrite',
    title: '4. Endometrite Puerperal: Tríade de Bumm',
    blocks: [{ type: 'paragraph', text: 'A **endometrite puerperal** cursa com **Tríade de Bumm** e **lóquios fétidos**.' }],
    subtopics: []
  }
];

const candidates: CuratorCandidateQuestion[] = [
  { id: 'q-end-2016', year: 2016, banca: 'USP', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'A' },
  { id: 'q-end-2018', year: 2018, banca: 'ENARE', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'B' },
  { id: 'q-end-2019', year: 2019, banca: 'UNICAMP', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'C' },
  { id: 'q-end-2020', year: 2020, banca: 'SUS-SP', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'A' },
  { id: 'q-end-2023', year: 2023, banca: 'ENARE', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'D' },
  { id: 'q-end-2025', year: 2025, banca: 'USP', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm com lóquios fétidos', commentary: 'Endometrite puerperal clássica com tríade de Bumm.', correct_answer: 'A' },
  { id: 'q-end-anulada', year: 2026, banca: 'USP', subfoco: 'Endometrite Puerperal', statement: 'Tríade de Bumm', commentary: 'Endometrite puerperal', is_anulada: true, correct_answer: 'A' },
  { id: 'q-morb-2024', year: 2024, banca: 'ENARE', subfoco: 'Morbidade Febril Puerperal', statement: 'Critério de morbidade febril puerperal após 24 horas', commentary: 'Morbidade febril puerperal exige temperatura ≥ 38°C.', correct_answer: 'A' },
  { id: 'q-morb-2022', year: 2022, banca: 'USP', subfoco: 'Morbidade Febril Puerperal', statement: 'Critério de morbidade febril puerperal', commentary: 'Morbidade febril puerperal.', correct_answer: 'B' },
  { id: 'q-morb-2021', year: 2021, banca: 'PSU-MG', subfoco: 'Morbidade Febril Puerperal', statement: 'Morbidade febril puerperal no 3º dia', commentary: 'Critérios de morbidade febril puerperal.', correct_answer: 'C' },
  { id: 'q-morb-2017', year: 2017, banca: 'USP', subfoco: 'Morbidade Febril Puerperal', statement: 'Morbidade febril puerperal antiga', commentary: 'Critérios de morbidade febril puerperal.', correct_answer: 'A' }
];

const curated = selectQuestionsForMaterialSections(sections, slices, candidates);
const morbResult = curated.find((r) => r.sectionId === 'sec-morbidade');
const endResult = curated.find((r) => r.sectionId === 'sec-endometrite');

assert.ok(morbResult && endResult);
assert.strictEqual(morbResult.selectedQuestions.length, 3, 'Média recorrência deve selecionar 3 questões');
assert.deepStrictEqual(
  morbResult.selectedQuestions.map((q) => q.id),
  ['q-morb-2024', 'q-morb-2022', 'q-morb-2021'],
  'Deve priorizar >= 2020 em ordem decrescente sem usar 2017'
);

assert.strictEqual(endResult.selectedQuestions.length, 5, 'Alta recorrência deve selecionar 5 questões');
assert.deepStrictEqual(
  endResult.selectedQuestions.map((q) => q.id),
  ['q-end-2025', 'q-end-2023', 'q-end-2020', 'q-end-2019', 'q-end-2018'],
  'Deve priorizar >= 2020 (2025, 2023, 2020) e completar com fallback < 2020 mais recente (2019, 2018), ignorando anulada'
);

const allSelectedIds = curated.flatMap((r) => r.selectedQuestions.map((q) => q.id));
assert.strictEqual(new Set(allSelectedIds).size, allSelectedIds.length, 'Nenhuma questão pode se repetir entre seções');

console.log('✅ All material inline question curator tests passed!');
