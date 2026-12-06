'use client';

import React from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { simplifySimpleLatexToUnicode } from '@/utils/materialProductionHelpers';

interface MaterialInlineTextProps {
  text: string;
  depth?: number;
}

function escapeHtmlFallback(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const MAX_KATEX_EXPR_LENGTH = 1000;

function renderKatexHtml(expression: string, displayMode: boolean): string {
  if (expression.length > MAX_KATEX_EXPR_LENGTH) {
    return escapeHtmlFallback(expression);
  }
  try {
    return katex.renderToString(expression, {
      displayMode,
      output: 'html',
      throwOnError: false,
      strict: false,
      trust: false,
      maxSize: 100,
      maxExpand: 100
    });
  } catch {
    return escapeHtmlFallback(expression);
  }
}

export const MaterialMathBlock: React.FC<{ expression: string }> = React.memo(
  function MaterialMathBlock({ expression }) {
    const simplified = !expression.includes('=')
      ? simplifySimpleLatexToUnicode(expression)
      : null;
    if (simplified) {
      return (
        <div className="my-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/70 px-4 py-3 text-center">
          <span className="font-semibold text-base tracking-tight text-zinc-900 dark:text-zinc-100 tabular-nums">
            {simplified}
          </span>
        </div>
      );
    }
    const html = renderKatexHtml(expression, true);
    return (
      <div
        className="my-4 overflow-x-auto rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/70 px-4 py-3.5 text-center"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }
);

// Tokeniza $$...$$, $...$, \(...\) (com parênteses internos), ***...***, **...**, *...* e `...`
const INLINE_TOKEN_REGEX =
  /(\$\$[^$\n]+\$\$|\$[^$\n]+\$|\\\((?:[^\\]|\\(?!\)))+\\\)|\*\*\*[^*\n]+\*\*\*|\*\*(?:[^*\n]|\*(?!\*))+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g;

const MaterialInlineTextInner: React.FC<MaterialInlineTextProps> = ({ text, depth = 0 }) => {
  if (!text) return null;
  if (depth > 4) return <>{text}</>;

  const parts = text.split(INLINE_TOKEN_REGEX);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;

        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          const inner = part.slice(2, -2).trim();
          const simplified = simplifySimpleLatexToUnicode(inner);
          if (simplified) {
            return <React.Fragment key={idx}>{simplified}</React.Fragment>;
          }
          const html = renderKatexHtml(inner, false);
          return (
            <span
              key={idx}
              className="inline-block align-baseline mx-0.5"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          const inner = part.slice(1, -1).trim();
          // Evita capturar valores monetários isolados sem expressão matemática
          if (/^\d+(?:[.,]\d+)?$/.test(inner)) {
            return <React.Fragment key={idx}>{part}</React.Fragment>;
          }
          const simplified = simplifySimpleLatexToUnicode(inner);
          if (simplified) {
            return <React.Fragment key={idx}>{simplified}</React.Fragment>;
          }
          const html = renderKatexHtml(inner, false);
          return (
            <span
              key={idx}
              className="inline-block align-baseline"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (part.startsWith('\\(') && part.endsWith('\\)') && part.length > 4) {
          const inner = part.slice(2, -2).trim();
          const simplified = simplifySimpleLatexToUnicode(inner);
          if (simplified) {
            return <React.Fragment key={idx}>{simplified}</React.Fragment>;
          }
          const html = renderKatexHtml(inner, false);
          return (
            <span
              key={idx}
              className="inline-block align-baseline"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }

        if (part.startsWith('***') && part.endsWith('***') && part.length > 6) {
          return (
            <strong key={idx} className="font-semibold italic text-zinc-900 dark:text-zinc-50">
              <MaterialInlineText text={part.slice(3, -3)} depth={depth + 1} />
            </strong>
          );
        }

        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          const innerBold = part.slice(2, -2);
          const nextToken = parts[idx + 1] ?? '';
          const isLeadInTerm =
            depth === 0 && (innerBold.trimEnd().endsWith(':') || /^\s*:/.test(nextToken));
          return (
            <strong
              key={idx}
              className={
                isLeadInTerm
                  ? 'font-bold text-[var(--primary-color)]'
                  : 'font-semibold text-zinc-900 dark:text-zinc-50'
              }
            >
              <MaterialInlineText text={innerBold} depth={depth + 1} />
            </strong>
          );
        }

        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={idx} className="italic text-zinc-800 dark:text-zinc-200">
              <MaterialInlineText text={part.slice(1, -1)} depth={depth + 1} />
            </em>
          );
        }

        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={idx}
              className="rounded-md bg-zinc-100 dark:bg-zinc-800/90 px-1.5 py-0.5 font-mono text-[0.875em] text-zinc-800 dark:text-zinc-200"
            >
              {part.slice(1, -1)}
            </code>
          );
        }

        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

export const MaterialInlineText = React.memo(MaterialInlineTextInner);
