import { SpecialtyHierarchy } from '@/types';
import { CsvFlashcardPreview } from '@/types/flashcards';
import { normalizeText } from './specialtyMatcher';

/**
 * Calcula a cota de flashcards por subfoco a partir do total de questões no censo.
 */
export function getCardQuota(totalQuestions: number): number {
  if (totalQuestions >= 50) return 60;
  if (totalQuestions >= 20) return 30;
  if (totalQuestions >= 5) return 15;
  return 0;
}

/**
 * Calibra a dificuldade inicial (D0) do FSRS a partir do índice de acerto no censo.
 */
export function calibrateD0(acertoPct: number): number {
  if (acertoPct >= 0.8) return 3.0;
  if (acertoPct >= 0.5) return 5.0;
  return 7.5;
}

/**
 * Determina se um cartão tem profundidade de 'study' (detalhado/conceitual)
 * ou 'review' (direto/rápido/high-yield).
 */
export function getFlashcardDepth(card: {
  front: string;
  back: string;
  comment?: string | null;
  studyDepth?: 'study' | 'review' | 'both' | null;
}): 'study' | 'review' {
  if (card.studyDepth === 'study') return 'study';
  if (card.studyDepth === 'review') return 'review';

  const commentLength = card.comment?.length || 0;
  const frontLength = (card.front || '').length;

  // Palavras indicativas de estudo aprofundado, etiopatogenia ou diagnóstico diferencial
  const hasInDepthKeywords = /mecanismo|fisiopatolog|diagnóstico diferencial|diagnostico diferencial|classificação|classificacao|estadiamento|etiopatogenia|algoritmo|critérios de|criterios de/i.test(
    `${card.front || ''} ${card.comment || ''}`
  );

  // Cards longos ou com justificativas ricas caem em 'study'
  if (commentLength > 140 || frontLength > 170 || hasInDepthKeywords) {
    return 'study';
  }

  return 'review';
}

/**
 * Interface de linha bruta parsed do CSV
 */
export interface RawParsedCsvRow {
  front: string;
  back: string;
  comment?: string;
  imageFrontUrl?: string | null;
  imageUrl?: string | null;
  specialty?: string;
  theme?: string;
  focus?: string;
  subfocus?: string;
  sub_subfocus?: string;
  subSubfocus?: string;
  deckId?: string;
  sourceDeckName?: string;
  priority?: 'essential' | 'standard';
  studyDepth?: 'study' | 'review';
  tags?: string[];
  rawLineIndex: number;
}

function extractFirstSafeHttpImageFromHtml(html: string): string | undefined {
  if (!html) return undefined;
  const match = html.match(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))[^>]*>/i);
  const src = (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim();
  if (/^https?:\/\/.+/i.test(src)) return src;
  return undefined;
}

function normalizeImageUrlCell(raw?: string): string | undefined {
  const val = (raw || '').trim();
  if (!val) return undefined;
  const fromHtml = extractFirstSafeHttpImageFromHtml(val);
  if (fromHtml) return fromHtml;
  if (/^https?:\/\/.+/i.test(val)) return val;
  return undefined;
}

/**
 * Limpa tags HTML típicas de exports do Anki
 */
/**
 * Limpa tags HTML típicas de exports do Anki
 */
export function cleanAnkiHtml(text: string): string {
  if (!text) return '';
  return text
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<div>/gi, '\n')
    .replace(/<\/div>/gi, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/<b>(.*?)<\/b>/gi, '**$1**')
    .replace(/<strong>(.*?)<\/strong>/gi, '**$1**')
    .replace(/<i>(.*?)<\/i>/gi, '*$1*')
    .replace(/<em>(.*?)<\/em>/gi, '*$1*')
    .replace(/<u>(.*?)<\/u>/gi, '_$1_')
    .replace(/<[^>]+>/g, '') // remove tags restantes
    .replace(/\[sound:[^\]]+\]/gi, '')
    .trim();
}

/**
 * Extrai respostas de oclusões cloze para servir de verso automático
 */
export function extractClozeBack(front: string): string {
  const matches: string[] = [];
  const regex = /\{\{c\d+::(.*?)(?:::.*?)?\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(front)) !== null) {
    if (match[1]) matches.push(cleanAnkiHtml(match[1]));
  }
  return matches.join(', ') || 'Oclusão Cloze';
}

/**
 * Analisador (Parser) de CSV/TSV RFC 4180 robusto com suporte a aspas e quebras de linha
 */
export function parseFlashcardsCsv(csvContent: string): RawParsedCsvRow[] {
  if (!csvContent || !csvContent.trim()) return [];

  // 1. Processa diretivas de cabeçalho do Anki (#separator, #html, #tags column, #deck)
  const lines = csvContent.split(/\r?\n/);
  let delimiter = ',';
  let delimiterDetected = false;
  let forcedTagCol = -1;
  let defaultDeck = '';
  const filteredLines: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('#')) {
      const lower = trimmed.toLowerCase();
      if (lower.startsWith('#separator:')) {
        const sep = lower.replace('#separator:', '').trim();
        if (sep === 'tab') delimiter = '\t';
        else if (sep === 'comma') delimiter = ',';
        else if (sep === 'semicolon') delimiter = ';';
        else if (sep === 'space') delimiter = ' ';
        delimiterDetected = true;
      } else if (lower.startsWith('#tags column:')) {
        const colNum = parseInt(lower.replace('#tags column:', '').trim(), 10);
        if (!isNaN(colNum) && colNum > 0) forcedTagCol = colNum - 1;
      } else if (lower.startsWith('#deck:')) {
        defaultDeck = trimmed.substring(6).trim();
      }
      continue;
    }
    filteredLines.push(line);
  }

  const cleanedContent = filteredLines.join('\n');
  if (!cleanedContent.trim()) return [];

  // Se o delimitador não foi fixado por diretiva, detecta estatisticamente da 1ª linha
  if (!delimiterDetected) {
    const firstLine = filteredLines.find((l) => l.trim().length > 0) || '';
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    const tabCount = (firstLine.match(/\t/g) || []).length;

    if (tabCount > commaCount && tabCount > semicolonCount) {
      delimiter = '\t';
    } else if (semicolonCount > commaCount) {
      delimiter = ';';
    }
  }

  // Decomposição hierárquica do nome do baralho do Anki (ex: "Ginecologia::Oncologia")
  let deckSpec: string | undefined;
  let deckTema: string | undefined;
  let deckFoco: string | undefined;
  if (defaultDeck) {
    const deckParts = defaultDeck.split('::').map((p) => p.trim());
    if (deckParts.length >= 1) deckSpec = deckParts[0];
    if (deckParts.length >= 2) deckTema = deckParts[1];
    if (deckParts.length >= 3) deckFoco = deckParts[2];
  }

  // 2. Parser de fluxo com suporte a aspas e quebras de linha dentro de campos
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < cleanedContent.length; i++) {
    const char = cleanedContent[i];
    const nextChar = cleanedContent[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++; // pula aspa dupla escapada
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === delimiter && !insideQuotes) {
      currentRow.push(currentField);
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++; // pula \r\n
      }
      currentRow.push(currentField);
      currentField = '';
      if (currentRow.some((field) => field.trim().length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    if (currentRow.some((field) => field.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length === 0) return [];

  // 3. Avalia se a primeira linha é um cabeçalho
  const rawHeaders = rows[0].map((h) => normalizeText(h).replace(/[^a-z0-9]/g, ''));
  const isHeaderCandidate = rawHeaders.some((h) =>
    ['frente', 'front', 'pergunta', 'questao', 'card', 'termo', 'perguntaoucloze'].includes(h)
  );

  const headerIndices = {
    front: 0,
    back: 1,
    comment: -1,
    imageFront: -1,
    imageBack: -1,
    specialty: -1,
    theme: -1,
    focus: -1,
    subfocus: -1,
    deck: -1,
    priority: -1,
    studyDepth: -1,
    tags: -1
  };

  let startIndex = 0;

  if (isHeaderCandidate) {
    startIndex = 1;
    rawHeaders.forEach((col, idx) => {
      if (['frente', 'front', 'pergunta', 'questao', 'card', 'termo', 'enunciado'].includes(col)) {
        headerIndices.front = idx;
      } else if (['verso', 'back', 'resposta', 'gabarito', 'definicao'].includes(col)) {
        headerIndices.back = idx;
      } else if (['comentario', 'comment', 'explicacao', 'justificativa', 'armadilha', 'obs'].includes(col)) {
        headerIndices.comment = idx;
      } else if (['imagemfrente', 'imagefront', 'imagefronturl', 'frontimage', 'fotofrente'].includes(col)) {
        headerIndices.imageFront = idx;
      } else if (['imagemverso', 'imageback', 'imageurl', 'imagem', 'image', 'backimage', 'fotoverso'].includes(col)) {
        headerIndices.imageBack = idx;
      } else if (['especialidade', 'specialty', 'area', 'materia'].includes(col)) {
        headerIndices.specialty = idx;
      } else if (['tema', 'theme', 'topico', 'assunto'].includes(col)) {
        headerIndices.theme = idx;
      } else if (['foco', 'focus', 'subtema', 'capitulo'].includes(col)) {
        headerIndices.focus = idx;
      } else if (['subfoco', 'subfocus'].includes(col)) {
        headerIndices.subfocus = idx;
      } else if (['deck', 'baralho', 'deckid'].includes(col)) {
        headerIndices.deck = idx;
      } else if (['prioridade', 'priority', 'essencial'].includes(col)) {
        headerIndices.priority = idx;
      } else if (['modo', 'profundidade', 'studydepth', 'depth'].includes(col)) {
        headerIndices.studyDepth = idx;
      } else if (['tags', 'etiquetas', 'marcadores'].includes(col)) {
        headerIndices.tags = idx;
      }
    });
  } else {
    // Se não tiver cabeçalho explícito, assume:
    // col 0 = frente, col 1 = verso, col 2 = comentário (se houver), col 3 = tags
    startIndex = 0;
    headerIndices.front = 0;
    headerIndices.back = 1;
    if (rows[0].length >= 3) headerIndices.comment = 2;
    if (rows[0].length >= 4) headerIndices.tags = 3;
  }

  if (forcedTagCol >= 0) {
    headerIndices.tags = forcedTagCol;
  }

  const results: RawParsedCsvRow[] = [];

  for (let r = startIndex; r < rows.length; r++) {
    const row = rows[r];
    const frontRaw = row[headerIndices.front] || '';
    const backRaw = row[headerIndices.back] || '';
    const commentRaw = headerIndices.comment >= 0 ? row[headerIndices.comment] || '' : '';

    const front = cleanAnkiHtml(frontRaw);
    const back = cleanAnkiHtml(backRaw);
    const imageFrontUrl =
      (headerIndices.imageFront >= 0 ? normalizeImageUrlCell(row[headerIndices.imageFront]) : undefined) ||
      extractFirstSafeHttpImageFromHtml(frontRaw);
    const imageUrl =
      (headerIndices.imageBack >= 0 ? normalizeImageUrlCell(row[headerIndices.imageBack]) : undefined) ||
      extractFirstSafeHttpImageFromHtml(backRaw) ||
      extractFirstSafeHttpImageFromHtml(commentRaw);

    // Se estiver vazio tanto o texto quanto a imagem da frente e do verso, ignora linha
    if (!front && !back && !imageFrontUrl && !imageUrl) continue;

    const comment = headerIndices.comment >= 0 ? cleanAnkiHtml(commentRaw) : undefined;
    const specialty = headerIndices.specialty >= 0 ? row[headerIndices.specialty]?.trim() : undefined;
    const theme = headerIndices.theme >= 0 ? row[headerIndices.theme]?.trim() : undefined;
    const focus = headerIndices.focus >= 0 ? row[headerIndices.focus]?.trim() : undefined;
    const subfocus = headerIndices.subfocus >= 0 ? row[headerIndices.subfocus]?.trim() : undefined;
    const deckId = headerIndices.deck >= 0 ? row[headerIndices.deck]?.trim() : undefined;

    let priority: 'essential' | 'standard' | undefined = undefined;
    if (headerIndices.priority >= 0) {
      const pRaw = normalizeText(row[headerIndices.priority] || '');
      if (pRaw.includes('essencial') || pRaw.includes('alta') || pRaw === '1' || pRaw === 'true') {
        priority = 'essential';
      } else if (pRaw) {
        priority = 'standard';
      }
    }

    let studyDepth: 'study' | 'review' | undefined = undefined;
    if (headerIndices.studyDepth >= 0) {
      const dRaw = normalizeText(row[headerIndices.studyDepth] || '');
      if (dRaw.includes('revis') || dRaw === 'rapido') {
        studyDepth = 'review';
      } else if (dRaw.includes('estud') || dRaw === 'detalhado') {
        studyDepth = 'study';
      }
    }

    let tags: string[] = [];
    if (headerIndices.tags >= 0 && row[headerIndices.tags]) {
      tags = row[headerIndices.tags]
        .split(/[,;\s]+/)
        .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
        .filter(Boolean);
    }

    let resolvedBack = back;
    if (front.includes('{{c') && !resolvedBack) {
      resolvedBack = extractClozeBack(front);
    }

    results.push({
      front,
      back: resolvedBack || (front.includes('{{c') ? 'Oclusão Cloze' : ''),
      comment: comment || undefined,
      imageFrontUrl: imageFrontUrl || null,
      imageUrl: imageUrl || null,
      specialty: specialty || deckSpec || undefined,
      theme: theme || deckTema || undefined,
      focus: focus || deckFoco || undefined,
      subfocus: subfocus || undefined,
      deckId: deckId || (defaultDeck ? defaultDeck : undefined),
      sourceDeckName: deckId || defaultDeck || undefined,
      priority,
      studyDepth,
      tags: tags.length > 0 ? tags : undefined,
      rawLineIndex: r + 1
    });
  }

  return results;
}

/**
 * Classificador semântico inteligente para distribuir flashcards automaticamente na hierarquia clínica
 */
export function classifyCardDistribution(
  card: {
    front: string;
    back: string;
    comment?: string;
    tags?: string[];
  },
  hierarchy: SpecialtyHierarchy[],
  manualTarget?: {
    specialty?: string;
    theme?: string;
    focus?: string;
    subfocus?: string;
    subSubfocus?: string;
  }
): {
  specialty: string;
  theme: string;
  focus: string;
  subfocus?: string;
  subSubfocus?: string;
  confidence: number;
  isManual: boolean;
} {
  const manualSpec =
    manualTarget?.specialty && manualTarget.specialty !== 'auto'
      ? manualTarget.specialty
      : undefined;
  const manualTema =
    manualTarget?.theme && manualTarget.theme !== 'auto'
      ? manualTarget.theme
      : undefined;
  const manualFoco =
    manualTarget?.focus && manualTarget.focus !== 'auto'
      ? manualTarget.focus
      : undefined;
  const manualSubfoco =
    manualTarget?.subfocus && manualTarget.subfocus !== 'auto'
      ? manualTarget.subfocus
      : undefined;
  const manualSubSubfoco =
    manualTarget?.subSubfocus && manualTarget.subSubfocus !== 'auto'
      ? manualTarget.subSubfocus
      : undefined;

  // 1. Se todos os 3 níveis foram especificados manualmente
  if (manualSpec && manualTema && manualFoco) {
    return {
      specialty: manualSpec,
      theme: manualTema,
      focus: manualFoco,
      subfocus: manualSubfoco,
      subSubfocus: manualSubSubfoco,
      confidence: 100,
      isManual: true
    };
  }

  // 2. Classificação Automática com restrição opcional até o nível fixado pelo usuário
  const fullText = normalizeText(
    `${card.front} ${card.back} ${card.comment || ''} ${(card.tags || []).join(' ')}`
  );

  // Filtra hierarquia de busca se o usuário fixou Especialidade ou Tema
  let searchHierarchy = hierarchy;
  if (manualSpec) {
    const specTarget = normalizeText(manualSpec);
    const specNode = hierarchy.find((s) => {
      const normS = normalizeText(s.especialidade);
      if (specTarget.includes('cirurgia')) return normS.includes('cirurgia');
      return normS === specTarget || normS.includes(specTarget) || specTarget.includes(normS);
    });
    if (specNode) {
      searchHierarchy = [specNode];
    }
  }

  if (manualTema && searchHierarchy.length > 0) {
    const temaTarget = normalizeText(manualTema);
    const narrowed = searchHierarchy
      .map((s) => ({
        ...s,
        temas: s.temas.filter((t) => {
          const normT = normalizeText(t.tema);
          return normT === temaTarget || normT.includes(temaTarget) || temaTarget.includes(normT);
        })
      }))
      .filter((s) => s.temas.length > 0);

    if (narrowed.length > 0) {
      searchHierarchy = narrowed;
    }
  }

  let bestSpec = manualSpec || searchHierarchy[0]?.especialidade || 'Clínica Médica';
  let bestTema = manualTema || searchHierarchy[0]?.temas[0]?.tema || 'Geral';
  let bestFoco = manualFoco || searchHierarchy[0]?.temas[0]?.focos[0]?.foco || 'Clínica Geral';
  let bestSubfoco: string | undefined = undefined;
  let bestSubSubfoco: string | undefined = undefined;
  let highestScore = 0;

  // Dicionário de peso para termos de alta especificidade (âncoras clínicas)
  const SPECIALTY_ANCHORS: Record<string, string[]> = {
    Ginecologia: [
      'cancer de colo', 'colo uterino', 'cervical', 'hpv', 'citologia', 'papanicolau', 'asc-us',
      'liebg', 'lieag', 'hsil', 'lsil', 'colposcopia', 'conizacao', 'leep', 'caf', 'nic 1', 'nic 2', 'nic 3',
      'sua', 'sangramento uterino anormal', 'palin-coein', 'palm coein', 'mioma', 'leiomioma', 'endometriose',
      'sop', 'policistico', 'climaterio', 'menopausa', 'terapia hormonal', 'vulvovaginite', 'candidíase',
      'tricomoniase', 'vaginose bacteriana', 'dip', 'doenca inflamatoria pelvica', 'bartholinite', 'mastologia'
    ],
    Obstetrícia: [
      'pre-natal', 'preeclampsia', 'pre-eclampsia', 'eclampsia', 'sulfato de magnesio', 'parto',
      'partograma', 'trabalho de parto', 'distocia', 'puerperio', 'hemorragia pos-parto', 'dpp',
      'descolamento prematuro', 'placenta previa', 'rotura prematura', 'rpm', 'vitalidade fetal',
      'cardiotocografia', 'ctg', 'dopplerfluxometria', 'indice de liquido amniotico', 'ila', 'abortamento',
      'gestacao ectopica', 'mola hidatiforme', 'incompatibilidade rh', 'coombs indireto'
    ],
    Pediatria: [
      'recem-nascido', 'neonato', 'neonatal', 'apgar', 'reanimacao neonatal', 'ictericia neonatal',
      'fototerapia', 'zona de kramer', 'bronquiolite', 'virus sincicial', 'laringite', 'estridor',
      'asma infantil', 'pni', 'calendario vacinal', 'marcos do desenvolvimento', 'desidratacao infantil',
      'diarreia aguda', 'reidratacao oral', 'trofopatia', 'desnutricao', 'kwashiorkor', 'marasma',
      'exantematica', 'sarampo', 'varicela', 'escarlatina', 'eritema infeccioso', 'doenca de kawasaki'
    ],
    'Cirurgia Geral': [
      'atls', 'trauma', 'via aerea cirurgica', 'cricotireoidostomia', 'intubacao orotraqueal',
      'pneumotorax hipertensivo', 'drenagem toracica', 'hemotorax macico', 'tamponamento cardiaco',
      'choque hipovolemico', 'abdome agudo', 'apendicite', 'escore de alvarado', 'colecistite',
      'sinal de murphy', 'pancreatite aguda', 'obstrucao intestinal', 'volvo de sigmoide', 'diverticulite',
      'hernia inguinal', 'lichtenstein', 'hernia crural', 'queimadura', 'formula de parkland'
    ],
    'Medicina Preventiva e Social': [
      'sus', 'sistema unico de saude', 'lei 8080', 'lei 8142', 'nob', 'noas', 'atencao primaria',
      'estrategia saude da familia', 'esf', 'vigilancia epidemiologica', 'notificacao compulsoria',
      'sensibilidade', 'especificidade', 'vpp', 'vpn', 'razao de verossimilhanca', 'estudo de coorte',
      'caso-controle', 'ensaio clinico randomizado', 'viés', 'fator de confusao', 'bioetica', 'saude do trabalhador'
    ],
    'Clínica Médica': [
      'hipertensao arterial', 'has', 'diabetes mellitus', 'cetoacidose diabetica', 'estado hiperosmolar',
      'infarto agudo do miocardio', 'iam', 'supra de st', 'insuficiencia cardiaca', 'fracao de ejecao',
      'fibrilacao atrial', 'anticoagulacao', 'cha2ds2-vasc', 'pneumonia adquirida', 'curb-65',
      'dpoc', 'gold', 'asma', 'gina', 'injuria renal aguda', 'kdigo', 'doenca renal cronica',
      'avc isquemico', 'trombolise', 'tromboembolismo pulmonar', 'tep', 'criterios de wells',
      'sepse', 'sofa', 'choque septico', 'hiv', 'tarv', 'tuberculose', 'esquema ripe'
    ]
  };

  // Pontuação inicial por palavras-chave ancoradas
  const specScores: Record<string, number> = {};
  for (const [spec, anchors] of Object.entries(SPECIALTY_ANCHORS)) {
    let score = 0;
    for (const anchor of anchors) {
      if (fullText.includes(anchor)) {
        score += anchor.length > 8 ? 6 : 4;
      }
    }
    specScores[spec] = score;
  }

  // Percorre a árvore clínica canônica do Banco Residência (restringida se o usuário fixou níveis)
  searchHierarchy.forEach((specNode) => {
    const specName = specNode.especialidade;
    const baseSpecBonus = specScores[specName] || 0;

    specNode.temas.forEach((temaNode) => {
      const normTema = normalizeText(temaNode.tema);
      const temaWords = normTema.split(/\s+/).filter((w) => w.length > 3);
      let temaScore = baseSpecBonus;

      if (fullText.includes(normTema)) {
        temaScore += 15;
      } else {
        temaWords.forEach((tw) => {
          if (fullText.includes(tw)) temaScore += 3;
        });
      }

      temaNode.focos.forEach((focoNode) => {
        const normFoco = normalizeText(focoNode.foco);
        const focoWords = normFoco.split(/\s+/).filter((w) => w.length > 3);
        let focoScore = temaScore;

        if (fullText.includes(normFoco)) {
          focoScore += 25;
        } else {
          focoWords.forEach((fw) => {
            if (fullText.includes(fw)) focoScore += 4;
          });
        }

        // Subfocos e Sub-subfocos se houver
        let matchedSubfoco: string | undefined = manualSubfoco;
        let matchedSubSubfoco: string | undefined = manualSubSubfoco;
        focoNode.subfocos?.forEach((sub) => {
          const subName = typeof sub === 'string' ? sub : sub.subfoco;
          const normSub = normalizeText(subName);
          if (fullText.includes(normSub)) {
            focoScore += 10;
            if (!matchedSubfoco) matchedSubfoco = subName;
          }

          if (typeof sub !== 'string' && sub.sub_subfocos) {
            sub.sub_subfocos.forEach((ss) => {
              const normSS = normalizeText(ss);
              if (fullText.includes(normSS)) {
                focoScore += 14;
                if (!matchedSubfoco) matchedSubfoco = subName;
                if (!matchedSubSubfoco) matchedSubSubfoco = ss;
              }
            });
          }
        });

        if (focoScore > highestScore) {
          highestScore = focoScore;
          bestSpec = specName;
          bestTema = temaNode.tema;
          bestFoco = focoNode.foco;
          bestSubfoco = matchedSubfoco;
          bestSubSubfoco = matchedSubSubfoco;
        }
      });
    });
  });

  // Cálculo da confiança estimada (0 a 100)
  const confidence = Math.min(Math.round((highestScore / 35) * 100), 99);

  return {
    specialty: manualSpec || bestSpec,
    theme: manualTema || bestTema,
    focus: manualFoco || bestFoco,
    subfocus: manualSubfoco || bestSubfoco,
    subSubfocus: manualSubSubfoco || bestSubSubfoco,
    confidence: confidence >= 15 ? confidence : 15,
    isManual: Boolean(manualSpec || manualTema || manualFoco)
  };
}

/**
 * Converte linhas parsed em objetos de preview validados prontos para edição
 */
export function buildFlashcardPreviews(
  rows: RawParsedCsvRow[],
  hierarchy: SpecialtyHierarchy[],
  distributionMode: 'auto' | 'manual',
  manualTarget?: {
    specialty?: string;
    theme?: string;
    focus?: string;
    subfocus?: string;
    subSubfocus?: string;
  },
  defaultDeckId: string = 'deck-padrao'
): CsvFlashcardPreview[] {
  return rows.map((row, idx) => {
    const isCloze = row.front.includes('{{c') && row.front.includes('}}');
    let isValid = true;
    let validationError: string | undefined = undefined;

    if (!row.front.trim() && !row.imageFrontUrl) {
      isValid = false;
      validationError = 'Frente do cartão não pode ser vazia.';
    } else if (!isCloze && !row.back.trim() && !row.imageUrl) {
      isValid = false;
      validationError = 'Verso não pode ser vazio para cartões sem oclusão cloze.';
    }

    // Se a linha já traz especialidade e foco explícitos, prioriza
    let finalSpec = row.specialty;
    let finalTema = row.theme;
    let finalFoco = row.focus;
    let finalSubfoco = row.subfocus;
    let finalSubSubfoco = row.subSubfocus || row.sub_subfocus;
    let confidence = 95;

    if (!finalSpec || !finalTema || !finalFoco || distributionMode === 'manual') {
      const classified = classifyCardDistribution(
        row,
        hierarchy,
        distributionMode === 'manual' ? manualTarget : undefined
      );
      finalSpec = classified.specialty;
      finalTema = classified.theme;
      finalFoco = classified.focus;
      finalSubfoco = classified.subfocus;
      finalSubSubfoco = classified.subSubfocus;
      confidence = classified.confidence;
    }

    const calculatedDepth = row.studyDepth || getFlashcardDepth(row);

    return {
      id: `fc-import-temp-${idx}-${Date.now()}`,
      front: row.front,
      back: row.back || (isCloze ? 'Cloze' : ''),
      comment: row.comment,
      imageFrontUrl: row.imageFrontUrl || null,
      imageUrl: row.imageUrl || null,
      specialty: finalSpec,
      theme: finalTema,
      focus: finalFoco,
      subfocus: finalSubfoco,
      sub_subfocus: finalSubSubfoco,
      subSubfocus: finalSubSubfoco,
      deckId: row.deckId || defaultDeckId,
      priority: row.priority || 'standard',
      studyDepth: calculatedDepth,
      tags: row.tags || [],
      isValid,
      validationError,
      confidence,
      distributionMode,
      detectedDeckName: row.sourceDeckName
    };
  });
}

