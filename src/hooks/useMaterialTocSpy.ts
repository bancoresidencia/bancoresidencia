'use client';

import { useCallback, useEffect, useState } from 'react';
import type { MaterialTocEntry } from '@/utils/materialMarkdownParser';

export function useMaterialTocSpy(toc: MaterialTocEntry[]) {
  const [activeHeadingId, setActiveHeadingId] = useState<string | null>(toc[0]?.id ?? null);
  const [readProgressPct, setReadProgressPct] = useState<number>(0);

  useEffect(() => {
    if (toc.length === 0) return;

    const headingIds: string[] = [];
    for (const entry of toc) {
      headingIds.push(entry.id);
      for (const sub of entry.subtopics) {
        headingIds.push(sub.id);
      }
    }

    const elements = headingIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible.length > 0) {
          setActiveHeadingId(visible[0].target.id);
        }
      },
      {
        rootMargin: '-96px 0px -65% 0px',
        threshold: [0, 0.25, 1]
      }
    );

    for (const el of elements) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, [toc]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight <= 0) {
        setReadProgressPct(0);
        return;
      }
      const pct = Math.max(0, Math.min(100, Math.round((scrollTop / docHeight) * 100)));
      setReadProgressPct(pct);
    };

    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToHeading = useCallback((id: string) => {
    const target = document.getElementById(id);
    if (!target) return;
    const headerOffset = 104;
    const top = target.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    setActiveHeadingId(id);
  }, []);

  return {
    activeHeadingId,
    readProgressPct,
    scrollToHeading
  };
}
