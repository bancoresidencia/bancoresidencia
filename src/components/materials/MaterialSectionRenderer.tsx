'use client';

import React from 'react';
import { StudyInkLayer } from '@/components/StudyInkLayer';
import type { MaterialSection } from '@/utils/materialMarkdownParser';
import type { MaterialVersionMode } from '@/types/materials';
import type { FocusExamAnalytics } from '@/types/analytics';
import { MaterialMarkdownBlocks } from './MaterialMarkdownBlocks';

interface MaterialSectionRendererProps {
  materialId: string;
  mode: MaterialVersionMode;
  section: MaterialSection;
  focusTitle: string;
  recurrenceStats?: FocusExamAnalytics | null;
  onSelectSubfocus?: (subfocoName: string, banca: string) => void;
}

export const MaterialSectionRenderer: React.FC<MaterialSectionRendererProps> = ({
  materialId,
  mode,
  section,
  focusTitle,
  recurrenceStats,
  onSelectSubfocus
}) => {
  const inkDocId = `material:${materialId}:${mode}:sec:${section.id}`;

  return (
    <section
      id={section.title ? section.id : undefined}
      className="relative isolate scroll-mt-28 pt-7 first:pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80 first:border-t-0 space-y-4"
    >
      <StudyInkLayer content={inkDocId} />

      <div className="relative z-[2] space-y-4">
        {section.title && (
          <h2
            data-ink-block={`${section.id}-title`}
            className="font-heading text-xl sm:text-[22px] font-bold tracking-tight text-zinc-950 dark:text-zinc-50 leading-snug pb-2 border-b border-zinc-200/70 dark:border-zinc-800/70 flex items-center gap-2.5"
          >
            <span
              aria-hidden="true"
              className="w-1.5 h-6 rounded-full bg-[var(--primary-color)] shrink-0"
            />
            <span>{section.title}</span>
          </h2>
        )}

        <MaterialMarkdownBlocks
          sectionId={section.id}
          blocks={section.blocks}
          focusTitle={focusTitle}
          recurrenceStats={recurrenceStats}
          onSelectSubfocus={onSelectSubfocus}
        />
      </div>
    </section>
  );
};
