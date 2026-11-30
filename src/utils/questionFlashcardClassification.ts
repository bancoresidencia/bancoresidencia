import { Question, SpecialtyHierarchy } from '@/types';
import { normalizeText } from '@/utils/specialtyMatcher';

export const MIN_FLASHCARD_SUGGESTIONS = 1;
export const MAX_FLASHCARD_SUGGESTIONS = 5;
export const DEFAULT_FLASHCARD_SUGGESTIONS = 3;

export interface SuggestedQuestionFlashcard {
  id: string;
  conceptLabel: string;
  cardFormat: 'cloze' | 'qa';
  front: string;
  back: string;
  comment: string;
  priority: 'essential' | 'standard';
  tags: string[];
}

export interface SuggestedFlashcardClassification {
  specialty: string;
  theme: string;
  focus: string;
  subfocus: string;
  subSubfocus: string;
}

const CANONICAL_SPECIALTY_NAMES = [
  'Clínica Médica',
  'Cirurgia Geral',
  'Pediatria',
  'Ginecologia',
  'Obstetrícia',
  'Medicina Preventiva e Social'
] as const;

export function normalizeCanonicalSpecialtyName(raw?: string | null): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';

  const norm = normalizeText(cleaned);
  if (norm.includes('clinica')) return 'Clínica Médica';
  if (norm.includes('cirurgia')) return 'Cirurgia Geral';
  if (norm.includes('pediatria')) return 'Pediatria';
  if (norm.includes('obstetr')) return 'Obstetrícia';
  if (norm.includes('gineco')) return 'Ginecologia';
  if (norm.includes('preventiv') || norm.includes('coletiv') || norm.includes('sus')) {
    return 'Medicina Preventiva e Social';
  }

  const exact = CANONICAL_SPECIALTY_NAMES.find((name) => normalizeText(name) === norm);
  return exact || cleaned;
}

function findHierarchyNode(
  specialty: string,
  hierarchy: SpecialtyHierarchy[]
): SpecialtyHierarchy | undefined {
  if (!specialty) return undefined;
  const norm = normalizeText(specialty);
  return hierarchy.find((node) => {
    const nodeNorm = normalizeText(node.especialidade);
    if (nodeNorm === norm) return true;
    if (norm.includes('cirurgia') && nodeNorm.includes('cirurgia')) return true;
    if (norm.includes('preventiv') && nodeNorm.includes('preventiv')) return true;
    if (norm.includes('clinica') && nodeNorm.includes('clinica')) return true;
    return false;
  });
}

function findBestLabelMatch(raw: string, candidates: string[]): string {
  const cleaned = raw.trim();
  if (!cleaned) return '';
  if (candidates.length === 0) return cleaned;

  const norm = normalizeText(cleaned);
  const exact = candidates.find((c) => normalizeText(c) === norm);
  if (exact) return exact;

  const partial = candidates.find((c) => {
    const cNorm = normalizeText(c);
    return cNorm.includes(norm) || norm.includes(cNorm);
  });
  return partial || cleaned;
}

/**
 * Sugere a classificação clínica de um flashcard a partir dos metadados da questão,
 * reconciliando nomes com a hierarquia oficial da plataforma sem perder valores customizados.
 */
export function resolveQuestionFlashcardClassification(
  question: Pick<
    Question,
    'especialidade' | 'specialty' | 'tema' | 'subtheme' | 'foco' | 'subfoco' | 'subSubfoco' | 'sub_subfoco'
  >,
  hierarchy: SpecialtyHierarchy[]
): SuggestedFlashcardClassification {
  const rawSpecialty = (question.especialidade || question.specialty || '').trim();
  const rawTheme = (question.tema || question.subtheme || '').trim();
  const rawFocus = (question.foco || '').trim();
  const rawSubfocus = (question.subfoco || '').trim();
  const rawSubSubfocus = (question.subSubfoco || question.sub_subfoco || '').trim();

  const specialty = normalizeCanonicalSpecialtyName(rawSpecialty);
  const specNode = findHierarchyNode(specialty, hierarchy);

  if (!specNode) {
    return {
      specialty,
      theme: rawTheme,
      focus: rawFocus,
      subfocus: rawSubfocus,
      subSubfocus: rawSubSubfocus
    };
  }

  const theme = findBestLabelMatch(
    rawTheme,
    specNode.temas.map((t) => t.tema)
  );
  const themeNode = specNode.temas.find((t) => t.tema === theme);

  const focus = findBestLabelMatch(
    rawFocus,
    themeNode ? themeNode.focos.map((f) => f.foco) : []
  );
  const focusNode = themeNode?.focos.find((f) => f.foco === focus);

  const subfocusCandidates = focusNode
    ? focusNode.subfocos.map((s) => (typeof s === 'string' ? s : s.subfoco))
    : [];
  const subfocus = findBestLabelMatch(rawSubfocus, subfocusCandidates);

  const subfocusNode = focusNode?.subfocos.find(
    (s) => (typeof s === 'string' ? s : s.subfoco) === subfocus
  );
  const subSubfocusCandidates =
    subfocusNode && typeof subfocusNode !== 'string' && Array.isArray(subfocusNode.sub_subfocos)
      ? subfocusNode.sub_subfocos
      : [];
  const subSubfocus = findBestLabelMatch(rawSubSubfocus, subSubfocusCandidates);

  return {
    specialty,
    theme,
    focus,
    subfocus,
    subSubfocus
  };
}

export function formatClassificationBreadcrumb(
  classification: SuggestedFlashcardClassification
): string[] {
  return [
    classification.specialty,
    classification.theme,
    classification.focus,
    classification.subfocus,
    classification.subSubfocus
  ].filter((part) => Boolean(part && part.trim()));
}
