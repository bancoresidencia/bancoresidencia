#!/usr/bin/env node
/**
 * seed_taxonomy_nodes.mjs
 * Popula a tabela public.taxonomy_nodes no Supabase com os 5 níveis canônicos
 * de src/data/hierarquiaCompletaFiltros.json (8.474 nós).
 *
 * Uso:
 *   node scripts/seed_taxonomy_nodes.mjs [--dry-run]
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocalIfNeeded() {
  if (
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
  ) {
    return;
  }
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
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function toSlugSegment(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function buildRows(rawData) {
  const version = rawData?.metadata?.version?.trim() || '3.0.0';
  const hierarchy = rawData?.hierarquia_padrao || [];
  const rows = [];
  const seen = new Set();
  const orders = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

  const pushRow = (row) => {
    if (seen.has(row.node_key)) {
      throw new Error(`Chave duplicada detectada: ${row.node_key}`);
    }
    seen.add(row.node_key);
    rows.push(row);
  };

  for (const espEntry of hierarchy) {
    const esp = espEntry.especialidade.trim();
    const s1 = toSlugSegment(esp);
    const k1 = `l1::${s1}`;
    pushRow({
      node_key: k1,
      level: 1,
      level_name: 'especialidade',
      parent_key: null,
      especialidade: esp,
      tema: null,
      foco: null,
      subfoco: null,
      sub_subfoco: null,
      label: esp,
      slug: s1,
      material_slug: null,
      order_index: orders[1]++,
      taxonomy_version: version,
      is_active: true
    });

    for (const temaEntry of espEntry.temas || []) {
      const tema = temaEntry.tema.trim();
      const s2 = toSlugSegment(tema);
      const k2 = `l2::${s1}--${s2}`;
      pushRow({
        node_key: k2,
        level: 2,
        level_name: 'tema',
        parent_key: k1,
        especialidade: esp,
        tema,
        foco: null,
        subfoco: null,
        sub_subfoco: null,
        label: tema,
        slug: s2,
        material_slug: null,
        order_index: orders[2]++,
        taxonomy_version: version,
        is_active: true
      });

      for (const focoEntry of temaEntry.focos || []) {
        const foco = focoEntry.foco.trim();
        const s3 = toSlugSegment(foco);
        const k3 = `l3::${s1}--${s2}--${s3}`;
        pushRow({
          node_key: k3,
          level: 3,
          level_name: 'foco',
          parent_key: k2,
          especialidade: esp,
          tema,
          foco,
          subfoco: null,
          sub_subfoco: null,
          label: foco,
          slug: s3,
          material_slug: `${s1}--${s2}--${s3}`,
          order_index: orders[3]++,
          taxonomy_version: version,
          is_active: true
        });

        for (const sfEntry of focoEntry.subfocos || []) {
          const subfoco = (typeof sfEntry === 'string' ? sfEntry : sfEntry.subfoco || '').trim();
          if (!subfoco) continue;
          const s4 = toSlugSegment(subfoco);
          const k4 = `l4::${s1}--${s2}--${s3}--${s4}`;
          pushRow({
            node_key: k4,
            level: 4,
            level_name: 'subfoco',
            parent_key: k3,
            especialidade: esp,
            tema,
            foco,
            subfoco,
            sub_subfoco: null,
            label: subfoco,
            slug: s4,
            material_slug: null,
            order_index: orders[4]++,
            taxonomy_version: version,
            is_active: true
          });

          const rawSubSub = typeof sfEntry === 'string' ? [] : sfEntry.sub_subfocos || [];
          for (const ssfEntry of rawSubSub) {
            const subSubfoco = (
              typeof ssfEntry === 'string' ? ssfEntry : ssfEntry.sub_subfoco || ''
            ).trim();
            if (!subSubfoco) continue;
            const s5 = toSlugSegment(subSubfoco);
            const k5 = `l5::${s1}--${s2}--${s3}--${s4}--${s5}`;
            pushRow({
              node_key: k5,
              level: 5,
              level_name: 'sub_subfoco',
              parent_key: k4,
              especialidade: esp,
              tema,
              foco,
              subfoco,
              sub_subfoco: subSubfoco,
              label: subSubfoco,
              slug: s5,
              material_slug: null,
              order_index: orders[5]++,
              taxonomy_version: version,
              is_active: true
            });
          }
        }
      }
    }
  }

  return { version, rows, orders };
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  loadEnvLocalIfNeeded();

  const hierarchyPath = path.resolve(process.cwd(), 'src', 'data', 'hierarquiaCompletaFiltros.json');
  const rawData = JSON.parse(fs.readFileSync(hierarchyPath, 'utf8'));
  const { version, rows, orders } = buildRows(rawData);

  console.log(`[seed_taxonomy_nodes] Taxonomia v${version} carregada: ${rows.length} nós.`);
  console.log(
    `[seed_taxonomy_nodes] Contagens -> L1:${orders[1]} L2:${orders[2]} L3:${orders[3]} L4:${orders[4]} L5:${orders[5]}`
  );

  if (dryRun) {
    console.log('[seed_taxonomy_nodes] --dry-run ativo. Nenhuma escrita realizada.');
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error('Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY (ou SUPABASE_SERVICE_ROLE_KEY) são obrigatórias.');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false }
  });

  const BATCH_SIZE = 500;
  for (const level of [1, 2, 3, 4, 5]) {
    const levelRows = rows.filter((r) => r.level === level);
    for (let i = 0; i < levelRows.length; i += BATCH_SIZE) {
      const batch = levelRows.slice(i, i + BATCH_SIZE);
      const { error } = await supabase
        .from('taxonomy_nodes')
        .upsert(batch, { onConflict: 'node_key' });
      if (error) {
        throw new Error(`Erro no upsert L${level} (lote ${i}): ${error.message}`);
      }
    }
    console.log(`[seed_taxonomy_nodes] L${level}: ${levelRows.length} nós sincronizados.`);
  }

  const { data: existingCertified, error: snapErr } = await supabase
    .from('recurrence_snapshots')
    .select('id, run_key')
    .eq('status', 'certified')
    .limit(1);

  if (snapErr) {
    throw new Error(`Erro ao verificar recurrence_snapshots: ${snapErr.message}`);
  }

  if (!existingCertified || existingCertified.length === 0) {
    const runKey = `structural-seed-v${version}`;
    const { error: insertSnapErr } = await supabase
      .from('recurrence_snapshots')
      .upsert(
        {
          run_key: runKey,
          taxonomy_version: version,
          total_questions_scanned: 0,
          institutions_count: 0,
          status: 'certified',
          notes: 'Seed estrutural da taxonomia canônica (aguardando censo de questões)',
          certified_at: new Date().toISOString()
        },
        { onConflict: 'run_key' }
      );
    if (insertSnapErr) {
      throw new Error(`Erro ao criar snapshot estrutural: ${insertSnapErr.message}`);
    }
    console.log(`[seed_taxonomy_nodes] Snapshot estrutural certificado criado: ${runKey}`);
  }

  console.log('[seed_taxonomy_nodes] Concluído com sucesso.');
}

main().catch((err) => {
  console.error('[seed_taxonomy_nodes] FALHA:', err.message || err);
  process.exit(1);
});
