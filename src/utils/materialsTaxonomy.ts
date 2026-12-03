import hierarquiaJson from '@/data/hierarquiaCompletaFiltros.json';
import { buildFocusKey } from '@/utils/studyScheduleStorage';

interface RawSubfocoEntry {
  subfoco?: string;
}

interface RawFocoEntry {
  foco: string;
  subfocos?: Array<string | RawSubfocoEntry>;
}

interface RawTemaEntry {
  tema: string;
  focos?: RawFocoEntry[];
}

interface RawEspecialidadeEntry {
  especialidade: string;
  temas?: RawTemaEntry[];
}

interface TaxonomyHierarchyFile {
  hierarquia_padrao?: RawEspecialidadeEntry[];
}

export interface CanonicalFocusNode {
  slug: string;
  focusKey: string;
  orderIndex: number;
  especialidade: string;
  tema: string;
  foco: string;
  subfocos: string[];
  prevSlug: string | null;
  nextSlug: string | null;
}

export interface CanonicalTaxonomyIndex {
  flat: CanonicalFocusNode[];
  bySlug: Map<string, CanonicalFocusNode>;
  byFocusKey: Map<string, CanonicalFocusNode>;
  byNormalizedFocus: Map<string, CanonicalFocusNode>;
}

export function toSlugSegment(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function normalizeTaxonomyLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMaterialSlug(especialidade: string, tema: string, foco: string): string {
  return `${toSlugSegment(especialidade)}--${toSlugSegment(tema)}--${toSlugSegment(foco)}`;
}

let cachedIndex: CanonicalTaxonomyIndex | null = null;

export function getCanonicalTaxonomyIndex(): CanonicalTaxonomyIndex {
  if (cachedIndex) return cachedIndex;

  const raw = hierarquiaJson as unknown as TaxonomyHierarchyFile;
  const hierarchy = raw.hierarquia_padrao ?? [];
  const flat: CanonicalFocusNode[] = [];

  let orderIndex = 0;
  for (const esp of hierarchy) {
    for (const temaEntry of esp.temas ?? []) {
      for (const focoEntry of temaEntry.focos ?? []) {
        const subfocos = (focoEntry.subfocos ?? [])
          .map((sf) => (typeof sf === 'string' ? sf : sf.subfoco ?? ''))
          .filter(Boolean);

        flat.push({
          slug: buildMaterialSlug(esp.especialidade, temaEntry.tema, focoEntry.foco),
          focusKey: buildFocusKey(esp.especialidade, temaEntry.tema, focoEntry.foco),
          orderIndex,
          especialidade: esp.especialidade,
          tema: temaEntry.tema,
          foco: focoEntry.foco,
          subfocos,
          prevSlug: null,
          nextSlug: null
        });
        orderIndex += 1;
      }
    }
  }

  for (let i = 0; i < flat.length; i += 1) {
    flat[i].prevSlug = i > 0 ? flat[i - 1].slug : null;
    flat[i].nextSlug = i < flat.length - 1 ? flat[i + 1].slug : null;
  }

  const bySlug = new Map<string, CanonicalFocusNode>();
  const byFocusKey = new Map<string, CanonicalFocusNode>();
  const byNormalizedFocus = new Map<string, CanonicalFocusNode>();

  for (const node of flat) {
    bySlug.set(node.slug, node);
    byFocusKey.set(node.focusKey, node);
    const normFocus = normalizeTaxonomyLabel(node.foco);
    if (!byNormalizedFocus.has(normFocus)) {
      byNormalizedFocus.set(normFocus, node);
    }
  }

  cachedIndex = { flat, bySlug, byFocusKey, byNormalizedFocus };
  return cachedIndex;
}

export function resolveCanonicalFocusNode(candidate: {
  slug?: string | null;
  focusKey?: string | null;
  specialty: string;
  theme: string;
  focus: string;
}): CanonicalFocusNode | null {
  const index = getCanonicalTaxonomyIndex();

  if (candidate.slug && index.bySlug.has(candidate.slug)) {
    return index.bySlug.get(candidate.slug) ?? null;
  }

  if (candidate.focusKey && index.byFocusKey.has(candidate.focusKey)) {
    return index.byFocusKey.get(candidate.focusKey) ?? null;
  }

  const directKey = buildFocusKey(candidate.specialty, candidate.theme, candidate.focus);
  if (index.byFocusKey.has(directKey)) {
    return index.byFocusKey.get(directKey) ?? null;
  }

  // Compatibilidade com registros legados que usavam "Ginecologia e Obstetrícia"
  if (normalizeTaxonomyLabel(candidate.specialty) === 'ginecologia e obstetricia') {
    for (const splitSpec of ['Ginecologia', 'Obstetrícia']) {
      const splitKey = buildFocusKey(splitSpec, candidate.theme, candidate.focus);
      if (index.byFocusKey.has(splitKey)) {
        return index.byFocusKey.get(splitKey) ?? null;
      }
    }
  }

  return index.byNormalizedFocus.get(normalizeTaxonomyLabel(candidate.focus)) ?? null;
}
