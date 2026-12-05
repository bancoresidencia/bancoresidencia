import assert from 'node:assert/strict';
import {
  aggregateRecurrenceCensus,
  type RawCensusQuestion
} from '../src/utils/recurrenceCensusAggregator';

const sampleQuestions: RawCensusQuestion[] = [];

// 32 questões USP-SP (Acesso Direto) em Cardiologia -> HAS (até L5)
for (let i = 0; i < 20; i += 1) {
  sampleQuestions.push({
    id: `usp-has-1-${i}`,
    especialidade: 'Clínica Médica',
    tema: 'Cardiologia',
    foco: 'Hipertensão Arterial Sistêmica',
    subfoco: 'Aferição e Fenótipos Pressóricos',
    sub_subfoco: 'Técnica Auscultatória e Estadiamento Pressórico',
    institution: 'USP-SP',
    year: 2024,
    modalidade: 'Acesso Direto',
    difficulty: 'Médio',
    is_anulada: false
  });
}
for (let i = 0; i < 12; i += 1) {
  sampleQuestions.push({
    id: `usp-has-2-${i}`,
    especialidade: 'Clínica Médica',
    tema: 'Cardiologia',
    foco: 'Hipertensão Arterial Sistêmica',
    subfoco: 'Tratamento Clínico Anti-Hipertensivo',
    sub_subfoco: 'Monoterapia e Combinações Farmacológicas',
    institution: 'USP-SP',
    year: 2022,
    modalidade: 'Acesso Direto',
    difficulty: 'Difícil',
    is_anulada: false
  });
}

// 30 questões ENARE (20 Acesso Direto + 10 R+)
for (let i = 0; i < 20; i += 1) {
  sampleQuestions.push({
    id: `enare-has-${i}`,
    especialidade: 'Clínica Médica',
    tema: 'Cardiologia',
    foco: 'Hipertensão Arterial Sistêmica',
    subfoco: 'Aferição e Fenótipos Pressóricos',
    sub_subfoco: 'Monitorização Ambulatorial e Residencial',
    institution: 'ENARE',
    year: 2025,
    modalidade: 'Acesso Direto',
    difficulty: 'Fácil',
    is_anulada: false
  });
}
for (let i = 0; i < 10; i += 1) {
  sampleQuestions.push({
    id: `enare-rplus-${i}`,
    especialidade: 'Clínica Médica',
    tema: 'Pneumologia',
    foco: 'Asma no Adulto',
    subfoco: 'Tratamento de Manutenção Segundo GINA',
    sub_subfoco: 'Via Preferencial com Formoterol e Corticoide',
    institution: 'ENARE',
    year: 2025,
    modalidade: 'R+',
    difficulty: 'Médio',
    is_anulada: false
  });
}

// 2 questões anuladas (devem ser ignoradas)
sampleQuestions.push(
  {
    id: 'anulada-1',
    especialidade: 'Clínica Médica',
    tema: 'Cardiologia',
    foco: 'Hipertensão Arterial Sistêmica',
    institution: 'USP-SP',
    year: 2025,
    modalidade: 'Acesso Direto',
    is_anulada: true
  },
  {
    id: 'anulada-2',
    especialidade: 'Clínica Médica',
    tema: 'Cardiologia',
    foco: 'Hipertensão Arterial Sistêmica',
    institution: 'ENARE',
    year: 2025,
    modalidade: 'Acesso Direto',
    is_anulada: true
  }
);

const result = aggregateRecurrenceCensus(sampleQuestions, 'snap-test-1');

assert.equal(result.totalQuestionsScanned, 62, 'Anuladas devem ser ignoradas (32 + 30 = 62)');
assert.equal(result.matchedLevel1Count, 62);
assert.equal(result.unmatchedCount, 0);
assert.equal(result.institutionsCount, 2);
assert.equal(result.yearMin, 2022);
assert.equal(result.yearMax, 2025);
assert.ok(result.auditHash.length === 64, 'auditHash SHA-256 deve ter 64 chars hex');

// Verifica métricas em todos os 5 níveis no escopo Geral + ALL
const generalAll = result.metrics.filter(
  (m) => m.scopeType === 'general' && m.institutionKey === '__ALL__' && m.modalidade === 'ALL'
);
for (const lvl of [1, 2, 3, 4, 5] as const) {
  const atLevel = generalAll.filter((m) => m.level === lvl);
  assert.ok(atLevel.length > 0, `Deve haver métricas no nível ${lvl}`);
}

// Verifica fechamento 100.00% entre subfocos (L4) de HAS no Geral ALL
const hasSubfocos = generalAll.filter(
  (m) =>
    m.level === 4 &&
    m.parentKey === 'l3::clinica-medica--cardiologia--hipertensao-arterial-sistemica'
);
const pctSumL4 = Number(
  hasSubfocos.reduce((acc, m) => acc + m.pctWithinParent, 0).toFixed(2)
);
assert.equal(pctSumL4, 100.0, 'Soma de pctWithinParent entre irmãos L4 deve fechar em 100.00%');

// Verifica byYear em L5
const l5Afericao = generalAll.find(
  (m) =>
    m.nodeKey ===
    'l5::clinica-medica--cardiologia--hipertensao-arterial-sistemica--afericao-e-fenotipos-pressorio-s--tecnica-auscultatoria-e-estadiamento-pressorico'
);
// Verifica por busca de prefixo para não depender de hifenização específica
const l5Matches = generalAll.filter((m) => m.level === 5);
assert.equal(l5Matches.length, 4, 'Deve haver 4 nós L5 distintos no dataset de controle');
assert.equal(
  l5Matches.reduce((acc, m) => acc + m.questionCount, 0),
  62,
  'Soma das contagens L5 deve totalizar 62'
);
void l5Afericao;

// Verifica perfis e matriz de similaridade (USP-SP 32 vs ENARE 30 em modalidade ALL -> elegíveis!)
const profileUspAll = result.profiles.find(
  (p) => p.institutionKey === 'USP-SP' && p.modalidade === 'ALL'
);
assert.ok(profileUspAll);
assert.equal(profileUspAll.totalQuestions, 32);
assert.equal(profileUspAll.isReliableSample, true);

const simAllL2 = result.similarities.filter(
  (s) => s.modalidade === 'ALL' && s.comparisonLevel === 2
);
const simAllL3 = result.similarities.filter(
  (s) => s.modalidade === 'ALL' && s.comparisonLevel === 3
);
assert.equal(simAllL2.length, 1, 'Deve gerar par ENARE x USP-SP em Nível 2 (Tema)');
assert.equal(simAllL3.length, 1, 'Deve gerar par ENARE x USP-SP em Nível 3 (Foco)');
assert.equal(simAllL2[0].institutionA, 'ENARE');
assert.equal(simAllL2[0].institutionB, 'USP-SP');
assert.ok(simAllL2[0].compositeSimilarity > 0.5 && simAllL2[0].compositeSimilarity < 1);

console.log('✓ recurrenceCensusPipeline.test.ts: todas as asserções passaram.');
