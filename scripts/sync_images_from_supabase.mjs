#!/usr/bin/env node
/**
 * Sincronização Inicial de Imagens: Supabase -> Localhost (SQLite + JSON)
 * Espelha 100% das questões com imagens das tabelas canônicas e legada do Supabase
 * e inicializa todas com status = 'pendente' para triagem manual.
 *
 * Uso:
 *   node scripts/sync_images_from_supabase.mjs [--reset-pending]
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';

const RESET_PENDING = process.argv.includes('--reset-pending');

const env = {};
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const idx = t.indexOf('=');
    if (idx > 0) env[t.slice(0, idx).trim()] = t.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('❌ NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes no .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const STATE_JSON_PATH = path.resolve('data/supabase_tables/image_triage_state.json');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 10000;');
db.exec('PRAGMA synchronous = NORMAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS image_triage_questions (
    source_table TEXT NOT NULL,
    question_id TEXT NOT NULL,
    code TEXT,
    institution TEXT,
    banca TEXT,
    year INTEGER,
    especialidade TEXT,
    tema TEXT,
    foco TEXT,
    subfoco TEXT,
    difficulty TEXT,
    type TEXT,
    is_anulada INTEGER DEFAULT 0,
    statement TEXT,
    options TEXT,
    correct_answer TEXT,
    commentary_tier TEXT,
    images TEXT NOT NULL DEFAULT '[]',
    synced_at TEXT NOT NULL,
    PRIMARY KEY (source_table, question_id)
  );

  CREATE INDEX IF NOT EXISTS idx_itq_code ON image_triage_questions(code);
  CREATE INDEX IF NOT EXISTS idx_itq_spec ON image_triage_questions(especialidade);
  CREATE INDEX IF NOT EXISTS idx_itq_year ON image_triage_questions(year);

  CREATE TABLE IF NOT EXISTS image_triage_items (
    source_table TEXT NOT NULL,
    question_id TEXT NOT NULL,
    code TEXT,
    status TEXT NOT NULL DEFAULT 'pendente',
    original_images TEXT NOT NULL DEFAULT '[]',
    approved_images TEXT NOT NULL DEFAULT '[]',
    notes TEXT DEFAULT '',
    reviewed_at TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (source_table, question_id)
  );

  CREATE INDEX IF NOT EXISTS idx_iti_status ON image_triage_items(status);
  CREATE INDEX IF NOT EXISTS idx_iti_qid ON image_triage_items(question_id);
`);

const TARGET_TABLES = [
  { name: 'questions_direto', select: 'id,code,institution,banca,year,especialidade,tema,foco,subfoco,difficulty,type,is_anulada,statement,options,correct_answer,commentary_tier,images' },
  { name: 'questions_rplus', select: 'id,code,institution,banca,year,especialidade,tema,foco,subfoco,difficulty,type,is_anulada,statement,options,correct_answer,commentary_tier,images' },
  { name: 'questions_revalida', select: 'id,code,institution,banca,year,especialidade,tema,foco,subfoco,difficulty,type,is_anulada,statement,options,correct_answer,commentary_tier,images' },
  { name: 'questions_titulo', select: 'id,code,institution,banca,year,especialidade,tema,foco,subfoco,difficulty,type,is_anulada,statement,options,correct_answer,commentary_tier,images' },
  { name: 'questions', select: 'id,code,institution,banca,year,especialidade,tema,foco,subfoco,difficulty,type,is_anulada,statement,options,correct_answer,images' }
];

function normalizeImages(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter(u => typeof u === 'string' && u.trim().length > 0);
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(u => typeof u === 'string' && u.trim().length > 0) : [];
    } catch {
      return raw.trim() ? [raw.trim()] : [];
    }
  }
  return [];
}

async function fetchTableWithImages(tableCfg) {
  const matchedIds = [];
  let lastId = null;
  const scanSize = 1000;

  while (true) {
    let q = supabase
      .from(tableCfg.name)
      .select('id,images')
      .order('id', { ascending: true })
      .limit(scanSize);

    if (lastId) q = q.gt('id', lastId);

    const { data, error } = await q;
    if (error) {
      throw new Error(`Erro ao varrer IDs de ${tableCfg.name}: ${error.message}`);
    }
    if (!data || data.length === 0) break;

    for (const r of data) {
      const imgs = normalizeImages(r.images);
      if (imgs.length > 0) {
        matchedIds.push(r.id);
      }
    }

    lastId = data[data.length - 1].id;
    if (data.length < scanSize) break;
  }

  const rows = [];
  const chunkSize = 200;
  for (let i = 0; i < matchedIds.length; i += chunkSize) {
    const chunk = matchedIds.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from(tableCfg.name)
      .select(tableCfg.select)
      .in('id', chunk);

    if (error) {
      throw new Error(`Erro ao buscar detalhes de ${tableCfg.name}: ${error.message}`);
    }
    for (const r of data || []) {
      const imgs = normalizeImages(r.images);
      if (imgs.length > 0) {
        rows.push({ ...r, images: imgs });
      }
    }
  }

  return rows;
}

async function main() {
  const now = new Date().toISOString();
  console.log('🔄 Iniciando sincronização de imagens Supabase -> Localhost...');
  if (RESET_PENDING) {
    console.log('⚠️  Modo --reset-pending ativo: todas as imagens serão classificadas como "pendente".');
  }

  const upsertQuestion = db.prepare(`
    INSERT INTO image_triage_questions (
      source_table, question_id, code, institution, banca, year, especialidade, tema, foco, subfoco,
      difficulty, type, is_anulada, statement, options, correct_answer, commentary_tier, images, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(source_table, question_id) DO UPDATE SET
      code = excluded.code,
      institution = excluded.institution,
      banca = excluded.banca,
      year = excluded.year,
      especialidade = excluded.especialidade,
      tema = excluded.tema,
      foco = excluded.foco,
      subfoco = excluded.subfoco,
      difficulty = excluded.difficulty,
      type = excluded.type,
      is_anulada = excluded.is_anulada,
      statement = excluded.statement,
      options = excluded.options,
      correct_answer = excluded.correct_answer,
      commentary_tier = excluded.commentary_tier,
      images = excluded.images,
      synced_at = excluded.synced_at
  `);

  const upsertTriage = RESET_PENDING
    ? db.prepare(`
        INSERT INTO image_triage_items (
          source_table, question_id, code, status, original_images, approved_images, notes, reviewed_at, updated_at
        ) VALUES (?, ?, ?, 'pendente', ?, '[]', '', NULL, ?)
        ON CONFLICT(source_table, question_id) DO UPDATE SET
          code = excluded.code,
          status = 'pendente',
          original_images = excluded.original_images,
          approved_images = '[]',
          reviewed_at = NULL,
          updated_at = excluded.updated_at
      `)
    : db.prepare(`
        INSERT INTO image_triage_items (
          source_table, question_id, code, status, original_images, approved_images, notes, reviewed_at, updated_at
        ) VALUES (?, ?, ?, 'pendente', ?, '[]', '', NULL, ?)
        ON CONFLICT(source_table, question_id) DO UPDATE SET
          code = excluded.code,
          original_images = CASE
            WHEN image_triage_items.status = 'pendente' THEN excluded.original_images
            ELSE image_triage_items.original_images
          END,
          updated_at = excluded.updated_at
      `);

  const summary = {};
  const allTriageForRemote = [];

  if (RESET_PENDING) {
    db.exec('DELETE FROM image_triage_questions');
    db.exec('DELETE FROM image_triage_items');
  }

  for (const tbl of TARGET_TABLES) {
    const rows = await fetchTableWithImages(tbl);
    summary[tbl.name] = rows.length;
    console.log(`  📥 ${tbl.name}: ${rows.length} questões com imagem`);

    db.exec('BEGIN TRANSACTION');
    try {
      for (const r of rows) {
        const imgsJson = JSON.stringify(r.images);
        const optsJson = JSON.stringify(r.options || []);
        upsertQuestion.run(
          tbl.name,
          String(r.id),
          r.code || null,
          r.institution || null,
          r.banca || null,
          r.year ? Number(r.year) : null,
          r.especialidade || null,
          r.tema || null,
          r.foco || null,
          r.subfoco || null,
          r.difficulty || null,
          r.type || null,
          r.is_anulada ? 1 : 0,
          r.statement || '',
          optsJson,
          r.correct_answer || null,
          r.commentary_tier || null,
          imgsJson,
          now
        );
        upsertTriage.run(tbl.name, String(r.id), r.code || null, imgsJson, now);
        allTriageForRemote.push({
          source_table: tbl.name,
          question_id: String(r.id),
          code: r.code || null,
          status: 'pendente',
          original_images: r.images,
          approved_images: [],
          updated_at: now
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  // Exporta JSON de respaldo local
  const items = db.prepare('SELECT * FROM image_triage_items').all();
  const counts = { pendente: 0, aprovada: 0, para_correcao: 0 };
  for (const it of items) {
    if (counts[it.status] !== undefined) counts[it.status]++;
  }

  fs.writeFileSync(
    STATE_JSON_PATH,
    JSON.stringify({ updated_at: now, summary_by_table: summary, counts }, null, 2),
    'utf8'
  );

  console.log('\n✅ Espelho local atualizado em supabase_tables.db:');
  console.table(summary);
  console.log('📊 Status de triagem local:', counts);

  // Tenta sincronizar tabela public.image_triage no Supabase se já estiver criada
  const { error: probeErr } = await supabase.from('image_triage').select('question_id').limit(1);
  if (probeErr) {
    console.log('\n⚠️  Tabela public.image_triage ainda não existe no Supabase remoto:');
    console.log('   Motivo:', probeErr.message);
    console.log('   👉 Aplique a migration supabase/migrations/20261127213647_create_image_triage_table.sql no Supabase (ex: npx supabase login && npx supabase db push --remote=ezluharxlmlqhdkqrjbz --yes)');
  } else {
    console.log('\n☁️  Sincronizando registros com public.image_triage no Supabase...');
    let pushed = 0;
    const batchSize = 500;
    for (let i = 0; i < allTriageForRemote.length; i += batchSize) {
      const chunk = allTriageForRemote.slice(i, i + batchSize);
      const { error } = await supabase
        .from('image_triage')
        .upsert(chunk, { onConflict: 'source_table,question_id', ignoreDuplicates: !RESET_PENDING });
      if (error) {
        console.error(`  ❌ Erro no lote ${i}: ${error.message}`);
        break;
      }
      pushed += chunk.length;
    }
    console.log(`✅ ${pushed} registros sincronizados em public.image_triage.`);
  }
}

main().catch(err => {
  console.error('❌ Falha na sincronização:', err);
  process.exit(1);
});
