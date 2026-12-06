import { cache } from 'react';
import { INITIAL_STUDY_MATERIALS } from '@/data/studyMaterialsData';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { sanitizePostgrestTerm } from '@/utils/security';
import { getFocusRecurrenceForMaterial } from '@/services/materialRecurrenceAdapter';
import {
  CanonicalFocusNode,
  getCanonicalTaxonomyIndex,
  resolveCanonicalFocusNode,
  toSlugSegment
} from '@/utils/materialsTaxonomy';
import type {
  MaterialCatalogFocus,
  MaterialCatalogResponse,
  MaterialCatalogSpecialty,
  MaterialCatalogTheme,
  MaterialDetailPayload,
  MaterialFocusNeighbor,
  MaterialInlineBlock
} from '@/types/materials';

interface RemoteMaterialMetaRow {
  id: string;
  slug: string | null;
  focus_key: string | null;
  title: string;
  specialty: string;
  theme: string;
  focus: string;
  last_updated_year: number | null;
  guideline_badge: string | null;
  has_summary: boolean | null;
  has_book: boolean | null;
}

interface RemoteMaterialDetailRow extends RemoteMaterialMetaRow {
  read_time_minutes: number | null;
  markdown_content: string | null;
  summary_markdown: string | null;
  book_markdown: string | null;
  key_points: unknown;
  inline_blocks: unknown;
  linked_question_ids: string[] | null;
  recurrence_stats: unknown;
}

async function fetchPublishedMaterialMetadata(): Promise<RemoteMaterialMetaRow[]> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('study_materials')
      .select(
        'id, slug, focus_key, title, specialty, theme, focus, last_updated_year, guideline_badge, has_summary, has_book'
      )
      .eq('status', 'published');

    if (error || !data) {
      return [];
    }

    return data as unknown as RemoteMaterialMetaRow[];
  } catch {
    return [];
  }
}

export async function getMaterialsCatalog(): Promise<MaterialCatalogResponse> {
  const { flat } = getCanonicalTaxonomyIndex();
  const remoteRows = await fetchPublishedMaterialMetadata();

  const metaByFocusKey = new Map<
    string,
    {
      materialId: string;
      title: string;
      hasSummary: boolean;
      hasBook: boolean;
      lastUpdatedYear: number | null;
      guidelineBadge: string | null;
    }
  >();

  // 1. Seed legado (fallback quando o banco ainda não tem o registro)
  for (const legacy of INITIAL_STUDY_MATERIALS) {
    const node = resolveCanonicalFocusNode({
      specialty: legacy.specialty,
      theme: legacy.theme,
      focus: legacy.focus
    });
    if (!node) continue;

    metaByFocusKey.set(node.focusKey, {
      materialId: legacy.id,
      title: legacy.title,
      hasSummary: Boolean(legacy.markdownContent && legacy.markdownContent.trim().length > 0),
      hasBook: false,
      lastUpdatedYear: legacy.lastUpdatedYear ?? null,
      guidelineBadge: legacy.guidelineBadge ?? null
    });
  }

  // 2. Registros publicados no Supabase têm precedência (SSOT)
  for (const row of remoteRows) {
    const node = resolveCanonicalFocusNode({
      slug: row.slug,
      focusKey: row.focus_key,
      specialty: row.specialty,
      theme: row.theme,
      focus: row.focus
    });
    if (!node) continue;

    metaByFocusKey.set(node.focusKey, {
      materialId: row.id,
      title: row.title,
      hasSummary: Boolean(row.has_summary ?? true),
      hasBook: Boolean(row.has_book ?? false),
      lastUpdatedYear: row.last_updated_year ?? null,
      guidelineBadge: row.guideline_badge ?? null
    });
  }

  const specialtyMap = new Map<string, Map<string, MaterialCatalogFocus[]>>();
  let availableMaterialsCount = 0;

  for (const node of flat) {
    const meta = metaByFocusKey.get(node.focusKey);
    const hasSummary = meta?.hasSummary ?? false;
    const hasBook = meta?.hasBook ?? false;
    if (hasSummary || hasBook) {
      availableMaterialsCount += 1;
    }

    const focusItem: MaterialCatalogFocus = {
      slug: node.slug,
      focusKey: node.focusKey,
      orderIndex: node.orderIndex,
      especialidade: node.especialidade,
      tema: node.tema,
      foco: node.foco,
      subfocos: node.subfocos,
      materialId: meta?.materialId ?? null,
      title: meta?.title ?? node.foco,
      hasSummary,
      hasBook,
      lastUpdatedYear: meta?.lastUpdatedYear ?? null,
      guidelineBadge: meta?.guidelineBadge ?? null,
      flashcardCount: 0,
      prevSlug: node.prevSlug,
      nextSlug: node.nextSlug
    };

    let themesForSpec = specialtyMap.get(node.especialidade);
    if (!themesForSpec) {
      themesForSpec = new Map<string, MaterialCatalogFocus[]>();
      specialtyMap.set(node.especialidade, themesForSpec);
    }

    const focosList = themesForSpec.get(node.tema) ?? [];
    focosList.push(focusItem);
    themesForSpec.set(node.tema, focosList);
  }

  const specialties: MaterialCatalogSpecialty[] = [];
  let totalThemes = 0;

  for (const [especialidade, themesMap] of specialtyMap.entries()) {
    const temas: MaterialCatalogTheme[] = [];
    let specAvailable = 0;
    let specFoci = 0;

    for (const [tema, focos] of themesMap.entries()) {
      const themeAvailable = focos.filter((f) => f.hasSummary || f.hasBook).length;
      specAvailable += themeAvailable;
      specFoci += focos.length;
      temas.push({
        slug: `${toSlugSegment(especialidade)}--${toSlugSegment(tema)}`,
        especialidade,
        tema,
        focos,
        availableCount: themeAvailable
      });
    }

    totalThemes += temas.length;
    specialties.push({
      slug: toSlugSegment(especialidade),
      especialidade,
      temas,
      totalTemas: temas.length,
      totalFocos: specFoci,
      availableCount: specAvailable
    });
  }

  return {
    specialties,
    totalSpecialties: specialties.length,
    totalThemes,
    totalFoci: flat.length,
    availableMaterialsCount
  };
}

function toNeighbor(node: CanonicalFocusNode | undefined): MaterialFocusNeighbor | null {
  if (!node) return null;
  return {
    slug: node.slug,
    focusKey: node.focusKey,
    especialidade: node.especialidade,
    tema: node.tema,
    foco: node.foco
  };
}

function parseInlineBlocks(raw: unknown): MaterialInlineBlock[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is MaterialInlineBlock => {
    if (!item || typeof item !== 'object') return false;
    const rec = item as Record<string, unknown>;
    return (
      typeof rec.id === 'string' &&
      typeof rec.sectionId === 'string' &&
      (rec.type === 'questions' || rec.type === 'flashcards')
    );
  });
}

const DETAIL_CACHE_TTL_MS = 120_000;
const detailTtlCache = new Map<string, { expiresAt: number; value: MaterialDetailPayload | null }>();

async function loadMaterialDetailBySlugUncached(slug: string): Promise<MaterialDetailPayload | null> {
  const index = getCanonicalTaxonomyIndex();
  const node = index.bySlug.get(slug) ?? index.byFocusKey.get(slug) ?? null;

  if (!node) {
    return null;
  }

  const prevFocus = node.prevSlug ? toNeighbor(index.bySlug.get(node.prevSlug)) : null;
  const nextFocus = node.nextSlug ? toNeighbor(index.bySlug.get(node.nextSlug)) : null;

  // 1. Tenta carregar do Supabase (SSOT via service_role — rota protegida por verifyStudentSession + paywall + watermark)
  try {
    const supabase = getSupabaseAdmin();
    const safeFocus = sanitizePostgrestTerm(node.foco);
    const orFilters = [`slug.eq.${node.slug}`, `focus_key.eq.${node.focusKey}`];
    if (safeFocus) {
      orFilters.push(`focus.eq."${safeFocus}"`);
    }

    const { data } = await supabase
      .from('study_materials')
      .select(
        'id, slug, focus_key, title, specialty, theme, focus, read_time_minutes, last_updated_year, guideline_badge, markdown_content, summary_markdown, book_markdown, key_points, inline_blocks, linked_question_ids, recurrence_stats, has_summary, has_book'
      )
      .eq('status', 'published')
      .or(orFilters.join(','))
      .limit(1)
      .maybeSingle();

    if (data) {
      const row = data as unknown as RemoteMaterialDetailRow;
      const summaryMarkdown = (row.summary_markdown ?? row.markdown_content ?? '').trim() || null;
      const bookMarkdown = (row.book_markdown ?? '').trim() || null;

      const fallbackRecurrence =
        row.recurrence_stats && typeof row.recurrence_stats === 'object'
          ? (row.recurrence_stats as Record<string, unknown>)
          : null;
      const certifiedRecurrence = await getFocusRecurrenceForMaterial(
        node.slug,
        'ALL',
        fallbackRecurrence
      ).catch(() => null);

      return {
        focus: {
          slug: node.slug,
          focusKey: node.focusKey,
          orderIndex: node.orderIndex,
          especialidade: node.especialidade,
          tema: node.tema,
          foco: node.foco,
          subfocos: node.subfocos,
          materialId: row.id,
          title: row.title || node.foco,
          hasSummary: Boolean(summaryMarkdown),
          hasBook: Boolean(bookMarkdown),
          lastUpdatedYear: row.last_updated_year ?? null,
          guidelineBadge: row.guideline_badge ?? null,
          flashcardCount: 0,
          prevSlug: node.prevSlug,
          nextSlug: node.nextSlug
        },
        prevFocus,
        nextFocus,
        summaryMarkdown,
        bookMarkdown,
        keyPoints: Array.isArray(row.key_points)
          ? row.key_points.filter((k): k is string => typeof k === 'string')
          : [],
        inlineBlocks: parseInlineBlocks(row.inline_blocks),
        linkedQuestionIds: Array.isArray(row.linked_question_ids) ? row.linked_question_ids : [],
        recurrenceStats: certifiedRecurrence
          ? (certifiedRecurrence as unknown as Record<string, unknown>)
          : fallbackRecurrence,
        readTimeMinutes: row.read_time_minutes ?? null,
        source: 'supabase'
      };
    }
  } catch {
    // Fallback controlado para acervo legado local
  }

  // 2. Fallback para os 11 materiais legados enquanto não migrados para o banco
  const legacyMatch = INITIAL_STUDY_MATERIALS.find((item) => {
    const resolved = resolveCanonicalFocusNode({
      specialty: item.specialty,
      theme: item.theme,
      focus: item.focus
    });
    return resolved?.focusKey === node.focusKey;
  });

  if (legacyMatch) {
    const summaryMarkdown = legacyMatch.markdownContent?.trim() || null;
    const certifiedRecurrence = await getFocusRecurrenceForMaterial(node.slug).catch(() => null);
    return {
      focus: {
        slug: node.slug,
        focusKey: node.focusKey,
        orderIndex: node.orderIndex,
        especialidade: node.especialidade,
        tema: node.tema,
        foco: node.foco,
        subfocos: node.subfocos,
        materialId: legacyMatch.id,
        title: legacyMatch.title,
        hasSummary: Boolean(summaryMarkdown),
        hasBook: false,
        lastUpdatedYear: legacyMatch.lastUpdatedYear ?? null,
        guidelineBadge: legacyMatch.guidelineBadge ?? null,
        flashcardCount: 0,
        prevSlug: node.prevSlug,
        nextSlug: node.nextSlug
      },
      prevFocus,
      nextFocus,
      summaryMarkdown,
      bookMarkdown: null,
      keyPoints: legacyMatch.keyPoints ?? [],
      inlineBlocks: [],
      linkedQuestionIds: [],
      recurrenceStats: certifiedRecurrence
        ? (certifiedRecurrence as unknown as Record<string, unknown>)
        : null,
      readTimeMinutes: legacyMatch.readTimeMinutes ?? null,
      source: 'legacy'
    };
  }

  // 3. Foco oficial ainda sem material produzido (estado limpo, zero 404 falso)
  const certifiedRecurrence = await getFocusRecurrenceForMaterial(node.slug).catch(() => null);
  return {
    focus: {
      slug: node.slug,
      focusKey: node.focusKey,
      orderIndex: node.orderIndex,
      especialidade: node.especialidade,
      tema: node.tema,
      foco: node.foco,
      subfocos: node.subfocos,
      materialId: null,
      title: node.foco,
      hasSummary: false,
      hasBook: false,
      lastUpdatedYear: null,
      guidelineBadge: null,
      flashcardCount: 0,
      prevSlug: node.prevSlug,
      nextSlug: node.nextSlug
    },
    prevFocus,
    nextFocus,
    summaryMarkdown: null,
    bookMarkdown: null,
    keyPoints: [],
    inlineBlocks: [],
    linkedQuestionIds: [],
    recurrenceStats: certifiedRecurrence
      ? (certifiedRecurrence as unknown as Record<string, unknown>)
      : null,
    readTimeMinutes: null,
    source: 'empty'
  };
}

export const getMaterialDetailBySlug = cache(async (slug: string): Promise<MaterialDetailPayload | null> => {
  const now = Date.now();
  const cached = detailTtlCache.get(slug);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const value = await loadMaterialDetailBySlugUncached(slug);
  if (value) {
    detailTtlCache.set(slug, { expiresAt: now + DETAIL_CACHE_TTL_MS, value });
  }
  return value;
});
