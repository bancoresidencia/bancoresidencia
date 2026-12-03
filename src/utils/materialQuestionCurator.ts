import type { MaterialIncidenceTier, MaterialInlineBlock } from '@/types/materials';
import type { MaterialSection } from '@/utils/materialMarkdownParser';

export interface CuratorDonutSlice {
  name?: string;
  label?: string;
  percentage?: number;
  value?: number;
  priority?: string;
  questionCount?: number;
  questions?: number;
}

export interface CuratorCandidateQuestion {
  id: string;
  year: number | null;
  banca?: string | null;
  especialidade?: string | null;
  tema?: string | null;
  foco?: string | null;
  subfoco?: string | null;
  sub_subfoco?: string | null;
  statement?: string | null;
  commentary?: string | null;
  is_anulada?: boolean | null;
  correct_answer?: string | null;
}

export interface SectionIncidenceClassification {
  isStructural: boolean;
  tier: MaterialIncidenceTier | null;
  targetCount: number;
  incidencePct?: number;
  matchedSliceName?: string;
}

export interface CuratedSectionResult {
  sectionId: string;
  sectionTitle: string;
  classification: SectionIncidenceClassification;
  selectedQuestions: Array<{
    id: string;
    year: number | null;
    banca: string | null;
    score: number;
    temporalTier: 'recent_2020_plus' | 'fallback_pre_2020';
  }>;
  block: MaterialInlineBlock | null;
}

const STOPWORDS = new Set([
  'a', 'o', 'e', 'de', 'da', 'do', 'das', 'dos', 'em', 'no', 'na', 'nos', 'nas',
  'para', 'por', 'com', 'sem', 'que', 'uma', 'um', 'uns', 'umas', 'ao', 'aos',
  'as', 'os', 'se', 'ou', 'mais', 'menos', 'como', 'qual', 'quais', 'sobre',
  'entre', 'apos', 'ate', 'pelo', 'pela', 'pelos', 'pelas', 'sao', 'ser', 'esta',
  'este', 'essa', 'esse', 'isso', 'sua', 'seu', 'suas', 'seus', 'nao', 'sim',
  'paciente', 'mulher', 'gestante', 'puerpera', 'quadro', 'clinico', 'clinica',
  'prova', 'provas', 'residencia', 'medica', 'diretriz', 'diretrizes', 'oficial',
  'oficiais', 'conduta', 'manejo', 'tratamento', 'diagnostico', 'diagnosticos',
  'criterio', 'criterios', 'papel', 'tempo', 'regra', 'ouro', 'padrao', 'imediato',
  'sequencial', 'algoritmo', 'decisorio', 'recente', 'mudou', 'ruptura', 'paradigma'
]);

const REFERENCE_BANCAS = new Set([
  'enare', 'enare/enamed', 'usp', 'usp-sp', 'usp/hcrp', 'unicamp', 'unicamp/hc',
  'unifesp', 'sus-sp', 'psu-mg', 'amrigs', 'uerj', 'unesp', 'inep revalida', 'revalida'
]);

export function normalizeCuratorText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeSignificant(value?: string | null): string[] {
  const norm = normalizeCuratorText(value);
  if (!norm) return [];
  const raw = norm.split(/[\s/-]+/);
  const unique = new Set<string>();
  for (const token of raw) {
    if (token.length >= 3 && !STOPWORDS.has(token) && !/^\d+$/.test(token)) {
      unique.add(token);
    }
  }
  return Array.from(unique);
}

function isStructuralSectionTitle(normTitle: string): boolean {
  return (
    normTitle.includes('o que mais cai') ||
    normTitle.includes('raio x') ||
    normTitle.includes('raio-x') ||
    normTitle.includes('diretrizes oficiais') ||
    normTitle.includes('consensos de referencia') ||
    normTitle.includes('referencias bibliograficas') ||
    normTitle.includes('pontos-chave') ||
    normTitle.includes('pontos chave')
  );
}

function isGuidelineUpdateSectionTitle(normTitle: string): boolean {
  return (
    normTitle.includes('o que mudou') ||
    normTitle.includes('ruptura de paradigma') ||
    normTitle.includes('atualizacao de diretriz')
  );
}

export function classifySectionIncidence(
  sectionTitle: string,
  donutSlices: CuratorDonutSlice[]
): SectionIncidenceClassification {
  const normTitle = normalizeCuratorText(sectionTitle);

  if (isStructuralSectionTitle(normTitle)) {
    return { isStructural: true, tier: null, targetCount: 0 };
  }

  if (isGuidelineUpdateSectionTitle(normTitle)) {
    return { isStructural: false, tier: 'update', targetCount: 2 };
  }

  const titleTokens = tokenizeSignificant(sectionTitle);
  let bestSlice: CuratorDonutSlice | null = null;
  let bestOverlap = 0;

  for (const slice of donutSlices) {
    const sliceName = slice.name || slice.label || '';
    const sliceTokens = tokenizeSignificant(sliceName);
    if (sliceTokens.length === 0) continue;

    let overlap = 0;
    for (const token of titleTokens) {
      if (sliceTokens.some((st) => st === token || st.startsWith(token) || token.startsWith(st))) {
        overlap += 1;
      }
    }

    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      bestSlice = slice;
    }
  }

  const pct =
    bestSlice && bestOverlap > 0
      ? Number(bestSlice.percentage ?? bestSlice.value ?? 0)
      : undefined;

  if (typeof pct === 'number' && !Number.isNaN(pct) && pct > 0) {
    if (pct >= 30) {
      return {
        isStructural: false,
        tier: 'critical',
        targetCount: 5,
        incidencePct: pct,
        matchedSliceName: bestSlice?.name || bestSlice?.label
      };
    }
    if (pct >= 20) {
      return {
        isStructural: false,
        tier: 'high',
        targetCount: 5,
        incidencePct: pct,
        matchedSliceName: bestSlice?.name || bestSlice?.label
      };
    }
    if (pct >= 8) {
      return {
        isStructural: false,
        tier: 'medium',
        targetCount: 3,
        incidencePct: pct,
        matchedSliceName: bestSlice?.name || bestSlice?.label
      };
    }
    return {
      isStructural: false,
      tier: 'low',
      targetCount: 2,
      incidencePct: pct,
      matchedSliceName: bestSlice?.name || bestSlice?.label
    };
  }

  // Sem fatia explícita correspondente: classifica como média recorrência padrão (3 questões)
  return {
    isStructural: false,
    tier: 'medium',
    targetCount: 3
  };
}

export function extractSectionKeywords(section: MaterialSection): {
  titleTokens: string[];
  bodyTokens: string[];
} {
  const titleParts: string[] = [];
  if (section.title) titleParts.push(section.title);
  for (const sub of section.subtopics) {
    titleParts.push(sub.title);
  }

  const boldTerms: string[] = [];
  for (const block of section.blocks) {
    const texts: string[] = [];
    if (block.type === 'paragraph') texts.push(block.text);
    else if (block.type === 'unordered-list' || block.type === 'ordered-list') {
      texts.push(...block.items);
    } else if (block.type === 'callout') {
      texts.push(block.title, ...block.lines);
    } else if (block.type === 'heading3' || block.type === 'heading4') {
      texts.push(block.text);
    } else if (block.type === 'table') {
      texts.push(...block.headers);
      for (const row of block.rows) {
        texts.push(...row);
      }
    }

    for (const t of texts) {
      const matches = t.match(/\*\*([^*]{3,80})\*\*/g);
      if (matches) {
        for (const m of matches) {
          boldTerms.push(m.slice(2, -2));
        }
      }
    }
  }

  const titleTokens = tokenizeSignificant(titleParts.join(' '));
  const titleSet = new Set(titleTokens);
  const bodyTokens = tokenizeSignificant(boldTerms.join(' ')).filter((t) => !titleSet.has(t));

  return { titleTokens, bodyTokens };
}

export function scoreQuestionCongruence(
  question: CuratorCandidateQuestion,
  keywords: { titleTokens: string[]; bodyTokens: string[]; genericTokens?: ReadonlySet<string> }
): number {
  const subfocoNorm = normalizeCuratorText(`${question.subfoco || ''} ${question.sub_subfoco || ''}`);
  const commentaryNorm = normalizeCuratorText(question.commentary);
  const statementNorm = normalizeCuratorText(question.statement);
  const genericSet = keywords.genericTokens ?? new Set<string>();

  const specificTitleTokens = keywords.titleTokens.filter((t) => !genericSet.has(t));
  const effectiveTitleTokens =
    specificTitleTokens.length > 0 ? specificTitleTokens : keywords.titleTokens;

  let specificMatches = 0;
  let score = 0;

  for (const token of effectiveTitleTokens) {
    let matched = false;
    if (subfocoNorm.includes(token)) {
      score += 28;
      matched = true;
    }
    if (statementNorm.includes(token)) {
      score += 22;
      matched = true;
    }
    if (commentaryNorm.includes(token)) {
      score += 12;
      matched = true;
    }
    if (matched) specificMatches += 1;
  }

  for (const token of keywords.bodyTokens.slice(0, 18)) {
    if (genericSet.has(token)) continue;
    if (statementNorm.includes(token)) {
      score += 10;
      specificMatches += 1;
    } else if (commentaryNorm.includes(token)) {
      score += 5;
      specificMatches += 1;
    }
  }

  if (specificMatches === 0) {
    return 0;
  }

  if (question.commentary && question.commentary.trim().length > 80) {
    score += 5;
  }

  const bancaNorm = normalizeCuratorText(question.banca);
  if (bancaNorm && REFERENCE_BANCAS.has(bancaNorm)) {
    score += 4;
  }

  return score;
}

export function selectQuestionsForMaterialSections(
  sections: MaterialSection[],
  donutSlices: CuratorDonutSlice[],
  candidateQuestions: CuratorCandidateQuestion[],
  options?: {
    minYearPriority?: number;
    minCongruenceScore?: number;
  }
): CuratedSectionResult[] {
  const minYearPriority = options?.minYearPriority ?? 2020;
  const minCongruenceScore = options?.minCongruenceScore ?? 24;

  const validPool = candidateQuestions.filter(
    (q) => !q.is_anulada && Boolean(q.correct_answer && q.correct_answer.trim())
  );

  const usedQuestionIds = new Set<string>();
  const results: CuratedSectionResult[] = [];

  // Processa primeiro atualização e alta recorrência para garantir as melhores questões recentes
  const indexedSections = sections
    .filter((s): s is MaterialSection & { title: string } => Boolean(s.title))
    .map((section, originalIdx) => ({
      section,
      originalIdx,
      classification: classifySectionIncidence(section.title, donutSlices)
    }));

  const priorityOrder = [...indexedSections].sort((a, b) => {
    const rank = (tier: MaterialIncidenceTier | null) =>
      tier === 'update' ? 0 : tier === 'critical' ? 1 : tier === 'high' ? 2 : tier === 'medium' ? 3 : tier === 'low' ? 4 : 5;
    const diff = rank(a.classification.tier) - rank(b.classification.tier);
    return diff !== 0 ? diff : a.originalIdx - b.originalIdx;
  });

  // Detecta tokens compartilhados por >= 45% das seções (ex.: "puerperal") para evitar falso match cruzado
  const sectionKeywordsMap = new Map<string, { titleTokens: string[]; bodyTokens: string[] }>();
  const tokenFreq = new Map<string, number>();
  let eligibleCount = 0;

  for (const entry of indexedSections) {
    if (entry.classification.isStructural) continue;
    eligibleCount += 1;
    const kw = extractSectionKeywords(entry.section);
    sectionKeywordsMap.set(entry.section.id, kw);
    for (const t of new Set(kw.titleTokens)) {
      tokenFreq.set(t, (tokenFreq.get(t) ?? 0) + 1);
    }
  }

  const genericTokens = new Set<string>();
  const freqThreshold = Math.max(2, Math.ceil(eligibleCount * 0.45));
  for (const [token, count] of tokenFreq.entries()) {
    if (count >= freqThreshold) genericTokens.add(token);
  }

  const resultByOriginalIdx = new Map<number, CuratedSectionResult>();

  for (const entry of priorityOrder) {
    const { section, originalIdx, classification } = entry;

    if (classification.isStructural || classification.targetCount <= 0 || !classification.tier) {
      resultByOriginalIdx.set(originalIdx, {
        sectionId: section.id,
        sectionTitle: section.title,
        classification,
        selectedQuestions: [],
        block: null
      });
      continue;
    }

    const keywords = {
      ...(sectionKeywordsMap.get(section.id) ?? extractSectionKeywords(section)),
      genericTokens
    };
    const scored = validPool
      .filter((q) => !usedQuestionIds.has(q.id))
      .map((q) => ({
        question: q,
        score: scoreQuestionCongruence(q, keywords),
        year: typeof q.year === 'number' ? q.year : 0
      }))
      .filter((item) => item.score >= minCongruenceScore);

    // Tier 1: year >= 2020 (mais recentes primeiro, desempatando por score de congruência)
    const tier1 = scored
      .filter((item) => item.year >= minYearPriority)
      .sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return b.score - a.score;
      });

    // Tier 2 (Fallback): year < 2020 (mais recentes primeiro) somente se faltar cota
    const tier2 = scored
      .filter((item) => item.year < minYearPriority)
      .sort((a, b) => {
        if (b.year !== a.year) return b.year - a.year;
        return b.score - a.score;
      });

    const chosen: CuratedSectionResult['selectedQuestions'] = [];

    for (const item of tier1) {
      if (chosen.length >= classification.targetCount) break;
      usedQuestionIds.add(item.question.id);
      chosen.push({
        id: item.question.id,
        year: item.question.year,
        banca: item.question.banca ?? null,
        score: item.score,
        temporalTier: 'recent_2020_plus'
      });
    }

    for (const item of tier2) {
      if (chosen.length >= classification.targetCount) break;
      usedQuestionIds.add(item.question.id);
      chosen.push({
        id: item.question.id,
        year: item.question.year,
        banca: item.question.banca ?? null,
        score: item.score,
        temporalTier: 'fallback_pre_2020'
      });
    }

    const cleanSectionTitle = section.title.replace(/^\d+\.\s*/, '');
    const block: MaterialInlineBlock | null =
      chosen.length > 0
        ? {
            id: `iq-${section.id}`,
            sectionId: section.id,
            type: 'questions',
            title: `Questões: ${cleanSectionTitle}`,
            questionIds: chosen.map((c) => c.id),
            limit: chosen.length,
            incidenceTier: classification.tier,
            incidencePct: classification.incidencePct,
            targetCount: classification.targetCount
          }
        : null;

    resultByOriginalIdx.set(originalIdx, {
      sectionId: section.id,
      sectionTitle: section.title,
      classification,
      selectedQuestions: chosen,
      block
    });
  }

  for (let i = 0; i < indexedSections.length; i += 1) {
    const res = resultByOriginalIdx.get(i);
    if (res) results.push(res);
  }

  return results;
}
