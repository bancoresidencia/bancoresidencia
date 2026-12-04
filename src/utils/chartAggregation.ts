export type ChartGranularity = 'day' | '3d' | '7d' | 'month';

export interface DailyChartInput {
  label: string;
  date: string;
  dateFull: string;
  dateKey?: string; // YYYY-MM-DD (used for month grouping)
  resolvidas?: number;
  acertos?: number;
  erros?: number;
  studySeconds: number;
  studyHours: number;
  studyHoursFormatted: string;
  sessionsCount: number;
  answered?: number;
  correct?: number;
  trendTotal?: number;
  trendAcertos?: number;
  trendStudyHours?: number;
}

export interface AggregatedChartPoint extends DailyChartInput {
  resolvidas: number;
  acertos: number;
  erros: number;
  answered: number;
  correct: number;
  trendTotal: number;
  trendAcertos: number;
  trendStudyHours: number;
}

const MONTHS_SHORT_PT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'
];

function formatDurationCompact(totalSec: number): string {
  if (Number.isNaN(totalSec) || totalSec <= 0) return '0m';
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  if (m > 0) return `${m}m`;
  return `${Math.floor(totalSec % 60)}s`;
}

function getShortDayMonth(item: DailyChartInput): string {
  if (item.dateKey && /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)) {
    const [, mm, dd] = item.dateKey.split('-');
    return `${dd}/${mm}`;
  }
  if (/^\d{2}\/\d{2}$/.test(item.date)) return item.date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
    const [, mm, dd] = item.date.split('-');
    return `${dd}/${mm}`;
  }
  return item.label;
}

function getMonthBucketKey(item: DailyChartInput): string {
  const source = item.dateKey || item.date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(source)) {
    return source.slice(0, 7); // YYYY-MM
  }
  return 'unknown';
}

function formatMonthBucketLabels(monthKey: string): { label: string; dateFull: string } {
  if (/^\d{4}-\d{2}$/.test(monthKey)) {
    const [year, monthStr] = monthKey.split('-');
    const monthIdx = Math.max(0, Math.min(11, Number(monthStr) - 1));
    const shortName = MONTHS_SHORT_PT[monthIdx] || monthStr;
    return {
      label: `${shortName}/${year.slice(2)}`,
      dateFull: `${shortName} de ${year}`
    };
  }
  return { label: monthKey, dateFull: monthKey };
}

function applyMovingAverage(points: AggregatedChartPoint[]): AggregatedChartPoint[] {
  const n = points.length;
  const windowSize = n <= 6 ? 2 : n <= 31 ? 3 : 5;

  return points.map((item, idx) => {
    const startIdx = Math.max(0, idx - windowSize + 1);
    const slice = points.slice(startIdx, idx + 1);
    const avgTotal = slice.reduce((acc, curr) => acc + curr.resolvidas, 0) / slice.length;
    const avgAcertos = slice.reduce((acc, curr) => acc + curr.acertos, 0) / slice.length;
    const avgStudyHours = slice.reduce((acc, curr) => acc + curr.studyHours, 0) / slice.length;

    return {
      ...item,
      trendTotal: Number(avgTotal.toFixed(1)),
      trendAcertos: Number(avgAcertos.toFixed(1)),
      trendStudyHours: Number(avgStudyHours.toFixed(2))
    };
  });
}

function normalizeDayItem(item: DailyChartInput): AggregatedChartPoint {
  const resolvidas = item.resolvidas ?? item.answered ?? 0;
  const acertos = item.acertos ?? item.correct ?? 0;
  const erros = item.erros ?? Math.max(0, resolvidas - acertos);

  return {
    ...item,
    resolvidas,
    acertos,
    erros,
    answered: resolvidas,
    correct: acertos,
    trendTotal: item.trendTotal ?? resolvidas,
    trendAcertos: item.trendAcertos ?? acertos,
    trendStudyHours: item.trendStudyHours ?? item.studyHours
  };
}

/**
 * Aggregates a daily chart series into 1-day, 3-day, 7-day, or calendar-month buckets,
 * summing counts/durations and recomputing moving averages.
 */
export function aggregateChartSeries(
  items: DailyChartInput[],
  granularity: ChartGranularity
): AggregatedChartPoint[] {
  if (items.length === 0) return [];

  if (granularity === 'day') {
    return applyMovingAverage(items.map(normalizeDayItem));
  }

  const buckets: DailyChartInput[][] = [];

  if (granularity === '3d' || granularity === '7d') {
    const size = granularity === '3d' ? 3 : 7;
    for (let i = 0; i < items.length; i += size) {
      buckets.push(items.slice(i, i + size));
    }
  } else {
    const monthMap = new Map<string, DailyChartInput[]>();
    for (const item of items) {
      const key = getMonthBucketKey(item);
      const list = monthMap.get(key);
      if (list) list.push(item);
      else monthMap.set(key, [item]);
    }
    for (const group of monthMap.values()) {
      buckets.push(group);
    }
  }

  const aggregated: AggregatedChartPoint[] = buckets.map((group) => {
    const first = group[0];
    const last = group[group.length - 1];

    let resolvidas = 0;
    let acertos = 0;
    let erros = 0;
    let studySeconds = 0;
    let sessionsCount = 0;

    for (const item of group) {
      const itemRes = item.resolvidas ?? item.answered ?? 0;
      const itemCor = item.acertos ?? item.correct ?? 0;
      const itemErr = item.erros ?? Math.max(0, itemRes - itemCor);
      resolvidas += itemRes;
      acertos += itemCor;
      erros += itemErr;
      studySeconds += item.studySeconds || 0;
      sessionsCount += item.sessionsCount || 0;
    }

    const studyHours = Number((studySeconds / 3600).toFixed(2));
    const studyHoursFormatted = formatDurationCompact(studySeconds);

    let label = first.label;
    let dateFull = first.dateFull;

    if (granularity === 'month') {
      const formatted = formatMonthBucketLabels(getMonthBucketKey(first));
      label = formatted.label;
      dateFull = formatted.dateFull;
    } else if (group.length > 1) {
      const startShort = getShortDayMonth(first);
      const endShort = getShortDayMonth(last);
      label = `${startShort}–${endShort}`;
      dateFull = `${startShort} a ${endShort}`;
    }

    return {
      label,
      date: first.date,
      dateFull,
      dateKey: first.dateKey,
      resolvidas,
      acertos,
      erros,
      answered: resolvidas,
      correct: acertos,
      studySeconds,
      studyHours,
      studyHoursFormatted,
      sessionsCount,
      trendTotal: resolvidas,
      trendAcertos: acertos,
      trendStudyHours: studyHours
    };
  });

  return applyMovingAverage(aggregated);
}
