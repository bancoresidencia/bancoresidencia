#!/usr/bin/env npx tsx
/**
 * validate_produced_material.ts
 * Quality Gate Determinístico da Etapa 5: audita o pacote produzido de um Foco
 * contra seu Dossiê e, opcionalmente (--publish), promove para 'published' no Supabase.
 *
 * Uso:
 *   npx tsx scripts/validate_produced_material.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal
 *   npx tsx scripts/validate_produced_material.ts --focus-slug obstetricia--puerperio-e-lactacao--infeccao-puerperal --publish
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import type { FocusProductionDossier } from '../src/utils/focusDossierBuilder';
import {
  auditProducedMaterialPackage,
  type ProducedMaterialPackage
} from '../src/utils/materialQualityGate';

function loadEnvLocalIfNeeded(): void {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function main(): Promise<void> {
  loadEnvLocalIfNeeded();
  const args = process.argv.slice(2);
  const slugIdx = args.indexOf('--focus-slug');
  const focusSlug = slugIdx >= 0 ? args[slugIdx + 1] : '';
  const shouldPublish = args.includes('--publish');

  if (!focusSlug) {
    throw new Error('Uso obrigatório: --focus-slug <material_slug> [--publish]');
  }

  const dossierPath = path.resolve(process.cwd(), 'data', 'production_dossiers', `${focusSlug}.json`);
  const pkgPath = path.resolve(process.cwd(), 'data', 'produced_materials', `${focusSlug}.json`);

  if (!fs.existsSync(dossierPath)) {
    throw new Error(`Dossiê não encontrado: ${dossierPath}`);
  }
  if (!fs.existsSync(pkgPath)) {
    throw new Error(`Pacote produzido não encontrado: ${pkgPath}`);
  }

  const dossier = JSON.parse(fs.readFileSync(dossierPath, 'utf8')) as FocusProductionDossier;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as ProducedMaterialPackage;

  const report = auditProducedMaterialPackage(dossier, pkg);
  console.log('[quality-gate] Estatísticas:', report.stats);

  if (report.warnings.length > 0) {
    console.warn('[quality-gate] Avisos:', report.warnings);
  }

  if (!report.passed) {
    console.error('[quality-gate] REPROVADO:', report.errors);
    process.exit(1);
  }

  console.log('[quality-gate] APROVADO 100%.');

  if (!shouldPublish) return;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secretKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY são obrigatórios para --publish.');
  }
  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { persistSession: false }
  });

  const materialId = `mat-${focusSlug}`;
  const { data: existingMat } = await supabase
    .from('study_materials')
    .select('id')
    .eq('slug', focusSlug)
    .maybeSingle();

  const targetMaterialId = existingMat?.id ? String(existingMat.id) : materialId;

  const { error: matErr } = await supabase.from('study_materials').upsert(
    {
      id: targetMaterialId,
      slug: focusSlug,
      focus_key: pkg.focusKey,
      title: dossier.foco,
      specialty: dossier.especialidade,
      theme: dossier.tema,
      focus: dossier.foco,
      markdown_content: pkg.summaryMarkdown,
      summary_markdown: pkg.summaryMarkdown,
      inline_blocks: pkg.inlineBlocks,
      linked_question_ids: pkg.linkedQuestionIds,
      guideline_badge: dossier.guidelines[0]
        ? `${dossier.guidelines[0].organization} (${dossier.guidelines[0].editionYear})`
        : null,
      status: 'published',
      updated_at: new Date().toISOString()
    },
    { onConflict: 'id' }
  );
  if (matErr) throw new Error(`Erro ao publicar study_materials: ${matErr.message}`);

  for (const sub of pkg.submaterials) {
    const { error: subErr } = await supabase.from('study_submaterials').upsert(
      {
        material_id: targetMaterialId,
        focus_key: pkg.focusKey,
        node_key: sub.nodeKey,
        chapter_order: sub.chapterOrder,
        title: sub.title,
        markdown_content: sub.markdownContent,
        heat_score: sub.heatScore,
        inline_questions: sub.inlineBlock,
        guideline_ids: sub.guidelineIds,
        status: 'published',
        updated_at: new Date().toISOString()
      },
      { onConflict: 'focus_key,node_key' }
    );
    if (subErr) throw new Error(`Erro ao publicar study_submaterials: ${subErr.message}`);
  }

  // Substitui flashcards oficiais anteriores do foco para evitar duplicatas
  await supabase.from('official_flashcards').delete().eq('focus_key', pkg.focusKey);

  if (pkg.flashcards.length > 0) {
    const { error: fcErr } = await supabase.from('official_flashcards').insert(
      pkg.flashcards.map((fc) => ({
        node_key: fc.nodeKey,
        focus_key: fc.focusKey,
        especialidade: fc.especialidade,
        tema: fc.tema,
        foco: fc.foco,
        subfoco: fc.subfoco,
        sub_subfoco: fc.subSubfoco,
        front: fc.front,
        back: fc.back,
        commentary: fc.commentary,
        priority: fc.priority,
        guideline_ref: fc.guidelineRef,
        source_question_ids: fc.sourceQuestionIds,
        status: 'published'
      }))
    );
    if (fcErr) throw new Error(`Erro ao publicar official_flashcards: ${fcErr.message}`);
  }

  console.log(
    `[quality-gate] Publicado no Supabase: study_materials (${targetMaterialId}), ` +
      `${pkg.submaterials.length} submateriais e ${pkg.flashcards.length} flashcards.`
  );
}

main().catch((err) => {
  console.error('[quality-gate] FALHA:', err?.message || err);
  process.exit(1);
});
