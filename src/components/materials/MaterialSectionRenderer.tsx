'use client';

import React from 'react';
import { StudyInkLayer } from '@/components/StudyInkLayer';
import type { MaterialSection } from '@/utils/materialMarkdownParser';
import type { MaterialVersionMode } from '@/types/materials';
import { MaterialMarkdownBlocks } from './MaterialMarkdownBlocks';

interface MaterialSectionRendererProps {
  materialId: string;
  mode: MaterialVersionMode;
  section: MaterialSection;
  focusTitle: string;
  onSelectSubfocus?: (subfocoName: string, banca: string) => void;
}

export const MaterialSectionRenderer: React.FC<MaterialSectionRendererProps> = ({
  materialId,
  mode,
  section,
  focusTitle,
  onSelectSubfocus
}) => {
  const inkDocId = `material:${materialId}:${mode}:sec:${section.id}`;

  return (
    <section
      id={section.title ? section.id : undefined}
      className="relative isolate scroll-mt-28 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-[var(--bg-card,#ffffff)] dark:bg-[#121215] p-4 sm:p-5 space-y-4"
    >
      <StudyInkLayer content={inkDocId} />

      <div className="relative z-[2] space-y-4">
        {section.title && (
          <h2
            data-ink-block={`${section.id}-title`}
            className="flex items-center gap-2.5 text-lg sm:text-[19px] font-bold text-zinc-900 dark:text-zinc-50 leading-snug pb-2 border-b border-zinc-200/80 dark:border-zinc-800/80"
          >
            <span
              className="h-5 w-1 shrink-0 rounded-full bg-[var(--primary-color)]"
              aria-hidden="true"
            />
            <span>{section.title}</span>
          </h2>
        )}

        <MaterialMarkdownBlocks
          sectionId={section.id}
          blocks={section.blocks}
          focusTitle={focusTitle}
          onSelectSubfocus={onSelectSubfocus}
        />
      </div>
    </section>
  );
};
