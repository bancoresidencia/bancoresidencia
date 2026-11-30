'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  Brain,
  Check,
  CheckCircle2,
  Edit3,
  Lock,
  Star,
  Trash2
} from 'lucide-react';
import { Button, Badge } from '@/components/ui';
import { getClientAuthHeaders } from '@/services/resolutionCache';
import {
  DEFAULT_FLASHCARD_SUGGESTIONS,
  SuggestedQuestionFlashcard
} from '@/utils/questionFlashcardClassification';

interface QuestionFlashcardSuggestionsPanelProps {
  questionId: string;
  isAnswered: boolean;
  hasSelectedDeck: boolean;
  onRequireDeck: () => void;
  onConfirmSuggestion: (suggestion: SuggestedQuestionFlashcard) => boolean;
  onConfirmBatch: (suggestions: SuggestedQuestionFlashcard[]) => number;
}

const COUNT_OPTIONS = [1, 2, 3, 4, 5] as const;

export const QuestionFlashcardSuggestionsPanel: React.FC<
  QuestionFlashcardSuggestionsPanelProps
> = ({
  questionId,
  isAnswered,
  hasSelectedDeck,
  onRequireDeck,
  onConfirmSuggestion,
  onConfirmBatch
}) => {
  const [requestedCount, setRequestedCount] = useState<number>(DEFAULT_FLASHCARD_SUGGESTIONS);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [semanticSummary, setSemanticSummary] = useState<string>('');
  const [suggestions, setSuggestions] = useState<SuggestedQuestionFlashcard[]>([]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const handleGenerateSuggestions = async () => {
    if (!isAnswered || isLoading) return;
    setIsLoading(true);
    setErrorMsg(null);
    setEditingId(null);

    try {
      const authHeaders = await getClientAuthHeaders();
      const res = await fetch('/api/ai/question-flashcards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders
        },
        body: JSON.stringify({
          questionId,
          count: requestedCount
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setErrorMsg(
          typeof data?.error === 'string' && data.error
            ? data.error
            : 'Não foi possível gerar sugestões automáticas neste momento.'
        );
        return;
      }

      const list: SuggestedQuestionFlashcard[] = Array.isArray(data.suggestions)
        ? data.suggestions
        : [];
      setSemanticSummary(typeof data.semanticSummary === 'string' ? data.semanticSummary : '');
      setSuggestions(list);
      setSavedIds({});
      const initialSelection: Record<string, boolean> = {};
      list.forEach((item) => {
        initialSelection[item.id] = true;
      });
      setSelectedIds(initialSelection);
    } catch {
      setErrorMsg('Erro de conexão ao gerar sugestões automáticas. Tente novamente.');
    } finally {
      setIsLoading(false);
    }
  };

  const updateSuggestionField = (
    id: string,
    patch: Partial<Pick<SuggestedQuestionFlashcard, 'front' | 'back' | 'comment' | 'priority'>>
  ) => {
    setSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleDiscard = (id: string) => {
    setSuggestions((prev) => prev.filter((item) => item.id !== id));
    setSelectedIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (editingId === id) setEditingId(null);
  };

  const handleConfirmSingle = (item: SuggestedQuestionFlashcard) => {
    if (!hasSelectedDeck) {
      onRequireDeck();
      return;
    }
    if (!item.front.trim() || !item.back.trim()) return;
    const ok = onConfirmSuggestion(item);
    if (ok) {
      setSavedIds((prev) => ({ ...prev, [item.id]: true }));
      setSelectedIds((prev) => ({ ...prev, [item.id]: false }));
      if (editingId === item.id) setEditingId(null);
    }
  };

  const pendingSelected = suggestions.filter(
    (item) => !savedIds[item.id] && selectedIds[item.id] && item.front.trim() && item.back.trim()
  );

  const handleConfirmSelectedBatch = () => {
    if (pendingSelected.length === 0) return;
    if (!hasSelectedDeck) {
      onRequireDeck();
      return;
    }
    const savedCount = onConfirmBatch(pendingSelected);
    if (savedCount > 0) {
      const nextSaved: Record<string, boolean> = { ...savedIds };
      const nextSelected: Record<string, boolean> = { ...selectedIds };
      pendingSelected.forEach((item) => {
        nextSaved[item.id] = true;
        nextSelected[item.id] = false;
      });
      setSavedIds(nextSaved);
      setSelectedIds(nextSelected);
      setEditingId(null);
    }
  };

  return (
    <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 p-3.5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
            <Brain className="w-3.5 h-3.5 text-[var(--primary-color)] shrink-0" />
            <span>Sugestão Automática por Semântica</span>
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Extrai até 5 cartões dos conceitos cobrados na questão. Você revisa e confirma antes de salvar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Seletor 1 a 5 flashcards */}
          <div
            className="inline-flex items-center rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-0.5"
            role="group"
            aria-label="Quantidade de flashcards sugeridos"
          >
            {COUNT_OPTIONS.map((num) => {
              const active = requestedCount === num;
              return (
                <button
                  key={num}
                  type="button"
                  disabled={!isAnswered || isLoading}
                  onClick={() => setRequestedCount(num)}
                  className={`w-7 h-7 rounded-lg text-[11px] font-bold tabular-nums transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    active
                      ? 'bg-[var(--primary-color)] text-[var(--primary-contrast,#ffffff)] shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                  title={`Sugerir ${num} flashcard${num > 1 ? 's' : ''}`}
                >
                  {num}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            variant="subtle"
            size="sm"
            isLoading={isLoading}
            disabled={!isAnswered}
            onClick={handleGenerateSuggestions}
            leftIcon={!isLoading ? <Brain className="w-3.5 h-3.5" /> : undefined}
            className="rounded-xl font-bold text-xs whitespace-nowrap"
          >
            Sugerir flashcards automáticos
          </Button>
        </div>
      </div>

      {!isAnswered && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400">
          <Lock className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
          <span>
            Responda à questão para liberar as sugestões automáticas. Você já pode criar flashcards manualmente abaixo.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {suggestions.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-zinc-600 dark:text-zinc-400">
              <strong className="text-zinc-900 dark:text-zinc-100">
                Revisão obrigatória ({suggestions.length})
              </strong>
              {semanticSummary && <span className="ml-1.5">— {semanticSummary}</span>}
            </div>

            {pendingSelected.length > 0 && (
              <Button
                type="button"
                variant="primary"
                size="xs"
                onClick={handleConfirmSelectedBatch}
                leftIcon={<Check className="w-3.5 h-3.5" />}
                className="rounded-xl font-bold tabular-nums"
              >
                Confirmar selecionados ({pendingSelected.length})
              </Button>
            )}
          </div>

          <div className="space-y-2">
            {suggestions.map((item) => {
              const isSaved = Boolean(savedIds[item.id]);
              const isChecked = Boolean(selectedIds[item.id]);
              const isEditing = editingId === item.id;

              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3 transition-colors space-y-2 ${
                    isSaved
                      ? 'bg-emerald-500/5 border-emerald-500/30'
                      : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {!isSaved && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setSelectedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                          }
                          className="w-3.5 h-3.5 rounded accent-[var(--primary-color)] cursor-pointer shrink-0"
                          aria-label={`Selecionar sugestão ${item.conceptLabel}`}
                        />
                      )}
                      <Badge variant="theme" size="sm">
                        {item.conceptLabel}
                      </Badge>
                      <Badge variant="outline" size="sm">
                        {item.cardFormat === 'cloze' ? 'Cloze' : 'Q&A'}
                      </Badge>
                      {isSaved && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Salvo
                        </span>
                      )}
                    </div>

                    {!isSaved && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setEditingId(isEditing ? null : item.id)}
                          leftIcon={<Edit3 className="w-3 h-3" />}
                        >
                          {isEditing ? 'Concluir edição' : 'Editar'}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => handleDiscard(item.id)}
                          className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                          aria-label="Descartar sugestão"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          size="xs"
                          disabled={!item.front.trim() || !item.back.trim()}
                          onClick={() => handleConfirmSingle(item)}
                          leftIcon={<Check className="w-3 h-3" />}
                          className="rounded-lg font-bold"
                        >
                          Confirmar
                        </Button>
                      </div>
                    )}
                  </div>

                  {isEditing && !isSaved ? (
                    <div className="space-y-2 pt-1 text-xs">
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                          Frente
                        </label>
                        <textarea
                          rows={2}
                          value={item.front}
                          onChange={(e) =>
                            updateSuggestionField(item.id, { front: e.target.value })
                          }
                          className="w-full p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                          Verso
                        </label>
                        <textarea
                          rows={2}
                          value={item.back}
                          onChange={(e) =>
                            updateSuggestionField(item.id, { back: e.target.value })
                          }
                          className="w-full p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-400 mb-1">
                          Justificativa (opcional)
                        </label>
                        <textarea
                          rows={2}
                          value={item.comment}
                          onChange={(e) =>
                            updateSuggestionField(item.id, { comment: e.target.value })
                          }
                          className="w-full p-2 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-2 focus:ring-zinc-400"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateSuggestionField(item.id, {
                            priority: item.priority === 'essential' ? 'standard' : 'essential'
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                          item.priority === 'essential'
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
                            : 'bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                      >
                        <Star
                          className={`w-3 h-3 ${
                            item.priority === 'essential'
                              ? 'fill-amber-500 text-amber-500'
                              : 'text-zinc-400'
                          }`}
                        />
                        <span>Prioritário</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1 text-xs">
                      <p className="text-zinc-900 dark:text-zinc-100 font-medium leading-relaxed">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1.5">
                          Frente:
                        </span>
                        {item.front}
                      </p>
                      <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mr-1.5">
                          Verso:
                        </span>
                        {item.back}
                      </p>
                      {item.comment && (
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          <span className="font-semibold">Nota:</span> {item.comment}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
