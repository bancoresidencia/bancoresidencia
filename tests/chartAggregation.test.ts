import assert from 'node:assert/strict';
import { aggregateChartSeries, DailyChartInput } from '../src/utils/chartAggregation';

function makeDay(dayNum: number, month = 11, year = 2026): DailyChartInput {
  const dd = String(dayNum).padStart(2, '0');
  const mm = String(month).padStart(2, '0');
  const dateKey = `${year}-${mm}-${dd}`;
  return {
    label: `${dd}/${mm}`,
    date: `${dd}/${mm}`,
    dateFull: `${dd}/${mm}`,
    dateKey,
    resolvidas: 10,
    acertos: 8,
    erros: 2,
    studySeconds: 1800, // 0.5h
    studyHours: 0.5,
    studyHoursFormatted: '30m',
    sessionsCount: 1
  };
}

const tenDays = Array.from({ length: 10 }, (_, idx) => makeDay(idx + 1, 11, 2026));

// 1. Day granularity preserves all 10 items
const byDay = aggregateChartSeries(tenDays, 'day');
assert.equal(byDay.length, 10);
assert.equal(byDay[0].resolvidas, 10);
assert.equal(byDay[0].studyHours, 0.5);

// 2. 3-day granularity groups into [3, 3, 3, 1] = 4 buckets with accumulated totals
const by3d = aggregateChartSeries(tenDays, '3d');
assert.equal(by3d.length, 4);
assert.equal(by3d[0].resolvidas, 30);
assert.equal(by3d[0].acertos, 24);
assert.equal(by3d[0].erros, 6);
assert.equal(by3d[0].studySeconds, 5400);
assert.equal(by3d[0].studyHours, 1.5);
assert.equal(by3d[0].sessionsCount, 3);
assert.equal(by3d[0].label, '01/11–03/11');
assert.equal(by3d[3].resolvidas, 10);

// 3. 7-day granularity groups into [7, 3] = 2 buckets
const by7d = aggregateChartSeries(tenDays, '7d');
assert.equal(by7d.length, 2);
assert.equal(by7d[0].resolvidas, 70);
assert.equal(by7d[0].studyHours, 3.5);
assert.equal(by7d[0].label, '01/11–07/11');
assert.equal(by7d[1].resolvidas, 30);
assert.equal(by7d[1].label, '08/11–10/11');

// 4. Month granularity groups across calendar months
const crossMonth = [makeDay(29, 10, 2026), makeDay(30, 10, 2026), makeDay(1, 11, 2026)];
const byMonth = aggregateChartSeries(crossMonth, 'month');
assert.equal(byMonth.length, 2);
assert.equal(byMonth[0].label, 'Out/26');
assert.equal(byMonth[0].resolvidas, 20);
assert.equal(byMonth[1].label, 'Nov/26');
assert.equal(byMonth[1].resolvidas, 10);

console.log('chartAggregation checks passed');
