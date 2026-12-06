/**
 * Catálogo Canônico Versionado de Escores Clínicos (SSOT)
 * TypeScript puro (sem imports `@/`) para rodar tanto no Next.js quanto em
 * `node --experimental-strip-types` (testes e Quality Gate).
 */

export type ClinicalScoreTier = 'low' | 'moderate' | 'high' | 'critical';

export interface ClinicalScoreOption {
  id: string;
  label: string;
  points: number;
  hint?: string;
}

export interface ClinicalScoreCriterion {
  id: string;
  label: string;
  kind: 'select' | 'toggle';
  hint?: string;
  isMajor?: boolean;
  points?: number; // usado quando kind === 'toggle' (padrão: 1)
  options?: ClinicalScoreOption[]; // obrigatório quando kind === 'select'
}

export interface ClinicalScoreThreshold {
  min?: number;
  max?: number | null; // null = +Infinito
  minMajor?: number;
  minMinor?: number;
  when?: { criterionId: string; optionId: string };
  tier: ClinicalScoreTier;
  label: string;
  conduct: string;
  steps?: string[];
  examTrap?: string;
}

export interface CanonicalClinicalScoreSpec {
  scoreRef: string;
  aliases: string[];
  title: string;
  subtitle: string;
  guidelineRef: string;
  guidelineYear: number;
  requireAllSelected: boolean;
  criteria: ClinicalScoreCriterion[];
  thresholds: ClinicalScoreThreshold[];
}

export type ScoreSelectionMap = Record<string, string | boolean | undefined>;

export interface ClinicalScoreEvaluation {
  complete: boolean;
  missingCount: number;
  totalScore: number;
  majorCount: number;
  minorCount: number;
  threshold: ClinicalScoreThreshold | null;
}

export function evaluateClinicalScore(
  spec: Pick<CanonicalClinicalScoreSpec, 'requireAllSelected' | 'criteria' | 'thresholds'>,
  selections: ScoreSelectionMap
): ClinicalScoreEvaluation {
  let totalScore = 0;
  let majorCount = 0;
  let minorCount = 0;
  let missingCount = 0;

  for (const criterion of spec.criteria) {
    const value = selections[criterion.id];
    if (criterion.kind === 'toggle') {
      if (value === true) {
        totalScore += criterion.points ?? 1;
        if (criterion.isMajor) majorCount += 1;
        else minorCount += 1;
      }
      continue;
    }

    const opts = criterion.options ?? [];
    const selected = typeof value === 'string' ? opts.find((o) => o.id === value) : undefined;
    if (!selected) {
      missingCount += 1;
    } else {
      totalScore += selected.points;
    }
  }

  const complete = !spec.requireAllSelected || missingCount === 0;
  if (!complete) {
    return { complete: false, missingCount, totalScore, majorCount, minorCount, threshold: null };
  }

  const matched =
    spec.thresholds.find((t) => {
      if (t.when && selections[t.when.criterionId] !== t.when.optionId) {
        return false;
      }
      if (t.minMajor !== undefined || t.minMinor !== undefined) {
        const majorOk = t.minMajor === undefined || majorCount >= t.minMajor;
        const minorOk = t.minMinor === undefined || minorCount >= t.minMinor;
        return majorOk && minorOk;
      }
      const minOk = t.min === undefined || totalScore >= t.min;
      const maxOk = t.max === undefined || t.max === null || totalScore <= t.max;
      return minOk && maxOk;
    }) ?? null;

  return { complete: true, missingCount: 0, totalScore, majorCount, minorCount, threshold: matched };
}

export const CANONICAL_CLINICAL_SCORES: Record<string, CanonicalClinicalScoreSpec> = {
  'lasmar-stepw@1': {
    scoreRef: 'lasmar-stepw@1',
    aliases: ['lasmar', 'stepw', 'escore de lasmar', 'classificacao stepw'],
    title: 'Classificação STEPW de Lasmar',
    subtitle: 'Complexidade cirúrgica da miomectomia histeroscópica',
    guidelineRef: 'FEBRASGO / Lasmar et al.',
    guidelineYear: 2024,
    requireAllSelected: true,
    criteria: [
      {
        id: 'size',
        label: 'S — Tamanho (Size)',
        kind: 'select',
        options: [
          { id: 'le2', label: '≤ 2 cm', points: 0 },
          { id: '2to4', label: '> 2 a ≤ 4 cm', points: 1 },
          { id: 'gt4', label: '> 4 cm', points: 2 }
        ]
      },
      {
        id: 'topography',
        label: 'T — Topografia',
        kind: 'select',
        options: [
          { id: 'lower', label: 'Terço inferior', points: 0 },
          { id: 'middle', label: 'Terço médio', points: 1 },
          { id: 'upper', label: 'Terço superior (fundo)', points: 2 }
        ]
      },
      {
        id: 'extension',
        label: 'E — Extensão da base',
        kind: 'select',
        options: [
          { id: 'le1_3', label: '≤ 1/3 da parede', points: 0 },
          { id: '1_3to1_2', label: '> 1/3 a 1/2', points: 1 },
          { id: 'gt1_2', label: '> 1/2 da parede', points: 2 }
        ]
      },
      {
        id: 'penetration',
        label: 'P — Penetração miometrial',
        kind: 'select',
        options: [
          { id: 'figo0', label: 'FIGO 0 (0%)', points: 0 },
          { id: 'figo1', label: 'FIGO 1 (< 50%)', points: 1 },
          { id: 'figo2', label: 'FIGO 2 (≥ 50%)', points: 2 }
        ]
      },
      {
        id: 'wall',
        label: 'W — Parede lateral (+1 extra)',
        kind: 'toggle',
        points: 1,
        hint: 'Soma +1 ponto apenas se fixação em parede lateral.'
      }
    ],
    thresholds: [
      {
        min: 0,
        max: 4,
        tier: 'low',
        label: 'Grupo I (0–4 pts) — Baixa complexidade',
        conduct: 'Miomectomia histeroscópica em tempo único.',
        steps: ['Dispensa preparo pré-operatório com análogo de GnRH.']
      },
      {
        min: 5,
        max: 6,
        tier: 'moderate',
        label: 'Grupo II (5–6 pts) — Alta complexidade',
        conduct: 'Considerar análogo de GnRH pré-operatório e/ou cirurgia em 2 tempos.',
        examTrap: 'Pontuação 5–6 exige preparo ou estadiamento em 2 tempos pelo risco de intoxicação hídrica.'
      },
      {
        min: 7,
        max: 9,
        tier: 'critical',
        label: 'Grupo III (7–9 pts) — Contraindicação histeroscópica',
        conduct: 'Indicar via não histeroscópica (laparoscopia, laparotomia ou embolização).'
      }
    ]
  },

  'meows-sepsis@1': {
    scoreRef: 'meows-sepsis@1',
    aliases: ['meows', 'sepse materna', 'alerta obstetrico'],
    title: 'MEOWS — Rastreamento de Sepse Materna',
    subtitle: 'Critérios de alerta precoce para deflagração do Pacote da 1ª Hora',
    guidelineRef: 'MS / FEBRASGO / SSC',
    guidelineYear: 2024,
    requireAllSelected: false,
    criteria: [
      { id: 'temp', label: 'Temperatura < 36,0°C ou ≥ 38,0°C', kind: 'toggle', points: 1 },
      { id: 'hr', label: 'Frequência cardíaca > 110 bpm', kind: 'toggle', points: 1 },
      { id: 'rr', label: 'Frequência respiratória ≥ 22 irpm', kind: 'toggle', points: 1 },
      { id: 'sbp', label: 'PAS < 90 mmHg ou PAM < 65 mmHg', kind: 'toggle', points: 1 },
      { id: 'neuro', label: 'Alteração do sensório (Glasgow < 15)', kind: 'toggle', points: 1 },
      { id: 'spo2', label: 'SpO₂ < 95% em ar ambiente', kind: 'toggle', points: 1 }
    ],
    thresholds: [
      {
        min: 0,
        max: 0,
        tier: 'low',
        label: 'Sem gatilho de alerta (0 critérios)',
        conduct: 'Manter monitorização obstétrica e puerperal de rotina.'
      },
      {
        min: 1,
        max: 1,
        tier: 'moderate',
        label: 'Alerta inicial (1 critério)',
        conduct: 'Reavaliação médica imediata à beira-leito, pesquisa de foco infeccioso e lactato.'
      },
      {
        min: 2,
        max: null,
        tier: 'critical',
        label: 'Suspeita de Sepse Materna (≥ 2 critérios)',
        conduct: 'Deflagrar imediatamente o Pacote da 1ª Hora.',
        steps: [
          'Coletar lactato arterial e 2 pares de hemoculturas antes do antibiótico (sem atrasar).',
          'Iniciar antibioticoterapia EV de amplo espectro em até 1 hora.',
          'Expansão com cristaloide 30 mL/kg se hipotensão ou lactato ≥ 4 mmol/L.'
        ]
      }
    ]
  },

  'curb-65@1': {
    scoreRef: 'curb-65@1',
    aliases: ['curb-65', 'curb65', 'pneumonia gravidade'],
    title: 'Escore CURB-65 (Pneumonia Adquirida na Comunidade)',
    subtitle: 'Estratificação de mortalidade e local de tratamento na PAC',
    guidelineRef: 'SBPT / BTS',
    guidelineYear: 2024,
    requireAllSelected: false,
    criteria: [
      { id: 'confusion', label: 'C — Confusão mental aguda', kind: 'toggle', points: 1 },
      { id: 'urea', label: 'U — Ureia > 50 mg/dL (BUN > 19)', kind: 'toggle', points: 1 },
      { id: 'rr', label: 'R — FR ≥ 30 irpm', kind: 'toggle', points: 1 },
      { id: 'bp', label: 'B — PAS < 90 ou PAD ≤ 60 mmHg', kind: 'toggle', points: 1 },
      { id: 'age', label: '65 — Idade ≥ 65 anos', kind: 'toggle', points: 1 }
    ],
    thresholds: [
      { min: 0, max: 1, tier: 'low', label: '0–1 pt — Baixo risco', conduct: 'Tratamento ambulatorial.' },
      { min: 2, max: 2, tier: 'moderate', label: '2 pts — Risco intermediário', conduct: 'Internação em enfermaria (ou observação curta supervisionada).' },
      { min: 3, max: 5, tier: 'critical', label: '3–5 pts — Alto risco', conduct: 'Internação hospitalar; considerar UTI se ≥ 4 pts ou choque/insuficiência respiratória.' }
    ]
  },

  'wells-tvp@1': {
    scoreRef: 'wells-tvp@1',
    aliases: ['wells tvp', 'escore de wells tvp', 'wells trombose'],
    title: 'Escore de Wells para TVP',
    subtitle: 'Probabilidade clínica pré-teste de trombose venosa profunda',
    guidelineRef: 'SBACV / ESC / ACCP',
    guidelineYear: 2024,
    requireAllSelected: false,
    criteria: [
      { id: 'cancer', label: 'Neoplasia ativa (tratamento ≤ 6 meses ou paliativo)', kind: 'toggle', points: 1 },
      { id: 'paralysis', label: 'Paresia, paralisia ou imobilização recente de MMII', kind: 'toggle', points: 1 },
      { id: 'bedridden', label: 'Acamado > 3 dias ou cirurgia de grande porte ≤ 12 sem', kind: 'toggle', points: 1 },
      { id: 'tenderness', label: 'Dor à palpação no trajeto venoso profundo', kind: 'toggle', points: 1 },
      { id: 'whole_leg', label: 'Edema de todo o membro inferior', kind: 'toggle', points: 1 },
      { id: 'calf_diff', label: 'Assimetria de panturrilha > 3 cm', kind: 'toggle', points: 1 },
      { id: 'pitting', label: 'Edema depressível (cacifo) maior no membro sintomático', kind: 'toggle', points: 1 },
      { id: 'collateral', label: 'Veias colaterais superficiais não varicosas', kind: 'toggle', points: 1 },
      { id: 'prior_dvt', label: 'TVP prévia documentada', kind: 'toggle', points: 1 },
      { id: 'alt_dx', label: 'Diagnóstico alternativo tão ou mais provável (−2 pts)', kind: 'toggle', points: -2 }
    ],
    thresholds: [
      { min: -2, max: 1, tier: 'low', label: '≤ 1 pt — TVP Improvável', conduct: 'Solicitar D-dímero; se negativo, exclui TVP.' },
      { min: 2, max: 9, tier: 'high', label: '≥ 2 pts — TVP Provável', conduct: 'Solicitar USG Doppler venoso de MMII diretamente (não aguardar D-dímero).' }
    ]
  },

  'cha2ds2-vasc@1': {
    scoreRef: 'cha2ds2-vasc@1',
    aliases: ['cha2ds2-vasc', 'cha2ds2vasc', 'anticoagulacao fa'],
    title: 'Escore CHA₂DS₂-VASc (Fibrilação Atrial)',
    subtitle: 'Risco tromboembólico e indicação de anticoagulação oral na FA não valvar',
    guidelineRef: 'SBC / AHA-ACC / ESC',
    guidelineYear: 2024,
    requireAllSelected: true,
    criteria: [
      {
        id: 'sex',
        label: 'Sexo biológico',
        kind: 'select',
        options: [
          { id: 'M', label: 'Masculino (0)', points: 0 },
          { id: 'F', label: 'Feminino (+1)', points: 1 }
        ]
      },
      {
        id: 'age',
        label: 'Faixa etária',
        kind: 'select',
        options: [
          { id: 'lt65', label: '< 65 anos (0)', points: 0 },
          { id: '65to74', label: '65–74 anos (+1)', points: 1 },
          { id: 'ge75', label: '≥ 75 anos (+2)', points: 2 }
        ]
      },
      { id: 'chf', label: 'C — Insuficiência cardíaca (+1)', kind: 'toggle', points: 1 },
      { id: 'htn', label: 'H — Hipertensão arterial (+1)', kind: 'toggle', points: 1 },
      { id: 'stroke', label: 'S₂ — AVC / AIT / tromboembolismo prévio (+2)', kind: 'toggle', points: 2 },
      { id: 'vasc', label: 'V — Doença vascular (IAM, DAP, placa aórtica) (+1)', kind: 'toggle', points: 1 },
      { id: 'dm', label: 'D — Diabetes mellitus (+1)', kind: 'toggle', points: 1 }
    ],
    thresholds: [
      { when: { criterionId: 'sex', optionId: 'M' }, min: 0, max: 0, tier: 'low', label: '0 pts (Homem) — Baixo risco', conduct: 'Sem indicação de anticoagulação oral.' },
      { when: { criterionId: 'sex', optionId: 'M' }, min: 1, max: 1, tier: 'moderate', label: '1 pt (Homem) — Risco intermediário', conduct: 'Considerar anticoagulação oral (DOAC preferencial).' },
      { when: { criterionId: 'sex', optionId: 'M' }, min: 2, max: 9, tier: 'high', label: '≥ 2 pts (Homem) — Alto risco', conduct: 'Anticoagulação oral recomendada (Classe I, DOAC preferencial).' },
      { when: { criterionId: 'sex', optionId: 'F' }, min: 1, max: 1, tier: 'low', label: '1 pt (Mulher — apenas sexo) — Baixo risco', conduct: 'Sem indicação de anticoagulação oral.', examTrap: 'Sexo feminino isolado soma 1 ponto, mas NÃO indica anticoagulação.' },
      { when: { criterionId: 'sex', optionId: 'F' }, min: 2, max: 2, tier: 'moderate', label: '2 pts (Mulher) — Risco intermediário', conduct: 'Considerar anticoagulação oral (DOAC preferencial).' },
      { when: { criterionId: 'sex', optionId: 'F' }, min: 3, max: 9, tier: 'high', label: '≥ 3 pts (Mulher) — Alto risco', conduct: 'Anticoagulação oral recomendada (Classe I, DOAC preferencial).' }
    ]
  },

  'child-pugh@1': {
    scoreRef: 'child-pugh@1',
    aliases: ['child-pugh', 'child pugh', 'cirrose gravidade'],
    title: 'Classificação de Child-Pugh (Cirrose Hepática)',
    subtitle: 'Gravidade da hepatopatia crônica (faixa válida: 5 a 15 pontos)',
    guidelineRef: 'SBH / EASL / AASLD',
    guidelineYear: 2024,
    requireAllSelected: true,
    criteria: [
      {
        id: 'bilirubin',
        label: 'Bilirrubina total (mg/dL)',
        kind: 'select',
        options: [
          { id: 'lt2', label: '< 2 (1 pt)', points: 1 },
          { id: '2to3', label: '2–3 (2 pts)', points: 2 },
          { id: 'gt3', label: '> 3 (3 pts)', points: 3 }
        ]
      },
      {
        id: 'albumin',
        label: 'Albumina sérica (g/dL)',
        kind: 'select',
        options: [
          { id: 'gt35', label: '> 3,5 (1 pt)', points: 1 },
          { id: '28to35', label: '2,8–3,5 (2 pts)', points: 2 },
          { id: 'lt28', label: '< 2,8 (3 pts)', points: 3 }
        ]
      },
      {
        id: 'inr',
        label: 'INR',
        kind: 'select',
        options: [
          { id: 'lt17', label: '< 1,7 (1 pt)', points: 1 },
          { id: '17to22', label: '1,7–2,2 (2 pts)', points: 2 },
          { id: 'gt22', label: '> 2,2 (3 pts)', points: 3 }
        ]
      },
      {
        id: 'ascites',
        label: 'Ascite',
        kind: 'select',
        options: [
          { id: 'none', label: 'Ausente (1 pt)', points: 1 },
          { id: 'mild', label: 'Leve/controlada (2 pts)', points: 2 },
          { id: 'mod', label: 'Moderada/refratária (3 pts)', points: 3 }
        ]
      },
      {
        id: 'enceph',
        label: 'Encefalopatia hepática',
        kind: 'select',
        options: [
          { id: 'none', label: 'Ausente (1 pt)', points: 1 },
          { id: 'g12', label: 'Grau I–II (2 pts)', points: 2 },
          { id: 'g34', label: 'Grau III–IV (3 pts)', points: 3 }
        ]
      }
    ],
    thresholds: [
      { min: 5, max: 6, tier: 'low', label: 'Child A (5–6 pts) — Cirrose compensada', conduct: 'Sobrevida em 1 ano ~100%; rastreio semestral de CHC e varizes.' },
      { min: 7, max: 9, tier: 'moderate', label: 'Child B (7–9 pts) — Comprometimento funcional', conduct: 'Avaliação para transplante hepático; risco cirúrgico moderado.' },
      { min: 10, max: 15, tier: 'critical', label: 'Child C (10–15 pts) — Cirrose descompensada', conduct: 'Alta mortalidade; indicação formal de transplante hepático.' }
    ]
  },

  'qsofa@1': {
    scoreRef: 'qsofa@1',
    aliases: ['qsofa', 'quick sofa'],
    title: 'qSOFA (Quick SOFA)',
    subtitle: 'Triagem rápida de gravidade à beira-leito na suspeita de infecção',
    guidelineRef: 'Sepsis-3 / SSC',
    guidelineYear: 2024,
    requireAllSelected: false,
    criteria: [
      { id: 'rr', label: 'Frequência respiratória ≥ 22 irpm', kind: 'toggle', points: 1 },
      { id: 'sbp', label: 'PAS ≤ 100 mmHg', kind: 'toggle', points: 1 },
      { id: 'gcs', label: 'Alteração do estado mental (Glasgow < 15)', kind: 'toggle', points: 1 }
    ],
    thresholds: [
      { min: 0, max: 1, tier: 'low', label: '0–1 pt — Baixo risco imediato', conduct: 'Não exclui sepse; reavaliar clinicamente e calcular SOFA se suspeita persistir.' },
      { min: 2, max: 3, tier: 'critical', label: '≥ 2 pts — Alto risco de mau desfecho', conduct: 'Investigar disfunção orgânica (SOFA completo) e iniciar pacote de sepse imediatamente.' }
    ]
  },

  'duke-endocarditis@1': {
    scoreRef: 'duke-endocarditis@1',
    aliases: ['duke', 'criterios de duke', 'endocardite infecciosa'],
    title: 'Critérios Modificados de Duke (Endocardite Infecciosa)',
    subtitle: 'Combinação de critérios maiores e menores para diagnóstico clínico',
    guidelineRef: 'ESC / AHA / Duke-ISCVID',
    guidelineYear: 2023,
    requireAllSelected: false,
    criteria: [
      { id: 'blood_culture', label: 'Hemoculturas positivas típicas (2 amostras)', kind: 'toggle', isMajor: true, points: 1 },
      { id: 'echo', label: 'Evidência de envolvimento endocárdico (eco/imagem)', kind: 'toggle', isMajor: true, points: 1 },
      { id: 'predisposition', label: 'Condição cardíaca predisponente ou uso de drogas EV', kind: 'toggle', isMajor: false, points: 1 },
      { id: 'fever', label: 'Febre ≥ 38,0°C', kind: 'toggle', isMajor: false, points: 1 },
      { id: 'vascular', label: 'Fenômenos vasculares (Janeway, êmbolos, aneurisma micótico)', kind: 'toggle', isMajor: false, points: 1 },
      { id: 'immune', label: 'Fenômenos imunológicos (Osler, Roth, GN, FR+)', kind: 'toggle', isMajor: false, points: 1 },
      { id: 'micro', label: 'Evidência microbiológica que não preenche critério maior', kind: 'toggle', isMajor: false, points: 1 }
    ],
    thresholds: [
      { minMajor: 2, tier: 'critical', label: 'Endocardite Definitiva (2 Maiores)', conduct: 'Iniciar/manter antibioticoterapia EV prolongada guiada por cultura e avaliar indicação cirúrgica.' },
      { minMajor: 1, minMinor: 3, tier: 'critical', label: 'Endocardite Definitiva (1 Maior + ≥ 3 Menores)', conduct: 'Iniciar/manter antibioticoterapia EV prolongada guiada por cultura e avaliar indicação cirúrgica.' },
      { minMinor: 5, tier: 'critical', label: 'Endocardite Definitiva (5 Menores)', conduct: 'Iniciar/manter antibioticoterapia EV prolongada guiada por cultura e avaliar indicação cirúrgica.' },
      { minMajor: 1, minMinor: 1, tier: 'moderate', label: 'Endocardite Possível (1 Maior + 1–2 Menores)', conduct: 'Aprofundar investigação (ecocardiograma transesofágico / PET-CT) antes de descartar.' },
      { minMinor: 3, tier: 'moderate', label: 'Endocardite Possível (3–4 Menores)', conduct: 'Aprofundar investigação (ecocardiograma transesofágico / PET-CT) antes de descartar.' },
      { min: 0, max: null, tier: 'low', label: 'Endocardite Rejeitada / Improvável', conduct: 'Investigar diagnósticos diferenciais se não houver alta suspeita clínica.' }
    ]
  }
};

export function findCanonicalScoreByRef(scoreRef: string): CanonicalClinicalScoreSpec | null {
  return CANONICAL_CLINICAL_SCORES[scoreRef.trim().toLowerCase()] ?? null;
}

export function detectCanonicalScoreCollision(titleOrId: string): string | null {
  const norm = titleOrId
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!norm) return null;
  for (const spec of Object.values(CANONICAL_CLINICAL_SCORES)) {
    if (spec.aliases.some((alias) => norm.includes(alias))) {
      return spec.scoreRef;
    }
  }
  return null;
}
