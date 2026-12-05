import hierarquiaJson from '@/data/hierarquiaCompletaFiltros.json';
import type {
  TaxonomyLevel,
  TaxonomyLevelName,
  TaxonomyNodeRecord
} from '@/types/recurrenceMap';
import { buildMaterialSlug, toSlugSegment } from '@/utils/materialsTaxonomy';

interface RawSubfocoEntry {
  subfoco?: string;
  sub_subfocos?: Array<string | { sub_subfoco?: string }>;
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

export interface RawTaxonomyHierarchy {
  metadata?: {
    version?: string;
  };
  hierarquia_padrao?: RawEspecialidadeEntry[];
}

export interface BuiltTaxonomyResult {
  version: string;
  nodes: TaxonomyNodeRecord[];
  countsByLevel: Record<TaxonomyLevel, number>;
}

export interface TaxonomyNodeDbRow {
  node_key: string;
  level: TaxonomyLevel;
  level_name: TaxonomyLevelName;
  parent_key: string | null;
  especialidade: string;
  tema: string | null;
  foco: string | null;
  subfoco: string | null;
  sub_subfoco: string | null;
  label: string;
  slug: string;
  material_slug: string | null;
  order_index: number;
  taxonomy_version: string;
  is_active: boolean;
}

export function buildTaxonomyNodeKey(level: TaxonomyLevel, segments: string[]): string {
  const slugPath = segments.map((segment) => toSlugSegment(segment)).join('--');
  return `l${level}::${slugPath}`;
}

export function buildCanonicalTaxonomyNodes(
  rawInput: RawTaxonomyHierarchy = hierarquiaJson as unknown as RawTaxonomyHierarchy
): BuiltTaxonomyResult {
  const version = rawInput.metadata?.version?.trim() || '3.0.0';
  const hierarchy = rawInput.hierarquia_padrao ?? [];
  const nodes: TaxonomyNodeRecord[] = [];
  const seenKeys = new Set<string>();
  const countsByLevel: Record<TaxonomyLevel, number> = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0
  };

  let order1 = 0;
  let order2 = 0;
  let order3 = 0;
  let order4 = 0;
  let order5 = 0;

  const pushNode = (node: TaxonomyNodeRecord): void => {
    if (seenKeys.has(node.nodeKey)) {
      throw new Error(`Duplicate taxonomy nodeKey detected: ${node.nodeKey}`);
    }
    seenKeys.add(node.nodeKey);
    countsByLevel[node.level] += 1;
    nodes.push(node);
  };

  for (const espEntry of hierarchy) {
    const esp = espEntry.especialidade.trim();
    const key1 = buildTaxonomyNodeKey(1, [esp]);
    pushNode({
      nodeKey: key1,
      level: 1,
      levelName: 'especialidade',
      parentKey: null,
      especialidade: esp,
      tema: null,
      foco: null,
      subfoco: null,
      subSubfoco: null,
      label: esp,
      slug: toSlugSegment(esp),
      materialSlug: null,
      orderIndex: order1++,
      taxonomyVersion: version,
      isActive: true
    });

    for (const temaEntry of espEntry.temas ?? []) {
      const tema = temaEntry.tema.trim();
      const key2 = buildTaxonomyNodeKey(2, [esp, tema]);
      pushNode({
        nodeKey: key2,
        level: 2,
        levelName: 'tema',
        parentKey: key1,
        especialidade: esp,
        tema,
        foco: null,
        subfoco: null,
        subSubfoco: null,
        label: tema,
        slug: toSlugSegment(tema),
        materialSlug: null,
        orderIndex: order2++,
        taxonomyVersion: version,
        isActive: true
      });

      for (const focoEntry of temaEntry.focos ?? []) {
        const foco = focoEntry.foco.trim();
        const key3 = buildTaxonomyNodeKey(3, [esp, tema, foco]);
        pushNode({
          nodeKey: key3,
          level: 3,
          levelName: 'foco',
          parentKey: key2,
          especialidade: esp,
          tema,
          foco,
          subfoco: null,
          subSubfoco: null,
          label: foco,
          slug: toSlugSegment(foco),
          materialSlug: buildMaterialSlug(esp, tema, foco),
          orderIndex: order3++,
          taxonomyVersion: version,
          isActive: true
        });

        for (const sfEntry of focoEntry.subfocos ?? []) {
          const subfoco = (typeof sfEntry === 'string' ? sfEntry : sfEntry.subfoco ?? '').trim();
          if (!subfoco) continue;
          const key4 = buildTaxonomyNodeKey(4, [esp, tema, foco, subfoco]);
          pushNode({
            nodeKey: key4,
            level: 4,
            levelName: 'subfoco',
            parentKey: key3,
            especialidade: esp,
            tema,
            foco,
            subfoco,
            subSubfoco: null,
            label: subfoco,
            slug: toSlugSegment(subfoco),
            materialSlug: null,
            orderIndex: order4++,
            taxonomyVersion: version,
            isActive: true
          });

          const rawSubSub = typeof sfEntry === 'string' ? [] : sfEntry.sub_subfocos ?? [];
          for (const ssfEntry of rawSubSub) {
            const subSubfoco = (
              typeof ssfEntry === 'string' ? ssfEntry : ssfEntry.sub_subfoco ?? ''
            ).trim();
            if (!subSubfoco) continue;
            const key5 = buildTaxonomyNodeKey(5, [esp, tema, foco, subfoco, subSubfoco]);
            pushNode({
              nodeKey: key5,
              level: 5,
              levelName: 'sub_subfoco',
              parentKey: key4,
              especialidade: esp,
              tema,
              foco,
              subfoco,
              subSubfoco,
              label: subSubfoco,
              slug: toSlugSegment(subSubfoco),
              materialSlug: null,
              orderIndex: order5++,
              taxonomyVersion: version,
              isActive: true
            });
          }
        }
      }
    }
  }

  return { version, nodes, countsByLevel };
}

export function toTaxonomyNodeDbRow(node: TaxonomyNodeRecord): TaxonomyNodeDbRow {
  return {
    node_key: node.nodeKey,
    level: node.level,
    level_name: node.levelName,
    parent_key: node.parentKey,
    especialidade: node.especialidade,
    tema: node.tema,
    foco: node.foco,
    subfoco: node.subfoco,
    sub_subfoco: node.subSubfoco,
    label: node.label,
    slug: node.slug,
    material_slug: node.materialSlug,
    order_index: node.orderIndex,
    taxonomy_version: node.taxonomyVersion,
    is_active: node.isActive
  };
}
