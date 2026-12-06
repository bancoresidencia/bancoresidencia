'use client';

import React from 'react';
import {
  AlertTriangle,
  Info,
  Lightbulb,
  ShieldAlert,
  Bookmark,
  Flame,
  ListChecks
} from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { UniversalRecurrenceStatsCard } from '@/components/study-material/UniversalRecurrenceStatsCard';
import type { FocusExamAnalytics, RecurrenceSliceItem } from '@/types/analytics';
import type { MaterialBlock } from '@/utils/materialMarkdownParser';
import { RESERVED_WIDGET_LANGS } from '@/utils/materialWidgetSchemas';
import { MaterialInlineText, MaterialMathBlock } from './MaterialInlineText';
import {
  MaterialClassificationExplorer,
  type ClassificationExplorerPayload
} from './MaterialClassificationExplorer';
import { MaterialClinicalScoreWidget } from './widgets/MaterialClinicalScoreWidget';
import { MaterialDiffDiagnosisWidget } from './widgets/MaterialDiffDiagnosisWidget';
import { MaterialClinicalSchemeWidget } from './widgets/MaterialClinicalSchemeWidget';
import { MaterialWidgetErrorBoundary } from './widgets/MaterialWidgetErrorBoundary';

interface MaterialMarkdownBlocksProps {
  sectionId: string;
  blocks: MaterialBlock[];
  focusTitle: string;
  recurrenceStats?: FocusExamAnalytics | null;
  onSelectSubfocus?: (subfocoName: string, banca: string) => void;
  canInspectWidgetErrors?: boolean;
}

const CALLOUT_STYLES = {
  warning: {
    container:
      'border-amber-500/35 bg-amber-500/[0.07] dark:bg-amber-500/[0.09]',
    title: 'text-amber-800 dark:text-amber-300',
    icon: AlertTriangle
  },
  important: {
    container:
      'border-[var(--accent-border)] bg-[var(--accent-subtle)]/75',
    title: 'text-[var(--primary-color)]',
    icon: Bookmark
  },
  tip: {
    container:
      'border-emerald-500/35 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.09]',
    title: 'text-emerald-800 dark:text-emerald-300',
    icon: Lightbulb
  },
  note: {
    container:
      'border-zinc-300 dark:border-zinc-700 bg-zinc-100/70 dark:bg-zinc-900/70',
    title: 'text-zinc-800 dark:text-zinc-200',
    icon: Info
  },
  caution: {
    container:
      'border-rose-500/35 bg-rose-500/[0.07] dark:bg-rose-500/[0.09]',
    title: 'text-rose-800 dark:text-rose-300',
    icon: ShieldAlert
  }
} as const;

const CANONICAL_CALLOUT_OVERRIDES = {
  issoVaiCair: {
    container: 'border-rose-500/40 bg-rose-500/[0.08] dark:bg-rose-500/[0.11]',
    title: 'text-rose-700 dark:text-rose-300',
    icon: Flame
  },
  importante: {
    container: 'border-[var(--accent-border)] bg-[var(--accent-subtle)]/80',
    title: 'text-[var(--primary-color)]',
    icon: Bookmark
  },
  decoreIsso: {
    container: 'border-violet-500/35 bg-violet-500/[0.07] dark:bg-violet-500/[0.10]',
    title: 'text-violet-700 dark:text-violet-300',
    icon: ListChecks
  },
  armadilha: {
    container: 'border-amber-500/40 bg-amber-500/[0.08] dark:bg-amber-500/[0.10]',
    title: 'text-amber-800 dark:text-amber-300',
    icon: AlertTriangle
  },
  dica: {
    container: 'border-emerald-500/35 bg-emerald-500/[0.07] dark:bg-emerald-500/[0.09]',
    title: 'text-emerald-800 dark:text-emerald-300',
    icon: Lightbulb
  }
} as const;

function resolveCalloutStyle(
  variant: keyof typeof CALLOUT_STYLES,
  title: string
) {
  const norm = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (norm.includes('isso vai cair')) return CANONICAL_CALLOUT_OVERRIDES.issoVaiCair;
  if (norm.includes('armadilha')) return CANONICAL_CALLOUT_OVERRIDES.armadilha;
  if (norm.includes('decore')) return CANONICAL_CALLOUT_OVERRIDES.decoreIsso;
  if (norm.includes('dica')) return CANONICAL_CALLOUT_OVERRIDES.dica;
  if (norm.includes('importante')) return CANONICAL_CALLOUT_OVERRIDES.importante;
  return CALLOUT_STYLES[variant];
}

function parseJsonSafe<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export const MaterialMarkdownBlocks: React.FC<MaterialMarkdownBlocksProps> = React.memo(
  function MaterialMarkdownBlocks({
    sectionId,
    blocks,
    focusTitle,
    recurrenceStats,
    onSelectSubfocus,
    canInspectWidgetErrors = false
  }) {
  return (
    <div className="space-y-4">
      {blocks.map((block, idx) => {
        const blockId = `${sectionId}-${idx}`;

        if (block.type === 'divider') {
          return (
            <hr
              key={blockId}
              className="my-6 border-zinc-200 dark:border-zinc-800"
            />
          );
        }

        if (block.type === 'heading3') {
          return (
            <h3
              key={blockId}
              id={block.id}
              data-ink-block={blockId}
              className="scroll-mt-28 pt-4 text-[1.12em] font-bold tracking-tight text-zinc-900 dark:text-zinc-100 leading-snug flex items-center gap-2"
            >
              <span
                aria-hidden="true"
                className="w-1 h-4 rounded-full bg-[var(--primary-color)]/60 shrink-0"
              />
              <span>{block.text}</span>
            </h3>
          );
        }

        if (block.type === 'heading4') {
          return (
            <h4
              key={blockId}
              data-ink-block={blockId}
              className="pt-2.5 text-[0.94em] font-bold uppercase tracking-[0.03em] text-zinc-700 dark:text-zinc-300 leading-snug"
            >
              {block.text}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p
              key={blockId}
              data-ink-block={blockId}
              className="w-full text-justify hyphens-auto font-[450] leading-[1.82] text-zinc-800 dark:text-zinc-200 break-words"
            >
              <MaterialInlineText text={block.text} />
            </p>
          );
        }

        if (block.type === 'unordered-list') {
          return (
            <ul
              key={blockId}
              data-ink-block={blockId}
              className="w-full space-y-2 pl-5 list-disc marker:text-[var(--primary-color)] font-[450] leading-[1.78] text-zinc-800 dark:text-zinc-200"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1 break-words">
                  <MaterialInlineText text={item} />
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ordered-list') {
          return (
            <ol
              key={blockId}
              data-ink-block={blockId}
              className="w-full space-y-2.5 pl-5 list-decimal marker:font-semibold marker:text-[var(--primary-color)] font-[450] leading-[1.78] text-zinc-800 dark:text-zinc-200"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1 break-words">
                  <MaterialInlineText text={item} />
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={blockId}
              data-ink-block={blockId}
              className="my-4 overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800"
            >
              <table className="w-full min-w-[480px] border-collapse text-left text-xs sm:text-sm">
                <thead className="bg-zinc-100/80 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3.5 py-2.5 font-semibold text-zinc-900 dark:text-zinc-100"
                      >
                        <MaterialInlineText text={header} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200/80 dark:divide-zinc-800/80 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215]">
                  {block.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition-colors"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-3.5 py-2.5 align-top text-zinc-700 dark:text-zinc-300 leading-relaxed"
                        >
                          <MaterialInlineText text={cell} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'callout') {
          const style = resolveCalloutStyle(block.variant, block.title);
          const Icon = style.icon;
          return (
            <aside
              key={blockId}
              data-ink-block={blockId}
              className={cn(
                'my-4 rounded-2xl border p-4 space-y-2',
                style.container
              )}
            >
              <div className={cn('flex items-center gap-2 text-xs sm:text-sm font-semibold', style.title)}>
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.9} />
                <span>{block.title}</span>
              </div>
              <div className="space-y-1.5 text-[0.95em] font-[450] leading-[1.75] text-zinc-800 dark:text-zinc-200">
                {block.lines.map((line, lIdx) => {
                  const bulletMatch = line.match(/^\s*[-*•]\s+(.*)$/);
                  if (bulletMatch) {
                    return (
                      <div key={lIdx} className="flex items-start gap-2 pl-1">
                        <span className="mt-2 h-1.5 w-1.5 rounded-full bg-current opacity-60 shrink-0" />
                        <p className="flex-1">
                          <MaterialInlineText text={bulletMatch[1]} />
                        </p>
                      </div>
                    );
                  }
                  const orderedMatch = line.match(/^\s*(\d+\.)\s+(.*)$/);
                  if (orderedMatch) {
                    return (
                      <div key={lIdx} className="flex items-start gap-2 pl-1">
                        <span className="font-semibold opacity-80 shrink-0">{orderedMatch[1]}</span>
                        <p className="flex-1">
                          <MaterialInlineText text={orderedMatch[2]} />
                        </p>
                      </div>
                    );
                  }
                  return (
                    <p key={lIdx}>
                      <MaterialInlineText text={line} />
                    </p>
                  );
                })}
              </div>
            </aside>
          );
        }

        if (block.type === 'math-block') {
          return (
            <div key={blockId} data-ink-block={blockId}>
              <MaterialMathBlock expression={block.expression} />
            </div>
          );
        }

        if (block.type === 'image') {
          return (
            <figure
              key={blockId}
              data-ink-block={blockId}
              className="my-5 overflow-hidden rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={block.src}
                alt={block.alt || focusTitle}
                loading="lazy"
                className="w-full max-h-[460px] object-contain bg-zinc-50 dark:bg-zinc-950"
              />
              {block.alt && (
                <figcaption className="border-t border-zinc-200/80 dark:border-zinc-800/80 px-4 py-2.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  <MaterialInlineText text={block.alt} />
                </figcaption>
              )}
            </figure>
          );
        }

        if (block.type === 'widget') {
          if (
            block.lang === 'exam-stats' ||
            block.lang === 'hpp-exam-stats' ||
            block.lang.startsWith('gem-stats-')
          ) {
            if (recurrenceStats && Array.isArray(recurrenceStats.donutSlices) && recurrenceStats.donutSlices.length > 0) {
              return (
                <div key={blockId} className="my-5">
                  <UniversalRecurrenceStatsCard
                    analytics={recurrenceStats}
                    focusTitle={focusTitle}
                    onSelectSubfocus={onSelectSubfocus}
                  />
                </div>
              );
            }
            const parsed = parseJsonSafe<
              Partial<FocusExamAnalytics> & {
                slices?: RecurrenceSliceItem[];
                focusTitle?: string;
              }
            >(block.content);
            const slices = Array.isArray(parsed?.donutSlices)
              ? parsed.donutSlices
              : Array.isArray(parsed?.slices)
                ? parsed.slices
                : null;
            if (parsed && slices && slices.length > 0) {
              return (
                <div key={blockId} className="my-5">
                  <UniversalRecurrenceStatsCard
                    analytics={
                      Array.isArray(parsed.donutSlices)
                        ? (parsed as FocusExamAnalytics)
                        : undefined
                    }
                    slices={slices}
                    totalQuestions={parsed.totalQuestions}
                    focusTitle={parsed.focusTitle || parsed.focus || focusTitle}
                    onSelectSubfocus={onSelectSubfocus}
                  />
                </div>
              );
            }
          }

          if (block.lang === 'clinical-scheme' || block.lang === 'visual-scheme') {
            if (block.parsedScheme?.ok) {
              return (
                <MaterialWidgetErrorBoundary
                  key={blockId}
                  widgetLang={block.lang}
                  canInspectErrors={canInspectWidgetErrors}
                >
                  <MaterialClinicalSchemeWidget data={block.parsedScheme.data} />
                </MaterialWidgetErrorBoundary>
              );
            }
            if (!canInspectWidgetErrors) return null;
            return (
              <div
                key={blockId}
                data-no-ink="true"
                data-no-highlight="true"
                className="my-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <strong>Widget inválido ({block.lang}):</strong>{' '}
                {block.parsedScheme && !block.parsedScheme.ok
                  ? block.parsedScheme.issues.join(' | ')
                  : 'Falha ao validar esquema.'}
              </div>
            );
          }

          if (block.lang === 'diff-diagnosis') {
            if (block.parsedDiff?.ok) {
              return (
                <MaterialWidgetErrorBoundary
                  key={blockId}
                  widgetLang={block.lang}
                  canInspectErrors={canInspectWidgetErrors}
                >
                  <MaterialDiffDiagnosisWidget data={block.parsedDiff.data} />
                </MaterialWidgetErrorBoundary>
              );
            }
            if (!canInspectWidgetErrors) return null;
            return (
              <div
                key={blockId}
                data-no-ink="true"
                data-no-highlight="true"
                className="my-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <strong>Widget inválido ({block.lang}):</strong>{' '}
                {block.parsedDiff && !block.parsedDiff.ok
                  ? block.parsedDiff.issues.join(' | ')
                  : 'Falha ao validar diagnóstico diferencial.'}
              </div>
            );
          }

          if (block.lang === 'clinical-score') {
            if (block.parsedScore?.ok) {
              return (
                <MaterialWidgetErrorBoundary
                  key={blockId}
                  widgetLang={block.lang}
                  canInspectErrors={canInspectWidgetErrors}
                >
                  <MaterialClinicalScoreWidget data={block.parsedScore.data} />
                </MaterialWidgetErrorBoundary>
              );
            }
            if (!canInspectWidgetErrors) return null;
            return (
              <div
                key={blockId}
                data-no-ink="true"
                data-no-highlight="true"
                className="my-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200"
              >
                <strong>Widget inválido ({block.lang}):</strong>{' '}
                {block.parsedScore && !block.parsedScore.ok
                  ? block.parsedScore.issues.join(' | ')
                  : 'Falha ao validar escore clínico.'}
              </div>
            );
          }

          if (block.lang === 'classification-explorer' || block.lang === 'interactive-staging') {
            const parsed = parseJsonSafe<ClassificationExplorerPayload>(block.content);
            if (parsed) {
              return <MaterialClassificationExplorer key={blockId} data={parsed} />;
            }
          }

          // Blocos inline-questions / inline-flashcards são renderizados fora da camada de tinta
          if (
            block.lang === 'inline-questions' ||
            block.lang === 'inline-flashcards' ||
            RESERVED_WIDGET_LANGS.has(block.lang)
          ) {
            return null;
          }

          return (
            <pre
              key={blockId}
              data-ink-block={blockId}
              className="my-4 overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-950 p-4 text-xs text-zinc-100 font-mono"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        return null;
      })}
    </div>
  );
});
