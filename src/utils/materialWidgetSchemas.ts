/**
 * Validador & Normalizador SSOT de Widgets Clínicos (TypeScript puro, sem `@/`).
 * Consumido por:
 *   1. `parseMaterialMarkdown()` (runtime — parse 1x no `useMemo`, zero raw JSON)
 *   2. `materialQualityGate.ts` (bloqueio na publicação)
 *   3. `tests/materialWidgets.test.ts` (`node --experimental-strip-types`)
 */

import {
  detectCanonicalScoreCollision,
  findCanonicalScoreByRef,
  type ClinicalScoreCriterion,
  type ClinicalScoreOption,
  type ClinicalScoreThreshold,
  type ClinicalScoreTier
} from './canonicalClinicalScoresRegistry';

export type WidgetValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; lang: string; issues: string[] };

export type NormalizedClinicalScore =
  | {
      kind: 'canonical';
      scoreRef: string;
      title?: string;
      subtitle?: string;
      presetCase?: Record<string, string | boolean>;
      examTraps?: string[];
    }
  | {
      kind: 'inline';
      scoreId?: string;
      title: string;
      subtitle?: string;
      requireAllSelected: boolean;
      criteria: ClinicalScoreCriterion[];
      thresholds: ClinicalScoreThreshold[];
      badge?: string;
    };

export interface NormalizedDiffDiagnosis {
  title?: string;
  subtitle?: string;
  entities: Array<{
    name: string;
    badge?: string;
    fields: Array<{ label: string; value: string }>;
    keyConduct?: string;
  }>;
}

export type SchemeTone = 'rose' | 'emerald' | 'amber' | 'accent' | 'purple' | 'neutral';

export type NormalizedClinicalScheme =
  | {
      geometry: 'comparison';
      variant: 'bipolar' | 'scenarios' | 'matrix-4q';
      title?: string;
      subtitle?: string;
      badge?: string;
      cards: Array<{
        title: string;
        label?: string;
        badge?: string;
        tone: SchemeTone;
        items: string[];
        conduct?: string;
        alert?: string;
      }>;
      pharmacotherapy?: { title: string; columns: Array<{ title: string; items: string[] }> };
      footerAlert?: { title: string; text: string };
    }
  | {
      geometry: 'sequence';
      variant: 'pipeline' | 'step-up' | 'timeline';
      title?: string;
      subtitle?: string;
      badge?: string;
      steps: Array<{
        marker: string;
        title: string;
        badge?: string;
        description?: string;
        items?: string[];
        criteria?: string;
        therapy?: string;
        conduct?: string;
        alert?: string;
      }>;
    };

export const RESERVED_WIDGET_LANGS = new Set([
  'clinical-score',
  'diff-diagnosis',
  'clinical-scheme',
  'visual-scheme'
]);

const MAX_WIDGET_JSON_BYTES = 32_768;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
}

function asStrArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean);
}

function parseJsonObject(
  raw: string,
  lang: string
): { ok: true; obj: Record<string, unknown> } | { ok: false; lang: string; issues: string[] } {
  if (raw.length > MAX_WIDGET_JSON_BYTES) {
    return { ok: false, lang, issues: [`Payload excede o limite de ${MAX_WIDGET_JSON_BYTES} bytes.`] };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) {
      return { ok: false, lang, issues: ['JSON raiz deve ser um objeto.'] };
    }
    return { ok: true, obj: parsed };
  } catch {
    return { ok: false, lang, issues: ['JSON malformado (erro de sintaxe).'] };
  }
}

function normalizeTier(raw: unknown): ClinicalScoreTier {
  if (raw === 'low' || raw === 'moderate' || raw === 'high' || raw === 'critical') return raw;
  return 'moderate';
}

function normalizeTone(raw: unknown, fallback: SchemeTone): SchemeTone {
  const s = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (s === 'rose' || s === 'red') return 'rose';
  if (s === 'emerald' || s === 'green') return 'emerald';
  if (s === 'amber' || s === 'yellow' || s === 'orange') return 'amber';
  if (s === 'purple' || s === 'violet') return 'purple';
  if (s === 'blue' || s === 'accent' || s === 'sky') return 'accent';
  return fallback;
}

export function validateClinicalScoreWidget(
  raw: string,
  options?: { enforceCanonicalRegistry?: boolean }
): WidgetValidationResult<NormalizedClinicalScore> {
  const lang = 'clinical-score';
  const parsedRes = parseJsonObject(raw, lang);
  if (!parsedRes.ok) return parsedRes;
  const obj = parsedRes.obj;

  // 1. Modo Canônico (`scoreRef`)
  const scoreRef = asStr(obj.scoreRef);
  if (scoreRef) {
    const canonical = findCanonicalScoreByRef(scoreRef);
    if (!canonical) {
      return { ok: false, lang, issues: [`scoreRef desconhecido no catálogo canônico: "${scoreRef}".`] };
    }
    const presetCase: Record<string, string | boolean> = {};
    if (isRecord(obj.presetCase)) {
      for (const [k, v] of Object.entries(obj.presetCase)) {
        if (typeof v === 'string' || typeof v === 'boolean') presetCase[k] = v;
      }
    }
    return {
      ok: true,
      data: {
        kind: 'canonical',
        scoreRef: canonical.scoreRef,
        title: asStr(obj.title),
        subtitle: asStr(obj.subtitle),
        presetCase: Object.keys(presetCase).length > 0 ? presetCase : undefined,
        examTraps: asStrArray(obj.examTraps)
      }
    };
  }

  // 2. Adapter retrocompatível para payloads legados (`parameters` + `actionThreshold`)
  if (Array.isArray(obj.parameters)) {
    const criteria: ClinicalScoreCriterion[] = [];
    for (let idx = 0; idx < obj.parameters.length; idx += 1) {
      const row = obj.parameters[idx];
      if (!isRecord(row)) continue;
      const param = asStr(row.parameter);
      if (!param) continue;
      const normal = asStr(row.normalRange);
      const trigger = asStr(row.alertTrigger);
      const meaning = asStr(row.clinicalMeaning);
      const hintParts = [
        normal ? `Normal: ${normal}` : '',
        trigger ? `Alerta: ${trigger}` : '',
        meaning ?? ''
      ].filter(Boolean);
      const pts = typeof row.points === 'number' && Number.isFinite(row.points) ? row.points : 1;
      criteria.push({
        id: `p_${idx}`,
        label: trigger ? `${param} (${trigger})` : param,
        kind: 'toggle',
        points: pts,
        hint: hintParts.join(' · ') || undefined
      });
    }
    if (criteria.length === 0) {
      return { ok: false, lang, issues: ['Payload legado sem parâmetros válidos.'] };
    }
    const at = isRecord(obj.actionThreshold) ? obj.actionThreshold : undefined;
    const protocol = asStr(at?.bundleProtocol) ?? 'Conduta Imediata';
    const triggerCond = asStr(at?.triggerCondition) ?? 'Presença de critério de alerta';
    const steps = asStrArray(at?.mandatorySteps);
    return {
      ok: true,
      data: {
        kind: 'inline',
        scoreId: asStr(obj.scoreId),
        title: asStr(obj.title) ?? 'Escore & Critérios Clínicos',
        subtitle: asStr(obj.subtitle),
        requireAllSelected: false,
        criteria,
        thresholds: [
          {
            min: 0,
            max: 0,
            tier: 'low',
            label: 'Nenhum critério de alerta marcado',
            conduct: 'Manter vigilância clínica habitual e reavaliar se houver alteração.'
          },
          {
            min: 1,
            max: null,
            tier: 'critical',
            label: protocol,
            conduct: triggerCond,
            steps
          }
        ]
      }
    };
  }

  // 3. Modo Inline v2 (`criteria` + `thresholds`)
  const title = asStr(obj.title);
  if (!title) {
    return { ok: false, lang, issues: ['Campo obrigatório "title" ausente em clinical-score inline.'] };
  }
  if (options?.enforceCanonicalRegistry) {
    const collision = detectCanonicalScoreCollision(asStr(obj.scoreId) ?? title);
    if (collision) {
      return {
        ok: false,
        lang,
        issues: [`Escore canônico "${collision}" detectado: use { "scoreRef": "${collision}" } em vez de inline.`]
      };
    }
  }
  if (!Array.isArray(obj.criteria) || obj.criteria.length === 0) {
    return { ok: false, lang, issues: ['Campo "criteria" deve ser um array não vazio.'] };
  }
  if (!Array.isArray(obj.thresholds) || obj.thresholds.length === 0) {
    return { ok: false, lang, issues: ['Campo "thresholds" deve ser um array não vazio.'] };
  }

  const criteria: ClinicalScoreCriterion[] = [];
  for (let i = 0; i < obj.criteria.length; i += 1) {
    const c = obj.criteria[i];
    if (!isRecord(c) || !asStr(c.label)) continue;
    const kind = c.kind === 'select' || Array.isArray(c.options) ? 'select' : 'toggle';
    const opts: ClinicalScoreOption[] = [];
    if (kind === 'select' && Array.isArray(c.options)) {
      for (let j = 0; j < c.options.length; j += 1) {
        const o = c.options[j];
        if (!isRecord(o) || !asStr(o.label) || typeof o.points !== 'number' || !Number.isFinite(o.points)) continue;
        opts.push({ id: asStr(o.id) ?? `opt_${j}`, label: asStr(o.label)!, points: o.points, hint: asStr(o.hint) });
      }
      if (opts.length === 0) continue;
    }
    criteria.push({
      id: asStr(c.id) ?? `c_${i}`,
      label: asStr(c.label)!,
      kind,
      hint: asStr(c.hint),
      isMajor: c.isMajor === true,
      points: typeof c.points === 'number' && Number.isFinite(c.points) ? c.points : 1,
      options: kind === 'select' ? opts : undefined
    });
  }

  const thresholds: ClinicalScoreThreshold[] = [];
  for (const t of obj.thresholds) {
    if (!isRecord(t) || !asStr(t.label) || !asStr(t.conduct)) continue;
    thresholds.push({
      min: typeof t.min === 'number' && Number.isFinite(t.min) ? t.min : undefined,
      max: t.max === null ? null : typeof t.max === 'number' && Number.isFinite(t.max) ? t.max : undefined,
      minMajor: typeof t.minMajor === 'number' ? t.minMajor : undefined,
      minMinor: typeof t.minMinor === 'number' ? t.minMinor : undefined,
      tier: normalizeTier(t.tier),
      label: asStr(t.label)!,
      conduct: asStr(t.conduct)!,
      steps: asStrArray(t.steps),
      examTrap: asStr(t.examTrap)
    });
  }

  if (criteria.length === 0 || thresholds.length === 0) {
    return { ok: false, lang, issues: ['Critérios ou faixas (thresholds) inválidos em clinical-score.'] };
  }

  return {
    ok: true,
    data: {
      kind: 'inline',
      scoreId: asStr(obj.scoreId),
      title,
      subtitle: asStr(obj.subtitle),
      requireAllSelected: obj.requireAllSelected === true,
      criteria,
      thresholds,
      badge: asStr(obj.badge)
    }
  };
}

const LEGACY_DIFF_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'feverDuration', label: 'Padrão febril' },
  { key: 'uterineSigns', label: 'Exame físico / Sinais' },
  { key: 'lochia', label: 'Lóquios / Secreção' },
  { key: 'hallmark', label: 'Achado-chave' }
];

export function validateDiffDiagnosisWidget(raw: string): WidgetValidationResult<NormalizedDiffDiagnosis> {
  const lang = 'diff-diagnosis';
  const parsedRes = parseJsonObject(raw, lang);
  if (!parsedRes.ok) return parsedRes;
  const obj = parsedRes.obj;

  if (!Array.isArray(obj.entities) || obj.entities.length === 0) {
    return { ok: false, lang, issues: ['Campo "entities" deve ser um array não vazio.'] };
  }

  const entities: NormalizedDiffDiagnosis['entities'] = [];
  for (const item of obj.entities) {
    if (!isRecord(item)) continue;
    const name = asStr(item.name);
    if (!name) continue;
    const fields: Array<{ label: string; value: string }> = [];
    if (Array.isArray(item.fields)) {
      for (const f of item.fields) {
        if (isRecord(f) && asStr(f.label) && asStr(f.value)) {
          fields.push({ label: asStr(f.label)!, value: asStr(f.value)! });
        }
      }
    } else {
      for (const legacy of LEGACY_DIFF_FIELDS) {
        const val = asStr(item[legacy.key]);
        if (val) fields.push({ label: legacy.label, value: val });
      }
    }
    entities.push({
      name,
      badge: asStr(item.badge) ?? asStr(item.period),
      fields,
      keyConduct: asStr(item.keyConduct) ?? asStr(item.conduct)
    });
  }

  if (entities.length === 0) {
    return { ok: false, lang, issues: ['Nenhuma entidade válida em diff-diagnosis.'] };
  }

  return {
    ok: true,
    data: {
      title: asStr(obj.title),
      subtitle: asStr(obj.subtitle),
      entities
    }
  };
}

export function validateClinicalSchemeWidget(raw: string): WidgetValidationResult<NormalizedClinicalScheme> {
  const lang = 'clinical-scheme';
  const parsedRes = parseJsonObject(raw, lang);
  if (!parsedRes.ok) return parsedRes;
  const parsed = parsedRes.obj;

  const obj = isRecord(parsed.data) ? { ...parsed.data, ...parsed } : parsed;
  const rawType = (asStr(obj.type) ?? 'bipolar').toLowerCase();
  const title = asStr(obj.title);
  const subtitle = asStr(obj.subtitle);
  const badge = asStr(obj.badge);

  // Geometria 1: COMPARISON (bipolar, scenarios, matrix-4q, alias "matrix")
  if (rawType === 'bipolar') {
    const left = isRecord(obj.leftColumn) ? obj.leftColumn : isRecord(obj.left) ? obj.left : null;
    const right = isRecord(obj.rightColumn) ? obj.rightColumn : isRecord(obj.right) ? obj.right : null;
    if (!left && !right) {
      return { ok: false, lang, issues: ['Esquema bipolar exige "leftColumn"/"rightColumn" (ou "left"/"right").'] };
    }
    const cards: Extract<NormalizedClinicalScheme, { geometry: 'comparison' }>['cards'] = [];
    if (left) {
      cards.push({
        title: asStr(left.title) ?? 'Fatores de Risco / Alerta',
        tone: normalizeTone(left.color, 'rose'),
        items: asStrArray(left.items),
        alert: asStr(left.alert)
      });
    }
    if (right) {
      cards.push({
        title: asStr(right.title) ?? 'Medidas de Proteção / Conduta',
        tone: normalizeTone(right.color, 'emerald'),
        items: asStrArray(right.items),
        alert: asStr(right.alert)
      });
    }
    return { ok: true, data: { geometry: 'comparison', variant: 'bipolar', title, subtitle, badge, cards } };
  }

  if (rawType === 'scenarios') {
    const list = Array.isArray(obj.scenarios) ? obj.scenarios : [];
    const tones: SchemeTone[] = ['emerald', 'accent', 'rose', 'amber'];
    const cards = list
      .filter(isRecord)
      .map((sc, idx) => ({
        title: asStr(sc.title) ?? `Cenário ${idx + 1}`,
        label: asStr(sc.label),
        badge: asStr(sc.badge),
        tone: tones[idx % tones.length],
        items: asStr(sc.desc) ?? asStr(sc.description) ? [asStr(sc.desc) ?? asStr(sc.description)!] : asStrArray(sc.items),
        conduct: asStr(sc.conduct),
        alert: asStr(sc.alert)
      }));
    if (cards.length === 0) return { ok: false, lang, issues: ['Esquema scenarios sem itens em "scenarios".'] };
    const pharma = isRecord(obj.pharmacotherapy) && Array.isArray(obj.pharmacotherapy.columns)
      ? {
          title: asStr(obj.pharmacotherapy.title) ?? 'Manejo Farmacológico Comparado',
          columns: obj.pharmacotherapy.columns
            .filter(isRecord)
            .map((c) => ({ title: asStr(c.title) ?? '', items: asStrArray(c.items) }))
            .filter((c) => c.title || c.items.length > 0)
        }
      : undefined;
    const footerAlert = isRecord(obj.footerAlert) && asStr(obj.footerAlert.text)
      ? { title: asStr(obj.footerAlert.title) ?? 'Ponto Crítico em Prova', text: asStr(obj.footerAlert.text)! }
      : undefined;
    return {
      ok: true,
      data: { geometry: 'comparison', variant: 'scenarios', title, subtitle, badge, cards, pharmacotherapy: pharma, footerAlert }
    };
  }

  if (rawType === 'matrix-4q' || rawType === 'matrix') {
    const tones: SchemeTone[] = ['rose', 'amber', 'accent', 'purple'];
    const source = Array.isArray(obj.quadrants) ? obj.quadrants : Array.isArray(obj.rows) ? obj.rows : [];
    const cards = source
      .filter(isRecord)
      .map((q, idx) => {
        const valueStr = asStr(q.value) ?? asStr(q.description) ?? asStr(q.desc);
        const items = asStrArray(q.items);
        if (items.length === 0 && valueStr) items.push(valueStr);
        return {
          title: asStr(q.title) ?? asStr(q.label) ?? `Item ${idx + 1}`,
          label: asStr(q.subtitle),
          badge: asStr(q.percentage) ?? asStr(q.badge),
          tone: tones[idx % tones.length],
          items,
          alert: asStr(q.alert)
        };
      });
    if (cards.length === 0) return { ok: false, lang, issues: ['Esquema matrix sem "quadrants" nem "rows".'] };
    return { ok: true, data: { geometry: 'comparison', variant: 'matrix-4q', title, subtitle, badge, cards } };
  }

  // Geometria 2: SEQUENCE (pipeline, step-up, timeline)
  if (rawType === 'pipeline' || rawType === 'step-up' || rawType === 'timeline') {
    const source = Array.isArray(obj.steps)
      ? obj.steps
      : Array.isArray(obj.events)
        ? obj.events
        : Array.isArray(obj.rows)
          ? obj.rows
          : [];
    const steps = source
      .filter(isRecord)
      .map((st, idx) => ({
        marker:
          asStr(st.time) ??
          (st.step !== undefined ? String(st.step) : undefined) ??
          (st.level !== undefined ? `Degrau ${st.level}` : undefined) ??
          (rawType === 'step-up' ? `Degrau ${idx + 1}` : `${idx + 1}`),
        title: asStr(st.title) ?? asStr(st.phase) ?? asStr(st.label) ?? `Etapa ${idx + 1}`,
        badge: asStr(st.badge),
        description: asStr(st.desc) ?? asStr(st.description) ?? asStr(st.value),
        items: asStrArray(st.items),
        criteria: asStr(st.criteria),
        therapy: asStr(st.therapy),
        conduct: asStr(st.conduct),
        alert: asStr(st.alert) ?? asStr(st.failCriteria)
      }));
    if (steps.length === 0) {
      return { ok: false, lang, issues: [`Esquema ${rawType} sem passos em "steps"/"events"/"rows".`] };
    }
    return {
      ok: true,
      data: {
        geometry: 'sequence',
        variant: rawType as 'pipeline' | 'step-up' | 'timeline',
        title,
        subtitle,
        badge,
        steps
      }
    };
  }

  return { ok: false, lang, issues: [`Tipo de clinical-scheme não suportado: "${rawType}".`] };
}
