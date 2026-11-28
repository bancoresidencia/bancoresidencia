const DISCURSIVE_TYPES = new Set(['discursiva', 'dissertativa']);
const DISCURSIVE_PLACEHOLDERS = new Set(['DISSERTATIVA', 'DISCURSIVA']);
const VALID_OBJECTIVE_TOKENS = new Set(['A', 'B', 'C', 'D', 'E', 'ANULADA']);

/**
 * Checks whether a stored question type represents an open-ended / discursive item.
 */
export function isDiscursiveQuestionType(type?: string | null): boolean {
  return typeof type === 'string' && DISCURSIVE_TYPES.has(type.trim().toLowerCase());
}

/**
 * Normalizes an official answer key without uppercasing textual discursive keys,
 * while stripping legacy `'DISSERTATIVA'` / `'DISCURSIVA'` placeholders.
 */
export function normalizeOfficialAnswerKey(
  rawAnswer: string | null | undefined,
  options: { isDiscursive: boolean; isAnulada?: boolean; objectiveOnlyValidTokens?: boolean }
): string {
  const trimmed = (rawAnswer || '').trim();
  const upper = trimmed.toUpperCase();
  const annulled = Boolean(options.isAnulada || upper === 'ANULADA');

  if (annulled) return 'ANULADA';
  if (!trimmed) return '';

  if (options.isDiscursive) {
    return DISCURSIVE_PLACEHOLDERS.has(upper) ? '' : trimmed;
  }

  if (options.objectiveOnlyValidTokens) {
    return VALID_OBJECTIVE_TOKENS.has(upper) ? upper : '';
  }

  return upper;
}
