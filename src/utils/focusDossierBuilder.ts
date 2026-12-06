export interface DossierQuestionSample {
  id: string;
  subfoco: string;
  subSubfoco: string;
  institution: string;
  year: number | null;
  modalidade: string;
  statement: string;
  options: unknown;
  correctAnswer: string | null;
  commentary: string | null;
}

export interface DossierSubSubfocoHeat {
  nodeKey: string;
  label: string;
  questionCount: number;
  percentageWithinSubfoco: number;
  heatScore: number;
  bancas: string[];
  sampleQuestionIds: string[];
}

export interface DossierSubfocoChapter {
  chapterOrder: number;
  didacticStage: number;
  nodeKey: string;
  label: string;
  questionCount: number;
  percentageWithinFocus: number;
  heatScore: number;
  priorityTier: string;
  topBancas: Array<{ institution: string; count: number }>;
  subSubfocos: DossierSubSubfocoHeat[];
  sampleQuestions: DossierQuestionSample[];
  allQuestionIds: string[];
}

export interface DossierGuidelineSource {
  id: string;
  slug: string;
  titlePtbr: string;
  organization: string;
  editionYear: string;
  coverageRole: 'primary' | 'secondary';
  storageBucket: string;
  jsonPath: string | null;
  imagesManifest: unknown;
  fullTextContent: unknown;
}

export interface DossierGuidelineAudit {
  status: 'ok' | 'partial_or_stub' | 'mismatch' | 'missing';
  targetExpectation: string;
  foundCount: number;
  primaryGuideline: {
    slug: string;
    titlePtbr: string;
    editionYear: string;
    charCount: number;
    sectionCount: number;
    matchesFocus: boolean;
  } | null;
  warnings: string[];
}

export interface FocusProductionDossier {
  generatedAt: string;
  focusSlug: string;
  focusKey: string;
  especialidade: string;
  tema: string;
  foco: string;
  totalQuestionsInFocus: number;
  guidelines: DossierGuidelineSource[];
  guidelineAudit?: DossierGuidelineAudit;
  chapters: DossierSubfocoChapter[];
}

const DIDACTIC_RULES: Array<{ stage: number; patterns: RegExp[] }> = [
  {
    stage: 1,
    patterns: [
      /\b(conceit|definic|epidemiolog|introduc|morbidade|criterios gerais)/
    ]
  },
  {
    stage: 2,
    patterns: [
      /\b(etiolog|microbiolog|agentes|fatores de risco|predisponent|profilax|prevenc|rastreament)/
    ]
  },
  {
    stage: 3,
    patterns: [
      /\b(fisiopatolog|patogen|mecanism|histopatolog|estadiament|fenotip|classificac)/
    ]
  },
  {
    stage: 4,
    patterns: [
      /\b(quadro clinico|semiolog|diagnostic|propedeutic|exame|sorolog|imagem|triagem|endometri)/
    ]
  },
  {
    stage: 5,
    patterns: [
      /\b(tratament|terapi|antibiotic|farmac|cirurg|manejo|conduta|abordagem|reanimac|suporte)/
    ]
  },
  {
    stage: 6,
    patterns: [
      /\b(complicac|seguiment|prognostic|recorrenc|tromboflebite|mastite|sepse|choque|recidiv|emergenc)/
    ]
  }
];

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Classifica um subfoco na ordem lógica didática (1..6), garantindo que
 * Conceito/Epidemiologia/Risco venham antes de Diagnóstico, Tratamento e Complicações.
 */
export function classifySubfocusDidacticStage(subfocoLabel: string): number {
  const norm = normalizeText(subfocoLabel);
  for (const rule of DIDACTIC_RULES) {
    if (rule.patterns.some((rx) => rx.test(norm))) {
      return rule.stage;
    }
  }
  return 4;
}

export interface SubfocoMetricInput {
  nodeKey: string;
  label: string;
  orderIndex: number;
  questionCount: number;
  pctWithinParent: number;
  heatScore: number;
  priorityTier: string;
  subSubfocos: Array<{
    nodeKey: string;
    label: string;
    questionCount: number;
    pctWithinParent: number;
    heatScore: number;
  }>;
}

export function buildOrderedSubfocusChapters(params: {
  subfocos: SubfocoMetricInput[];
  questions: DossierQuestionSample[];
  maxSamplesPerSubfoco?: number;
}): DossierSubfocoChapter[] {
  const maxSamples = params.maxSamplesPerSubfoco ?? 18;

  const sortedSubfocos = [...params.subfocos].sort((a, b) => {
    const stageA = classifySubfocusDidacticStage(a.label);
    const stageB = classifySubfocusDidacticStage(b.label);
    if (stageA !== stageB) return stageA - stageB;
    return a.orderIndex - b.orderIndex;
  });

  return sortedSubfocos.map((sf, idx) => {
    const sfNorm = normalizeText(sf.label);
    const matchingQuestions = params.questions.filter(
      (q) => normalizeText(q.subfoco) === sfNorm
    );

    const bancaCounts = new Map<string, number>();
    for (const q of matchingQuestions) {
      const inst = q.institution.trim();
      if (!inst) continue;
      bancaCounts.set(inst, (bancaCounts.get(inst) ?? 0) + 1);
    }

    const topBancas = Array.from(bancaCounts.entries())
      .map(([institution, count]) => ({ institution, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const subSubfocos: DossierSubSubfocoHeat[] = [...sf.subSubfocos]
      .sort((a, b) => b.questionCount - a.questionCount)
      .map((ssf) => {
        const ssfNorm = normalizeText(ssf.label);
        const ssfQuestions = matchingQuestions.filter(
          (q) => normalizeText(q.subSubfoco) === ssfNorm
        );
        const ssfBancas = Array.from(
          new Set(ssfQuestions.map((q) => q.institution).filter(Boolean))
        ).slice(0, 8);

        return {
          nodeKey: ssf.nodeKey,
          label: ssf.label,
          questionCount: ssf.questionCount,
          percentageWithinSubfoco: ssf.pctWithinParent,
          heatScore: ssf.heatScore,
          bancas: ssfBancas,
          sampleQuestionIds: ssfQuestions.slice(0, 8).map((q) => q.id)
        };
      });

    // Prioriza questões recentes e com comentário rico para o dossiê
    const rankedSamples = [...matchingQuestions]
      .sort((a, b) => {
        const commScore = (b.commentary ? 1 : 0) - (a.commentary ? 1 : 0);
        if (commScore !== 0) return commScore;
        return (b.year ?? 0) - (a.year ?? 0);
      })
      .slice(0, maxSamples);

    return {
      chapterOrder: idx + 1,
      didacticStage: classifySubfocusDidacticStage(sf.label),
      nodeKey: sf.nodeKey,
      label: sf.label,
      questionCount: sf.questionCount,
      percentageWithinFocus: sf.pctWithinParent,
      heatScore: sf.heatScore,
      priorityTier: sf.priorityTier,
      topBancas,
      subSubfocos,
      sampleQuestions: rankedSamples,
      allQuestionIds: matchingQuestions.map((q) => q.id)
    };
  });
}
