import assert from 'node:assert/strict';
import {
  allocateHareNiemeyerPercentages,
  calculateTemporalWeight,
  classifyPriorityTier,
  classifyRecurrenceTrend,
  computeHeatScores,
  isReliableSample
} from '../src/utils/recurrenceMath';

// 1. Curva temporal progressiva
assert.equal(calculateTemporalWeight(2020), 1.0);
assert.equal(calculateTemporalWeight(2018), 1.0);
assert.equal(calculateTemporalWeight(2024), 2.4);
assert.equal(calculateTemporalWeight(2026), 3.1);
assert.equal(calculateTemporalWeight(null), 1.0);

// 2. Hare-Niemeyer: fechamento estrito em 100.00% mesmo com dízimas periódicas
const thirds = allocateHareNiemeyerPercentages([
  { key: 'a', count: 1, weightedScore: 3 },
  { key: 'b', count: 1, weightedScore: 2 },
  { key: 'c', count: 1, weightedScore: 1 }
]);
const sumThirds = Number(
  Array.from(thirds.values())
    .reduce((acc, v) => acc + v, 0)
    .toFixed(2)
);
assert.equal(sumThirds, 100.0);
assert.equal(thirds.get('a'), 33.34); // desempate por maior weightedScore
assert.equal(thirds.get('b'), 33.33);
assert.equal(thirds.get('c'), 33.33);

// Caso com zero total
const emptyAlloc = allocateHareNiemeyerPercentages([
  { key: 'x', count: 0 },
  { key: 'y', count: 0 }
]);
assert.equal(emptyAlloc.get('x'), 0);
assert.equal(emptyAlloc.get('y'), 0);

// 3. Tendência temporal + N_min = 6
assert.equal(classifyRecurrenceTrend({ '2025': 5 }, 5), 'insuficiente');
assert.equal(classifyRecurrenceTrend({ '2024': 3, '2022': 3 }, 6), 'alta');
assert.equal(classifyRecurrenceTrend({ '2019': 9, '2020': 1 }, 10), 'queda');
assert.equal(classifyRecurrenceTrend({ '2022': 8, '2024': 2 }, 10), 'estavel');

// 4. Heat score & prioridade
const heat = computeHeatScores([
  { key: 'top', weightedScore: 50, count: 10 },
  { key: 'mid', weightedScore: 25, count: 5 },
  { key: 'zero', weightedScore: 10, count: 0 }
]);
assert.equal(heat.get('top'), 100);
assert.equal(heat.get('mid'), 50);
assert.equal(heat.get('zero'), 0);
assert.equal(classifyPriorityTier(100, 10), 'critica');
assert.equal(classifyPriorityTier(50, 5), 'alta');
assert.equal(classifyPriorityTier(25, 3), 'media');
assert.equal(classifyPriorityTier(15, 2), 'baixa');

// 5. Amostra mínima
assert.equal(isReliableSample(5), false);
assert.equal(isReliableSample(6), true);

console.log('✓ recurrenceMath.test.ts: todas as asserções passaram.');
