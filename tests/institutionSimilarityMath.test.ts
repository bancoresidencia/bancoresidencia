import assert from 'node:assert/strict';
import {
  buildInstitutionSimilarityMatrix,
  computeInstitutionPairSimilarity
} from '../src/utils/institutionSimilarityMath';

const labels = new Map<string, string>([
  ['l2::cm--cardio', 'Cardiologia'],
  ['l2::cm--pneumo', 'Pneumologia'],
  ['l2::cm--nefro', 'Nefrologia']
]);

// 1. Vetores idênticos -> similaridade = 1.0
const identical = computeInstitutionPairSimilarity({
  snapshotId: 'snap-1',
  modalidade: 'Acesso Direto',
  comparisonLevel: 2,
  first: {
    institutionKey: 'USP-SP',
    totalQuestions: 100,
    weightsByNode: { 'l2::cm--cardio': 50, 'l2::cm--pneumo': 30, 'l2::cm--nefro': 20 }
  },
  second: {
    institutionKey: 'ENARE',
    totalQuestions: 200,
    weightsByNode: { 'l2::cm--cardio': 100, 'l2::cm--pneumo': 60, 'l2::cm--nefro': 40 }
  },
  labelsByNodeKey: labels
});

assert.equal(identical.institutionA, 'ENARE'); // ordem lexicográfica garantida
assert.equal(identical.institutionB, 'USP-SP');
assert.equal(identical.cosineSimilarity, 1);
assert.equal(identical.jsSimilarity, 1);
assert.equal(identical.overlapScore, 1);
assert.equal(identical.compositeSimilarity, 1);
assert.equal(identical.divergentNodes.length, 0);
assert.equal(identical.sharedTopNodes[0].label, 'Cardiologia');

// 2. Vetores ortogonais -> similaridade = 0.0
const orthogonal = computeInstitutionPairSimilarity({
  snapshotId: 'snap-1',
  modalidade: 'ALL',
  comparisonLevel: 2,
  first: {
    institutionKey: 'INST-A',
    totalQuestions: 50,
    weightsByNode: { 'l2::cm--cardio': 50 }
  },
  second: {
    institutionKey: 'INST-B',
    totalQuestions: 50,
    weightsByNode: { 'l2::cm--nefro': 50 }
  },
  labelsByNodeKey: labels
});

assert.equal(orthogonal.cosineSimilarity, 0);
assert.equal(orthogonal.jsSimilarity, 0);
assert.equal(orthogonal.overlapScore, 0);
assert.equal(orthogonal.compositeSimilarity, 0);
assert.equal(orthogonal.sharedTopNodes.length, 0);
assert.equal(orthogonal.divergentNodes.length, 2);

// 3. Matriz triangular superior filtra instituições abaixo do corte N_min = 30
const matrix = buildInstitutionSimilarityMatrix({
  snapshotId: 'snap-1',
  modalidade: 'ALL',
  comparisonLevel: 2,
  labelsByNodeKey: labels,
  institutions: [
    { institutionKey: 'A', totalQuestions: 40, weightsByNode: { 'l2::cm--cardio': 40 } },
    { institutionKey: 'B', totalQuestions: 35, weightsByNode: { 'l2::cm--cardio': 20, 'l2::cm--nefro': 15 } },
    { institutionKey: 'PEQUENA', totalQuestions: 10, weightsByNode: { 'l2::cm--pneumo': 10 } }
  ]
});

assert.equal(matrix.length, 1);
assert.equal(matrix[0].institutionA, 'A');
assert.equal(matrix[0].institutionB, 'B');

console.log('✓ institutionSimilarityMath.test.ts: todas as asserções passaram.');
