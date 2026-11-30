import {
  AI_PROMPT_INJECTION_GUARD,
  sanitizeAiUntrustedInput,
  wrapUntrustedAiData
} from '@/lib/aiProtection';
import { extractClozeBack } from '@/utils/flashcardDistributionEngine';
import { normalizeText } from '@/utils/specialtyMatcher';
import {
  DEFAULT_FLASHCARD_SUGGESTIONS,
  MAX_FLASHCARD_SUGGESTIONS,
  MIN_FLASHCARD_SUGGESTIONS,
  SuggestedQuestionFlashcard
} from '@/utils/questionFlashcardClassification';

export {
  DEFAULT_FLASHCARD_SUGGESTIONS,
  MAX_FLASHCARD_SUGGESTIONS,
  MIN_FLASHCARD_SUGGESTIONS
};
export type { SuggestedQuestionFlashcard };

export interface QuestionFlashcardOptionInput {
  letter: string;
  text: string;
  explanation?: string;
}

export interface QuestionFlashcardEngineInput {
  questionId: string;
  statement: string;
  options: QuestionFlashcardOptionInput[];
  correctAnswer: string;
  commentary: string;
  especialidade?: string | null;
  tema?: string | null;
  foco?: string | null;
  subfoco?: string | null;
  subSubfoco?: string | null;
  banca?: string | null;
  year?: number | null;
  requestedCount: number;
}

export interface SemanticQuestionPrompt {
  systemInstruction: string;
  userPrompt: string;
}

export function clampFlashcardSuggestionCount(raw: unknown): number {
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_FLASHCARD_SUGGESTIONS;
  const rounded = Math.round(parsed);
  return Math.min(MAX_FLASHCARD_SUGGESTIONS, Math.max(MIN_FLASHCARD_SUGGESTIONS, rounded));
}

function stripUnsafeHtml(text: string): string {
  return text
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function sanitizeCardText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  return stripUnsafeHtml(raw).slice(0, maxLength).trim();
}

function sanitizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const cleaned = stripUnsafeHtml(item)
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9à-ú_\-\s]/gi, '')
      .trim()
      .slice(0, 32);
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    result.push(cleaned);
    if (result.length >= 4) break;
  }

  return result;
}

function buildDedupeFingerprint(text: string): string {
  const withoutClozeWrapper = text.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, '$1');
  return normalizeText(withoutClozeWrapper)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapRatio(a: string, b: string): number {
  const tokensA = new Set(a.split(' ').filter((t) => t.length > 2));
  const tokensB = new Set(b.split(' ').filter((t) => t.length > 2));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  tokensA.forEach((t) => {
    if (tokensB.has(t)) shared += 1;
  });
  return shared / Math.min(tokensA.size, tokensB.size);
}

/**
 * Monta o prompt semântico orientado pelo que a questão efetivamente cobra
 * (conceito nuclear, critérios, condutas, pontos de corte e armadilhas dos distratores).
 */
export function buildSemanticQuestionFlashcardsPrompt(
  input: QuestionFlashcardEngineInput
): SemanticQuestionPrompt {
  const count = clampFlashcardSuggestionCount(input.requestedCount);

  const taxonomyParts = [
    input.especialidade ? `Especialidade: ${sanitizeAiUntrustedInput(input.especialidade, 80)}` : '',
    input.tema ? `Tema: ${sanitizeAiUntrustedInput(input.tema, 100)}` : '',
    input.foco ? `Foco: ${sanitizeAiUntrustedInput(input.foco, 100)}` : '',
    input.subfoco ? `Subfoco: ${sanitizeAiUntrustedInput(input.subfoco, 100)}` : '',
    input.subSubfoco ? `Sub-subfoco: ${sanitizeAiUntrustedInput(input.subSubfoco, 100)}` : ''
  ].filter(Boolean);

  const safeStatement = sanitizeAiUntrustedInput(input.statement, 3200);
  const safeOptions = (input.options || [])
    .slice(0, 5)
    .map((opt) => {
      const letter = sanitizeAiUntrustedInput(opt.letter, 4).toUpperCase();
      const text = sanitizeAiUntrustedInput(opt.text, 500);
      const exp = opt.explanation ? ` | Justificativa: ${sanitizeAiUntrustedInput(opt.explanation, 400)}` : '';
      return `${letter}) ${text}${exp}`;
    })
    .join('\n');

  const safeAnswer = sanitizeAiUntrustedInput(input.correctAnswer, 40);
  const safeCommentary = sanitizeAiUntrustedInput(input.commentary, 4000);

  const systemInstruction = `${AI_PROMPT_INJECTION_GUARD}

Você é o Motor Semântico de Extração de Flashcards Médicos da plataforma Banco Residência (Residência Médica, Revalida e R+).
Sua missão é analisar semanticamente o que a questão médica realmente pede e extrair EXATAMENTE ${count} flashcard(s) de alto rendimento para revisão espaçada (FSRS/Anki).

REGRAS PEDAGÓGICAS E SEMÂNTICAS OBRIGATÓRIAS:
1. ANÁLISE DO PEDIDO DA QUESTÃO:
   - Identifique primeiro o núcleo decisório exigido pela questão (ex.: diagnóstico sindrômico/etiológico, exame padrão-ouro, conduta de 1ª linha, critério de gravidade/estadiamento, ponto de corte laboratorial, contraindicação absoluta, diagnóstico diferencial de distrator, mudança de diretriz).
   - Quando ${count} > 1, cada flashcard DEVE cobrir um conceito semântico DISTINTO e ORTOGONAL presente na questão/comentário (nunca parafraseie o mesmo fato em dois cartões).
2. ZERO SPOILER / AUTOCONTIDO:
   - NUNCA mencione "na questão acima", "segundo o enunciado", "a alternativa B" ou nomes de pacientes da vinheta.
   - Cada cartão deve ser 100% autocontido, direto e memorizável isoladamente meses depois.
3. FORMATO ATÔMICO (CLOZE OU Q&A):
   - Priorize o formato "cloze" com omissão atômica única \`{{c1::termo decisivo}}\` para regras clínicas, limiares, condutas e fármacos de 1ª linha.
   - Use "qa" apenas quando uma pergunta objetiva curta for claramente superior ao cloze.
   - Se houver fórmula matemática, use delimitadores KaTeX válidos ($...$). Nunca use HTML cru.
4. PRECISÃO MÉDICA:
   - Ancore-se exclusivamente nas evidências clínicas oficiais (MS/PCDT, SBC, SBP, Febrasgo, CBC, ATLS, SBD, KDIGO) e no gabarito/comentário oficial da questão.
   - No campo "comment", escreva 1 a 2 frases objetivas explicando o racional clínico ou a pegadinha da banca.
5. QUANTIDADE EXATA:
   - Retorne EXATAMENTE ${count} item(ns) no array "flashcards".

Responda ESTRITAMENTE neste schema JSON (em português do Brasil):
{
  "semanticSummary": "Frase curta (máx. 140 chars) resumindo o núcleo semântico cobrado pela questão",
  "flashcards": [
    {
      "conceptLabel": "Rótulo curto do conceito (ex: Conduta de 1ª linha, Critério diagnóstico, Armadilha de distrator)",
      "cardFormat": "cloze",
      "front": "Texto atômico da frente (com {{c1::...}} se cloze, ou pergunta direta se qa)",
      "back": "Resposta objetiva e curta",
      "comment": "Justificativa clínica concisa + pegadinha da banca (opcional, máx. 280 chars)",
      "priority": "essential",
      "tags": ["tag1", "tag2"]
    }
  ]
}`;

  const userPrompt = [
    `Extraia exatamente ${count} flashcard(s) semântico(s) de alto rendimento a partir da questão médica abaixo.`,
    taxonomyParts.length > 0 ? wrapUntrustedAiData('taxonomy', taxonomyParts.join(' | ')) : '',
    wrapUntrustedAiData('statement', safeStatement),
    safeOptions ? wrapUntrustedAiData('options', safeOptions) : '',
    safeAnswer ? wrapUntrustedAiData('official_answer', safeAnswer) : '',
    safeCommentary ? wrapUntrustedAiData('official_commentary', safeCommentary) : ''
  ]
    .filter(Boolean)
    .join('\n\n');

  return { systemInstruction, userPrompt };
}

export interface ValidatedSuggestionsPayload {
  semanticSummary: string;
  suggestions: SuggestedQuestionFlashcard[];
}

/**
 * Valida, sanitiza e deduplica as sugestões retornadas pela IA,
 * garantindo limite estrito [1..maxCount] e saída segura sem HTML.
 */
export function validateAndNormalizeSuggestions(
  rawPayload: unknown,
  requestedCount: number
): ValidatedSuggestionsPayload {
  const maxCount = clampFlashcardSuggestionCount(requestedCount);
  const obj =
    rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
      ? (rawPayload as Record<string, unknown>)
      : {};

  const semanticSummary = sanitizeCardText(obj.semanticSummary, 180);
  const rawList = Array.isArray(obj.flashcards) ? obj.flashcards : [];

  const suggestions: SuggestedQuestionFlashcard[] = [];
  const fingerprints: string[] = [];

  for (let i = 0; i < rawList.length; i += 1) {
    if (suggestions.length >= maxCount) break;
    const item = rawList[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;

    const front = sanitizeCardText(record.front, 500);
    if (!front || front.length < 8) continue;

    const hasClozeSyntax = /\{\{c\d+::.+?\}\}/.test(front);
    const cardFormat: 'cloze' | 'qa' =
      hasClozeSyntax || record.cardFormat === 'cloze' ? 'cloze' : 'qa';

    let back = sanitizeCardText(record.back, 400);
    if (!back && hasClozeSyntax) {
      back = extractClozeBack(front);
    }
    if (!back) continue;

    const fingerprint = buildDedupeFingerprint(front);
    const isDuplicate = fingerprints.some(
      (existing) => existing === fingerprint || tokenOverlapRatio(existing, fingerprint) >= 0.82
    );
    if (isDuplicate) continue;

    fingerprints.push(fingerprint);

    const conceptLabel =
      sanitizeCardText(record.conceptLabel, 60) || `Conceito ${suggestions.length + 1}`;
    const comment = sanitizeCardText(record.comment, 350);
    const priority: 'essential' | 'standard' =
      record.priority === 'standard' ? 'standard' : 'essential';
    const tags = sanitizeTags(record.tags);

    suggestions.push({
      id: `sug-${suggestions.length + 1}-${Date.now()}`,
      conceptLabel,
      cardFormat,
      front,
      back,
      comment,
      priority,
      tags
    });
  }

  return {
    semanticSummary,
    suggestions
  };
}
