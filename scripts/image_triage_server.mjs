#!/usr/bin/env node
/**
 * Localhost Altamente Responsivo de Triagem, Correção e Homologação de Imagens
 * Porta padrão: 3338 (http://localhost:3338)
 *
 * Funcionalidades:
 * - Aba Pendentes / Aprovadas / Para Correção com contadores em tempo real
 * - Aprovada: mantém no Supabase e libera para a esteira de produção de comentários
 * - Para Correção: remove do Supabase e envia para a aba & arquivos locais "Para Correção"
 * - Upload (Drag & Drop / Arquivo / Ctrl+V) -> conversão automática para WebP via sharp
 * - Botão "Enviar para o Supabase e Homologar" -> upload no Storage, vínculo na questão e promoção para Aprovada
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const PORT = process.env.TRIAGE_PORT ? parseInt(process.env.TRIAGE_PORT, 10) : 3338;
const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const CORRECAO_DIR = path.resolve('data/images_para_correcao');
const UPLOADS_DIR = path.join(CORRECAO_DIR, 'uploads');
const WEB_CANDIDATES_DIR = path.join(CORRECAO_DIR, 'web_candidates');
const WEB_CANDIDATES_JSON = path.join(CORRECAO_DIR, 'web_candidates.json');
const OPTION_ISSUES_JSON = path.join(CORRECAO_DIR, 'option_image_issues.json');
const OPTION_CANDIDATES_JSON = path.join(CORRECAO_DIR, 'option_candidates.json');
const OPTION_CANDIDATES_DIR = path.join(CORRECAO_DIR, 'option_candidates');
const OPTION_UPLOADS_DIR = path.join(CORRECAO_DIR, 'option_uploads');
const MANIFEST_PATH = path.join(CORRECAO_DIR, 'manifest.json');
const STATE_JSON_PATH = path.resolve('data/supabase_tables/image_triage_state.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(WEB_CANDIDATES_DIR, { recursive: true });
fs.mkdirSync(OPTION_CANDIDATES_DIR, { recursive: true });
fs.mkdirSync(OPTION_UPLOADS_DIR, { recursive: true });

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
  console.error('❌ Credenciais do Supabase ausentes em .env.local');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

if (!fs.existsSync(DB_PATH)) {
  console.error('❌ Banco local não encontrado:', DB_PATH);
  process.exit(1);
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 10000;');

const UNDO_HISTORY = [];

function snapshotItemState(source_table, question_id) {
  const qRow = db.prepare('SELECT images, code FROM image_triage_questions WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  const iRow = db.prepare('SELECT status, original_images, approved_images, notes, reviewed_at FROM image_triage_items WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!qRow || !iRow) return null;
  return {
    source_table,
    question_id,
    code: qRow.code || null,
    prev_images: parseJsonSafe(qRow.images, []),
    prev_status: iRow.status,
    prev_original_images: parseJsonSafe(iRow.original_images, []),
    prev_approved_images: parseJsonSafe(iRow.approved_images, []),
    prev_notes: iRow.notes || '',
    prev_reviewed_at: iRow.reviewed_at || null
  };
}

function pushUndoBatch(entries) {
  const valid = (entries || []).filter(Boolean);
  if (valid.length === 0) return;
  UNDO_HISTORY.push(valid);
  if (UNDO_HISTORY.length > 30) UNDO_HISTORY.shift();
}

async function handleUndo() {
  if (UNDO_HISTORY.length === 0) {
    throw new Error('Nada para desfazer');
  }
  const batch = UNDO_HISTORY.pop();
  const now = new Date().toISOString();
  const manifest = loadManifest();
  let manifestDirty = false;

  for (const snap of batch) {
    const mirrors = db.prepare('SELECT source_table FROM image_triage_items WHERE question_id = ?').all(snap.question_id);
    const tablesToRestore = mirrors.length > 0 ? mirrors.map(m => m.source_table) : [snap.source_table];

    for (const tbl of tablesToRestore) {
      const { error: dbErr } = await supabase
        .from(tbl)
        .update({ images: snap.prev_images })
        .eq('id', snap.question_id);
      if (dbErr) throw new Error(`Falha ao desfazer em ${tbl}: ${dbErr.message}`);
    }

    db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
      .run(JSON.stringify(snap.prev_images), snap.question_id);

    db.prepare(`
      UPDATE image_triage_items
      SET status = ?, original_images = ?, approved_images = ?, notes = ?, reviewed_at = ?, updated_at = ?
      WHERE question_id = ?
    `).run(
      snap.prev_status,
      JSON.stringify(snap.prev_original_images),
      JSON.stringify(snap.prev_approved_images),
      snap.prev_notes,
      snap.prev_reviewed_at,
      now,
      snap.question_id
    );

    const key = `${snap.source_table}__${snap.question_id}`;
    if (manifest.items[key]) {
      if (snap.prev_status === 'pendente') {
        delete manifest.items[key];
      } else {
        manifest.items[key].status = snap.prev_status;
      }
      manifestDirty = true;
    }

    await syncRemoteTriageRow({
      source_table: snap.source_table,
      question_id: snap.question_id,
      code: snap.code,
      status: snap.prev_status,
      original_images: snap.prev_original_images,
      approved_images: snap.prev_approved_images,
      notes: snap.prev_notes,
      reviewed_at: snap.prev_reviewed_at,
      updated_at: now
    });
  }

  if (manifestDirty) saveManifest(manifest);
  syncStateSnapshot();
  return { ok: true, restored: batch.length, remaining_undo: UNDO_HISTORY.length };
}

const LOCAL_MEDIA_DIRS = [
  path.resolve('data/imagens_medq_originais'),
  path.resolve('data/imagens_banco_geral'),
  path.resolve('data/imagens_medevo_download'),
  path.resolve('data/imagens_convertidas_webp'),
  path.resolve('data/imagens_resgatadas_gate6'),
  path.resolve('data/imagens_provaderesidencia'),
  path.resolve('data/sanar_media/webp'),
  path.resolve('data/extracted_images_webp'),
  path.resolve('public/images/questoes')
];

const ORIG_FILES_BY_QID = new Map();
const PRE_HYGIENE_BACKUP_MAP = new Map();

function buildPreHygieneIndexes() {
  const origDir = path.resolve('data/imagens_medq_originais');
  if (fs.existsSync(origDir)) {
    for (const f of fs.readdirSync(origDir)) {
      if (!/\.(webp|png|jpe?g|gif|bmp)$/i.test(f)) continue;
      const fullPath = path.join(origDir, f);
      const uuidMatch = f.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (uuidMatch) {
        const qid = uuidMatch[1].toLowerCase();
        if (!ORIG_FILES_BY_QID.has(qid)) ORIG_FILES_BY_QID.set(qid, []);
        ORIG_FILES_BY_QID.get(qid).push(fullPath);
      } else {
        const pdrMatch = f.match(/^orig_(pdr_\d+)_/i);
        if (pdrMatch) {
          const qid = pdrMatch[1];
          if (!ORIG_FILES_BY_QID.has(qid)) ORIG_FILES_BY_QID.set(qid, []);
          ORIG_FILES_BY_QID.get(qid).push(fullPath);
        }
      }
    }
  }

  try {
    const backupRows = db.prepare(`
      SELECT id, code, images
      FROM questions_curated_staging_pre_images_backup
      WHERE images IS NOT NULL AND images != '[]' AND images != ''
    `).all();
    for (const r of backupRows) {
      const imgs = parseJsonSafe(r.images, []);
      if (imgs.length === 0) continue;
      const cleanId = String(r.id)
        .replace(/^questions_expansion_(?:direto|r_plus|revalida|titulo_especialista)_/, '')
        .replace(/^questions_/, '');
      if (!PRE_HYGIENE_BACKUP_MAP.has(cleanId)) PRE_HYGIENE_BACKUP_MAP.set(cleanId, imgs);
      if (r.code && !PRE_HYGIENE_BACKUP_MAP.has(`code:${r.code}`)) {
        PRE_HYGIENE_BACKUP_MAP.set(`code:${r.code}`, imgs);
      }
    }
  } catch {
    // Tabela de backup opcional
  }
  console.log(`🕰️  Índice pré-higienização: ${ORIG_FILES_BY_QID.size} originais diretos + ${PRE_HYGIENE_BACKUP_MAP.size} chaves de backup`);
}

const LOCAL_IMAGE_INDEX = new Map();
function buildLocalImageIndex() {
  for (const dir of LOCAL_MEDIA_DIRS) {
    if (!fs.existsSync(dir)) continue;
    const walk = d => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const fullPath = path.join(d, entry.name);
        if (entry.isDirectory()) {
          walk(fullPath);
        } else if (/\.(webp|png|jpe?g|gif|bmp)$/i.test(entry.name)) {
          if (!LOCAL_IMAGE_INDEX.has(entry.name)) LOCAL_IMAGE_INDEX.set(entry.name, fullPath);
          const stripped = entry.name
            .replace(/^[0-9a-f]{8}_/i, '')
            .replace(/^questions_[a-f0-9-]{36}_/i, '')
            .replace(/^clean_/, '');
          if (stripped && !LOCAL_IMAGE_INDEX.has(stripped)) {
            LOCAL_IMAGE_INDEX.set(stripped, fullPath);
          }
          const optMatch = entry.name.match(/([A-Z0-9-]+_opt_[A-Z])\.(?:webp|png|jpe?g|gif|bmp)$/i);
          if (optMatch && !LOCAL_IMAGE_INDEX.has(optMatch[1].toUpperCase())) {
            LOCAL_IMAGE_INDEX.set(optMatch[1].toUpperCase(), fullPath);
          }
        }
      }
    };
    walk(dir);
  }
  console.log(`🗂️  Índice local de imagens carregado: ${LOCAL_IMAGE_INDEX.size} chaves`);
}
buildLocalImageIndex();
buildPreHygieneIndexes();

function resolvePreHygieneFiles(questionId, code) {
  const qidKey = String(questionId || '').toLowerCase();
  if (ORIG_FILES_BY_QID.has(qidKey)) {
    return ORIG_FILES_BY_QID.get(qidKey);
  }
  if (ORIG_FILES_BY_QID.has(String(questionId || ''))) {
    return ORIG_FILES_BY_QID.get(String(questionId || ''));
  }
  const backupUrls = PRE_HYGIENE_BACKUP_MAP.get(String(questionId || '')) || (code ? PRE_HYGIENE_BACKUP_MAP.get(`code:${code}`) : null);
  if (backupUrls && backupUrls.length > 0) {
    const resolved = backupUrls.map(u => resolveLocalImageForUrl(u)).filter(Boolean);
    if (resolved.length > 0) return resolved;
  }
  return null;
}

function resolveLocalImageForUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const cleanUrl = rawUrl.split('?')[0].trim();
  const relPublic = path.resolve('public', cleanUrl.replace(/^\/+/, ''));
  if (cleanUrl.startsWith('/') && fs.existsSync(relPublic) && fs.statSync(relPublic).isFile()) {
    return relPublic;
  }
  const baseName = path.basename(cleanUrl);
  if (LOCAL_IMAGE_INDEX.has(baseName)) return LOCAL_IMAGE_INDEX.get(baseName);
  const stripped = baseName
    .replace(/^[0-9a-f]{8}_/i, '')
    .replace(/^questions_[a-f0-9-]{36}_/i, '')
    .replace(/^clean_/, '');
  if (LOCAL_IMAGE_INDEX.has(stripped)) return LOCAL_IMAGE_INDEX.get(stripped);
  return null;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.webp') return 'image/webp';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.gif') return 'image/gif';
  return 'application/octet-stream';
}

function loadWebCandidates() {
  try {
    if (fs.existsSync(WEB_CANDIDATES_JSON)) return JSON.parse(fs.readFileSync(WEB_CANDIDATES_JSON, 'utf8')).items || {};
  } catch { }
  return {};
}

function loadOptionIssues() {
  try {
    if (fs.existsSync(OPTION_ISSUES_JSON)) return JSON.parse(fs.readFileSync(OPTION_ISSUES_JSON, 'utf8'));
  } catch { }
  return { summary: { total: 0 }, items: [] };
}

function saveOptionIssues(data) {
  data.updated_at = new Date().toISOString();
  const byStatus = {};
  const byType = {};
  for (const it of data.items || []) {
    byStatus[it.triage_status] = (byStatus[it.triage_status] || 0) + 1;
    for (const t of it.issue_types || []) byType[t] = (byType[t] || 0) + 1;
  }
  data.summary = { total: (data.items || []).length, by_triage_status: byStatus, by_issue_type: byType };
  fs.writeFileSync(OPTION_ISSUES_JSON, JSON.stringify(data, null, 2));
}

function loadOptionCandidates() {
  try {
    if (fs.existsSync(OPTION_CANDIDATES_JSON)) return JSON.parse(fs.readFileSync(OPTION_CANDIDATES_JSON, 'utf8')).items || {};
  } catch { }
  return {};
}

function loadManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch { }
  return { items: {}, updated_at: new Date().toISOString() };
}

function saveManifest(manifest) {
  manifest.updated_at = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2), 'utf8');
}

function syncStateSnapshot() {
  try {
    const rows = db.prepare('SELECT status, COUNT(*) as c FROM image_triage_items GROUP BY status').all();
    const counts = { pendente: 0, aprovada: 0, para_correcao: 0 };
    for (const r of rows) counts[r.status] = r.c;
    fs.writeFileSync(STATE_JSON_PATH, JSON.stringify({ updated_at: new Date().toISOString(), counts }, null, 2), 'utf8');
  } catch { }
}

async function syncRemoteTriageRow(payload) {
  try {
    const mirrors = db.prepare('SELECT source_table, code, original_images FROM image_triage_items WHERE question_id = ?').all(payload.question_id);
    if (mirrors.length > 0) {
      const rows = mirrors.map(m => ({
        ...payload,
        source_table: m.source_table,
        code: m.code || payload.code || null,
        original_images: payload.original_images || parseJsonSafe(m.original_images, [])
      }));
      await supabase.from('image_triage').upsert(rows, { onConflict: 'source_table,question_id' });
    } else {
      await supabase.from('image_triage').upsert(payload, { onConflict: 'source_table,question_id' });
    }
  } catch {
    // Silencioso caso haja falha transitória
  }
}

function slugify(str) {
  return String(str || 'geral')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'geral';
}

function parseJsonSafe(raw, fallback) {
  if (Array.isArray(raw)) return raw;
  try {
    return JSON.parse(raw || 'null') ?? fallback;
  } catch {
    return fallback;
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', chunk => {
      total += chunk.length;
      if (total > 25 * 1024 * 1024) {
        reject(new Error('Payload muito grande (máx 25MB)'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const str = Buffer.concat(chunks).toString('utf8');
        resolve(str ? JSON.parse(str) : {});
      } catch (e) {
        reject(new Error('JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
}

function extractOptionImages(opt, code) {
  const urls = [];
  const pushUrl = u => {
    if (!u || typeof u !== 'string') return;
    const clean = u.trim();
    if (clean && !urls.includes(clean)) urls.push(clean);
  };
  if (opt && typeof opt === 'object') {
    if (typeof opt.image === 'string') pushUrl(opt.image);
    if (typeof opt.image_url === 'string') pushUrl(opt.image_url);
    const txt = String(opt.text || '');
    const mdMatches = [...txt.matchAll(/!\[[^\]]*\]\(([^)\s]+)\)/gi)];
    for (const m of mdMatches) pushUrl(m[1]);
    const urlMatches = [...txt.matchAll(/((?:https?:\/\/|\/storage\/|\/images\/)[^\s"'<>]+?\.(?:webp|png|jpe?g|gif|bmp)(?:\?[^\s"'<>]*)?)/gi)];
    for (const m of urlMatches) pushUrl(m[1]);
  }
  const optLetter = String(opt?.letter || '').trim().toUpperCase();
  return urls.map(u => {
    let localPath = resolveLocalImageForUrl(u);
    let cacheKey = u;
    if (!localPath && code && optLetter) {
      const byCodeOpt = LOCAL_IMAGE_INDEX.get(`${String(code).trim()}_OPT_${optLetter}`.toUpperCase());
      if (byCodeOpt) {
        localPath = byCodeOpt;
        cacheKey = path.basename(byCodeOpt);
      }
    }
    let display_url = u;
    let is_blocked = false;
    if (localPath) {
      display_url = `/local-cache?url=${encodeURIComponent(cacheKey)}`;
    } else if (/medevo\.com\.br/i.test(u)) {
      display_url = '';
      is_blocked = true;
    } else if (u.startsWith('/storage/questoes/')) {
      display_url = `${SUPABASE_URL}/storage/v1/object/public/questoes/${u.slice('/storage/questoes/'.length)}`;
    }
    return { original_url: u, display_url, is_local: Boolean(localPath), is_blocked };
  });
}

function getStats() {
  const byStatus = db.prepare(`
    SELECT i.status, COUNT(*) as c
    FROM image_triage_items i
    WHERE i.source_table != 'questions'
       OR NOT EXISTS (SELECT 1 FROM image_triage_items m WHERE m.question_id = i.question_id AND m.source_table != 'questions')
    GROUP BY i.status
  `).all();
  const counts = { pendente: 0, aprovada: 0, para_correcao: 0, alt_images: 0, total: 0 };
  for (const r of byStatus) {
    counts[r.status] = r.c;
    counts.total += r.c;
  }
  const optIssues = loadOptionIssues();
  counts.alt_images = (optIssues.items || []).length;
  const byTable = db.prepare(`
    SELECT i.source_table, i.status, COUNT(*) as c
    FROM image_triage_items i
    GROUP BY i.source_table, i.status
  `).all();
  const specialties = db.prepare(`
    SELECT DISTINCT especialidade FROM image_triage_questions
    WHERE especialidade IS NOT NULL AND especialidade != ''
    ORDER BY especialidade ASC
  `).all().map(r => r.especialidade);
  const tables = db.prepare(`
    SELECT DISTINCT source_table FROM image_triage_questions ORDER BY source_table ASC
  `).all().map(r => r.source_table);

  return { counts, byTable, specialties, tables };
}

function listItems(params) {
  const tab = params.get('tab') || 'pendente';
  const table = params.get('table') || '';
  const specialty = params.get('especialidade') || '';
  const year = params.get('year') || '';
  const q = (params.get('q') || '').trim();
  const rescue = (params.get('rescue') || '').trim();
  const excludeRaw = (params.get('exclude') || '').trim();
  const excludeIds = excludeRaw ? excludeRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
  const page = Math.max(1, parseInt(params.get('page') || '1', 10));
  const limit = Math.min(50, Math.max(1, parseInt(params.get('limit') || '50', 10)));
  const offset = (page - 1) * limit;

  if (tab === 'alt_images') {
    const optIssues = loadOptionIssues();
    const optCands = loadOptionCandidates();
    let filtered = (optIssues.items || []).filter(it => {
      if (table && it.source_table !== table) return false;
      if (specialty && it.especialidade !== specialty) return false;
      if (year && Number(it.year) !== parseInt(year, 10)) return false;
      if (q) {
        const ql = q.toLowerCase();
        const hay = `${it.code || ''} ${it.question_id || ''} ${it.institution || ''} ${it.statement || ''}`.toLowerCase();
        if (!hay.includes(ql)) return false;
      }
      if (rescue === 'rescued' || rescue === 'not_rescued') {
        const candOpts = optCands[it.key]?.options || {};
        const hasAny = (it.affected_options || []).some(ao => Boolean(candOpts[ao.letter]?.local_filename));
        if (rescue === 'rescued' && !hasAny) return false;
        if (rescue === 'not_rescued' && hasAny) return false;
      } else if (rescue === 'aprovada' || rescue === 'para_correcao' || rescue === 'pendente' || rescue === 'nao_triada') {
        if (it.triage_status !== rescue) return false;
      }
      return true;
    });
    const totalCount = filtered.length;
    const sliced = filtered.slice(offset, offset + limit).map(it => {
      const candOpts = optCands[it.key]?.options || {};
      const safeKey = String(it.key || '').replace(/[^a-zA-Z0-9._-]/g, '_');
      const uploadedOpts = {};
      for (const ao of it.affected_options || []) {
        const fn = `${safeKey}_opt_${ao.letter}.webp`;
        if (fs.existsSync(path.join(OPTION_UPLOADS_DIR, fn))) uploadedOpts[ao.letter] = fn;
      }
      const parsedOptions = (it.options || []).map(o => ({
        ...o,
        resolved_images: extractOptionImages(o, it.code)
      }));
      const imgs = Array.isArray(it.images) ? it.images : [];
      return {
        key: it.key,
        ssot_id: it.ssot_id,
        source_table: it.source_table,
        question_id: it.question_id,
        code: it.code,
        institution: it.institution,
        banca: it.banca,
        year: it.year,
        especialidade: it.especialidade,
        tema: it.tema,
        statement: it.statement,
        options: parsedOptions,
        correct_answer: it.correct_answer,
        commentary_tier: it.commentary_tier,
        images: imgs,
        original_images: imgs,
        approved_images: [],
        resolved_media: imgs.map(u => {
          const localPath = resolveLocalImageForUrl(u);
          const isBlocked = !localPath && /medevo\.com\.br/i.test(u);
          return {
            original_url: u,
            display_url: localPath ? `/local-cache?url=${encodeURIComponent(u)}` : (isBlocked ? '' : u),
            is_local: Boolean(localPath),
            is_blocked: isBlocked,
            is_pre_hygiene: false
          };
        }),
        status: it.triage_status,
        notes: '',
        option_issue: {
          triage_status: it.triage_status,
          issue_types: it.issue_types || [],
          affected_options: it.affected_options || [],
          candidates: candOpts,
          uploads: uploadedOpts
        }
      };
    });
    return {
      items: sliced,
      total: totalCount,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(totalCount / limit))
    };
  }

  const where = [];
  const args = [];

  if (tab !== 'all') {
    where.push('i.status = ?');
    args.push(tab);
  }
  if (excludeIds.length > 0 && excludeIds.length <= 200) {
    where.push(`i.question_id NOT IN (${excludeIds.map(() => '?').join(',')})`);
    args.push(...excludeIds);
  }
  if (table) {
    where.push('i.source_table = ?');
    args.push(table);
  } else {
    where.push("(i.source_table != 'questions' OR NOT EXISTS (SELECT 1 FROM image_triage_items m WHERE m.question_id = i.question_id AND m.source_table != 'questions'))");
  }
  if (specialty) {
    where.push('q.especialidade = ?');
    args.push(specialty);
  }
  if (year) {
    where.push('q.year = ?');
    args.push(parseInt(year, 10));
  }
  if (q) {
    where.push('(q.code LIKE ? OR q.question_id LIKE ? OR q.institution LIKE ? OR q.statement LIKE ?)');
    const like = `%${q}%`;
    args.push(like, like, like, like);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const webCandidates = loadWebCandidates();
  let totalCount = 0;
  let rows = [];

  if (rescue === 'rescued' || rescue === 'not_rescued') {
    const allMatched = db.prepare(`
      SELECT q.*, i.status, i.original_images, i.approved_images, i.notes, i.reviewed_at, i.updated_at
      FROM image_triage_items i
      JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
      ${whereSql}
      ORDER BY q.year DESC NULLS LAST, q.code ASC
    `).all(...args);
    const filtered = allMatched.filter(r => {
      const hasCand = Boolean(webCandidates[`${r.source_table}__${r.question_id}`]?.local_filename);
      return rescue === 'rescued' ? hasCand : !hasCand;
    });
    totalCount = filtered.length;
    rows = filtered.slice(offset, offset + limit);
  } else {
    const totalRow = db.prepare(`
      SELECT COUNT(*) as total
      FROM image_triage_items i
      JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
      ${whereSql}
    `).get(...args);
    totalCount = totalRow?.total || 0;
    rows = db.prepare(`
      SELECT q.*, i.status, i.original_images, i.approved_images, i.notes, i.reviewed_at, i.updated_at
      FROM image_triage_items i
      JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
      ${whereSql}
      ORDER BY q.year DESC NULLS LAST, q.code ASC
      LIMIT ? OFFSET ?
    `).all(...args, limit, offset);
  }

  const manifest = loadManifest();
  const items = rows.map(r => {
    const key = `${r.source_table}__${r.question_id}`;
    const fixInfo = manifest.items[key] || null;
    const webCandidate = webCandidates[key] || null;
    const imgs = parseJsonSafe(r.images, []);
    const origImgs = parseJsonSafe(r.original_images, []);
    const activeImgs = imgs.length > 0 ? imgs : origImgs;
    const isAlreadyHomologated = activeImgs.some(u => typeof u === 'string' && u.startsWith(SUPABASE_URL) && u.includes('/homologadas/'));
    const preFiles = isAlreadyHomologated ? null : resolvePreHygieneFiles(r.question_id, r.code);
    const resolved_media = preFiles
      ? preFiles.map((fp, idx) => ({
        original_url: activeImgs[idx] || activeImgs[0] || fp,
        display_url: `/local-pre?qid=${encodeURIComponent(r.question_id)}&code=${encodeURIComponent(r.code || '')}&idx=${idx}`,
        is_local: true,
        is_pre_hygiene: true
      }))
      : activeImgs.map(u => {
        const localPath = resolveLocalImageForUrl(u);
        const isBlocked = !localPath && /medevo\.com\.br/i.test(u);
        return {
          original_url: u,
          display_url: localPath ? `/local-cache?url=${encodeURIComponent(u)}` : (isBlocked ? '' : u),
          is_local: Boolean(localPath),
          is_blocked: isBlocked,
          is_pre_hygiene: false
        };
      });
    const parsedOptions = parseJsonSafe(r.options, []).map(o => ({
      ...o,
      resolved_images: extractOptionImages(o, r.code)
    }));
    return {
      source_table: r.source_table,
      question_id: r.question_id,
      code: r.code,
      institution: r.institution,
      banca: r.banca,
      year: r.year,
      especialidade: r.especialidade,
      tema: r.tema,
      statement: r.statement,
      options: parsedOptions,
      correct_answer: r.correct_answer,
      commentary_tier: r.commentary_tier,
      images: imgs,
      original_images: origImgs,
      approved_images: parseJsonSafe(r.approved_images, []),
      resolved_media,
      status: r.status,
      notes: r.notes || '',
      reviewed_at: r.reviewed_at,
      local_fix: fixInfo,
      web_candidate: webCandidate
    };
  });

  return {
    items,
    total: totalCount,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(totalCount / limit))
  };
}

async function handleApprove(body) {
  const { source_table, question_id, notes = '' } = body;
  if (!source_table || !question_id) throw new Error('source_table e question_id são obrigatórios');

  const row = db.prepare('SELECT images, code, banca, institution, year FROM image_triage_questions WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!row) throw new Error('Questão não encontrada na base local');

  const currentImages = parseJsonSafe(row.images, []);
  if (currentImages.length === 0) throw new Error('Questão não possui imagem ativa no Supabase');

  // Prioriza imagens pré-higienização vinculadas ao question_id (exceto se já foi recortada/homologada); senão usa cópia local da URL atual
  const isAlreadyHomologated = currentImages.some(u => typeof u === 'string' && u.startsWith(SUPABASE_URL) && u.includes('/homologadas/'));
  const preFiles = isAlreadyHomologated ? null : resolvePreHygieneFiles(question_id, row.code);
  const finalImages = [];
  let migratedAny = false;
  const bancaSlug = slugify(row.banca || row.institution || 'geral');
  const yearStr = String(row.year || 'sem-ano');

  if (preFiles && preFiles.length > 0) {
    for (let idx = 0; idx < preFiles.length; idx++) {
      const rawBuffer = fs.readFileSync(preFiles[idx]);
      const webpBuffer = await sharp(rawBuffer).webp({ quality: 90, effort: 6, smartSubsample: true }).toBuffer();
      const storagePath = `homologadas/${bancaSlug}/${yearStr}/${question_id}_${idx + 1}.webp`;
      const { error: upErr } = await supabase.storage
        .from('questoes')
        .upload(storagePath, webpBuffer, { contentType: 'image/webp', upsert: true });
      if (upErr) throw new Error(`Falha ao enviar imagem pré-higienização para Supabase Storage: ${upErr.message}`);
      const { data: pub } = supabase.storage.from('questoes').getPublicUrl(storagePath);
      finalImages.push(pub.publicUrl);
      migratedAny = true;
    }
  } else {
    for (let idx = 0; idx < currentImages.length; idx++) {
      const imgUrl = currentImages[idx];
      if (typeof imgUrl === 'string' && imgUrl.startsWith(SUPABASE_URL)) {
        finalImages.push(imgUrl);
        continue;
      }

      let rawBuffer = null;
      const localPath = resolveLocalImageForUrl(imgUrl);
      if (localPath && fs.existsSync(localPath)) {
        rawBuffer = fs.readFileSync(localPath);
      } else if (/^https?:\/\//i.test(imgUrl)) {
        const resp = await fetch(imgUrl);
        if (!resp.ok) throw new Error(`Imagem externa indisponível (${resp.status}) e sem cópia local: ${imgUrl}`);
        rawBuffer = Buffer.from(await resp.arrayBuffer());
      } else {
        throw new Error(`Cópia local não encontrada para: ${imgUrl}`);
      }

      const webpBuffer = await sharp(rawBuffer).webp({ quality: 90, effort: 6, smartSubsample: true }).toBuffer();
      const storagePath = `homologadas/${bancaSlug}/${yearStr}/${question_id}_${idx + 1}.webp`;
      const { error: upErr } = await supabase.storage
        .from('questoes')
        .upload(storagePath, webpBuffer, { contentType: 'image/webp', upsert: true });
      if (upErr) throw new Error(`Falha ao enviar imagem local para Supabase Storage: ${upErr.message}`);

      const { data: pub } = supabase.storage.from('questoes').getPublicUrl(storagePath);
      finalImages.push(pub.publicUrl);
      migratedAny = true;
    }
  }

  if (migratedAny) {
    const mirrors = db.prepare('SELECT source_table FROM image_triage_items WHERE question_id = ?').all(question_id);
    const tablesToUpdate = mirrors.length > 0 ? mirrors.map(m => m.source_table) : [source_table];
    for (const tbl of tablesToUpdate) {
      const { error: dbErr } = await supabase.from(tbl).update({ images: finalImages }).eq('id', question_id);
      if (dbErr) throw new Error(`Falha ao atualizar URL homologada em ${tbl}: ${dbErr.message}`);
    }
    db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
      .run(JSON.stringify(finalImages), question_id);
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE image_triage_items
    SET status = 'aprovada', approved_images = ?, notes = ?, reviewed_at = ?, updated_at = ?
    WHERE question_id = ?
  `).run(JSON.stringify(finalImages), notes, now, now, question_id);

  syncStateSnapshot();
  await syncRemoteTriageRow({
    source_table,
    question_id,
    code: row.code || null,
    status: 'aprovada',
    approved_images: finalImages,
    notes,
    reviewed_at: now,
    updated_at: now
  });

  return { ok: true, status: 'aprovada', approved_images: finalImages, migrated: migratedAny };
}

async function handleReject(body) {
  const { source_table, question_id, notes = '' } = body;
  if (!source_table || !question_id) throw new Error('source_table e question_id são obrigatórios');

  const row = db.prepare('SELECT images, code, institution, banca, year FROM image_triage_questions WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!row) throw new Error('Questão não encontrada na base local');

  const currentImages = parseJsonSafe(row.images, []);
  const itemRow = db.prepare('SELECT original_images FROM image_triage_items WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  const originalImages = parseJsonSafe(itemRow?.original_images, []).length > 0
    ? parseJsonSafe(itemRow.original_images, [])
    : currentImages;

  // 1. Remove vínculo de imagem no Supabase (tabela de origem + espelho em questions se existir)
  const { error: updErr } = await supabase
    .from(source_table)
    .update({ images: [] })
    .eq('id', question_id);
  if (updErr) throw new Error(`Falha ao remover imagem em ${source_table}: ${updErr.message}`);

  if (source_table !== 'questions') {
    await supabase.from('questions').update({ images: [] }).eq('id', question_id);
  }

  // 2. Atualiza SQLite local (todos os espelhos do mesmo question_id)
  const now = new Date().toISOString();
  db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
    .run('[]', question_id);

  db.prepare(`
    UPDATE image_triage_items
    SET status = 'para_correcao', original_images = ?, approved_images = '[]', notes = ?, reviewed_at = ?, updated_at = ?
    WHERE question_id = ?
  `).run(JSON.stringify(originalImages), notes, now, now, question_id);

  // 3. Registra no manifesto local data/images_para_correcao/manifest.json
  const manifest = loadManifest();
  const key = `${source_table}__${question_id}`;
  manifest.items[key] = {
    ...(manifest.items[key] || {}),
    source_table,
    question_id,
    code: row.code,
    institution: row.institution,
    banca: row.banca,
    year: row.year,
    original_images: originalImages,
    notes,
    status: 'para_correcao',
    rejected_at: now
  };
  saveManifest(manifest);
  syncStateSnapshot();

  await syncRemoteTriageRow({
    source_table,
    question_id,
    code: row.code || null,
    status: 'para_correcao',
    original_images: originalImages,
    approved_images: [],
    notes,
    reviewed_at: now,
    updated_at: now
  });

  return { ok: true, status: 'para_correcao', removed_from_supabase: true };
}

async function handleUploadFix(body) {
  const { source_table, question_id, dataUrl } = body;
  if (!source_table || !question_id || !dataUrl) {
    throw new Error('source_table, question_id e dataUrl são obrigatórios');
  }

  const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Formato de imagem inválido (esperado Data URL base64)');

  const inputBuffer = Buffer.from(match[2], 'base64');
  const safeName = `${source_table}__${question_id}.webp`;
  const outPath = path.join(UPLOADS_DIR, safeName);

  const webpInfo = await sharp(inputBuffer)
    .webp({ quality: 90, effort: 6, smartSubsample: true })
    .toFile(outPath);

  const manifest = loadManifest();
  const key = `${source_table}__${question_id}`;
  manifest.items[key] = {
    ...(manifest.items[key] || {}),
    source_table,
    question_id,
    local_webp_filename: safeName,
    local_webp_path: outPath,
    width: webpInfo.width,
    height: webpInfo.height,
    size_bytes: webpInfo.size,
    uploaded_locally_at: new Date().toISOString()
  };
  saveManifest(manifest);

  return {
    ok: true,
    preview_url: `/local-fix/${encodeURIComponent(safeName)}?t=${Date.now()}`,
    width: webpInfo.width,
    height: webpInfo.height,
    size_bytes: webpInfo.size
  };
}

async function handleHomologate(body) {
  const { source_table, question_id, notes = '', correct_answer = '' } = body;
  if (!source_table || !question_id) throw new Error('source_table e question_id são obrigatórios');
  const cleanAnswer = /^[A-E]$/i.test(String(correct_answer || '').trim())
    ? String(correct_answer).trim().toUpperCase()
    : '';

  const row = db.prepare('SELECT code, banca, institution, year FROM image_triage_questions WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!row) throw new Error('Questão não encontrada na base local');

  const safeName = `${source_table}__${question_id}.webp`;
  const localPath = path.join(UPLOADS_DIR, safeName);
  if (!fs.existsSync(localPath)) {
    throw new Error('Faça o upload da imagem corrigida antes de homologar');
  }

  const fileBuffer = fs.readFileSync(localPath);
  const bancaSlug = slugify(row.banca || row.institution || 'geral');
  const yearStr = String(row.year || 'sem-ano');
  const storagePath = `homologadas/${bancaSlug}/${yearStr}/${question_id}_1.webp`;

  const { error: upErr } = await supabase.storage
    .from('questoes')
    .upload(storagePath, fileBuffer, { contentType: 'image/webp', upsert: true });

  if (upErr) throw new Error(`Falha no upload ao Storage: ${upErr.message}`);

  const { data: pub } = supabase.storage.from('questoes').getPublicUrl(storagePath);
  const publicUrl = pub.publicUrl;
  const newImages = [publicUrl];

  const updatePayload = cleanAnswer ? { images: newImages, correct_answer: cleanAnswer } : { images: newImages };
  const { error: dbErr } = await supabase
    .from(source_table)
    .update(updatePayload)
    .eq('id', question_id);
  if (dbErr) throw new Error(`Falha ao vincular imagem em ${source_table}: ${dbErr.message}`);

  if (source_table !== 'questions') {
    await supabase.from('questions').update(updatePayload).eq('id', question_id);
  }

  const now = new Date().toISOString();
  if (cleanAnswer) {
    db.prepare('UPDATE image_triage_questions SET images = ?, correct_answer = ? WHERE question_id = ?')
      .run(JSON.stringify(newImages), cleanAnswer, question_id);
    if (row.code) {
      db.prepare('UPDATE questions_curated_staging SET correct_answer = ? WHERE code = ?')
        .run(cleanAnswer, row.code);
    }
  } else {
    db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
      .run(JSON.stringify(newImages), question_id);
  }

  db.prepare(`
    UPDATE image_triage_items
    SET status = 'aprovada', approved_images = ?, notes = ?, reviewed_at = ?, updated_at = ?
    WHERE question_id = ?
  `).run(JSON.stringify(newImages), notes, now, now, question_id);

  const manifest = loadManifest();
  const key = `${source_table}__${question_id}`;
  if (manifest.items[key]) {
    manifest.items[key].status = 'aprovada';
    manifest.items[key].homologated_url = publicUrl;
    manifest.items[key].homologated_at = now;
    saveManifest(manifest);
  }
  syncStateSnapshot();

  await syncRemoteTriageRow({
    source_table,
    question_id,
    code: row.code || null,
    status: 'aprovada',
    approved_images: newImages,
    notes,
    reviewed_at: now,
    updated_at: now
  });

  return { ok: true, status: 'aprovada', public_url: publicUrl };
}

async function handleUploadOptionFix(body) {
  const { key, letter, dataUrl } = body;
  if (!key || !letter || !dataUrl) throw new Error('key, letter e dataUrl são obrigatórios');
  const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error('Formato de imagem inválido');
  const inputBuffer = Buffer.from(match[2], 'base64');
  const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, '_');
  const lt = String(letter).toUpperCase().trim();
  const safeName = `${safeKey}_opt_${lt}.webp`;
  const outPath = path.join(OPTION_UPLOADS_DIR, safeName);
  const webpInfo = await sharp(inputBuffer).webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(outPath);
  return {
    ok: true,
    letter: lt,
    preview_url: `/local-option-fix/${encodeURIComponent(safeName)}?t=${Date.now()}`,
    width: webpInfo.width,
    height: webpInfo.height
  };
}

async function handleHomologateOption(body) {
  const { key, ssot_id, source_table, question_id, letter, use_candidate = false } = body;
  if (!key || !letter) throw new Error('key e letter são obrigatórios');
  const lt = String(letter).toUpperCase().trim();
  const safeKey = String(key).replace(/[^a-zA-Z0-9._-]/g, '_');

  let localPath = path.join(OPTION_UPLOADS_DIR, `${safeKey}_opt_${lt}.webp`);
  if (use_candidate) {
    const optCands = loadOptionCandidates();
    const candFn = optCands[key]?.options?.[lt]?.local_filename;
    if (!candFn) throw new Error(`Candidata web da alternativa ${lt} não encontrada`);
    const candPath = path.join(OPTION_CANDIDATES_DIR, candFn);
    if (!fs.existsSync(candPath)) throw new Error('Arquivo da candidata web não encontrado no disco');
    fs.copyFileSync(candPath, localPath);
  }
  if (!fs.existsSync(localPath)) {
    throw new Error(`Faça o upload da imagem da alternativa ${lt} antes de homologar`);
  }

  const issuesData = loadOptionIssues();
  const issueItem = (issuesData.items || []).find(it => it.key === key);
  const bancaSlug = slugify(issueItem?.banca || issueItem?.institution || 'geral');
  const yearStr = String(issueItem?.year || 'sem-ano');
  const qid = question_id || issueItem?.question_id || safeKey;
  const srcTable = source_table || issueItem?.source_table || 'questions';
  const storagePath = `homologadas/${bancaSlug}/${yearStr}/${qid}_opt_${lt}.webp`;

  const fileBuffer = fs.readFileSync(localPath);
  const { error: upErr } = await supabase.storage
    .from('questoes')
    .upload(storagePath, fileBuffer, { contentType: 'image/webp', upsert: true });
  if (upErr) throw new Error(`Falha no upload ao Storage: ${upErr.message}`);

  const { data: pub } = supabase.storage.from('questoes').getPublicUrl(storagePath);
  const publicUrl = pub.publicUrl;

  const currentOpts = parseJsonSafe(issueItem?.options, []);
  const updatedOpts = currentOpts.map(o => {
    if (!o || String(o.letter || '').toUpperCase().trim() !== lt) return o;
    const cleanTxt = String(o.text || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const isPurePlaceholder = /^(?:\[\s*(?:ver\s+)?(?:imagem|figura)[^\]]*\]|\(?\s*(?:ver\s+)?(?:a\s+)?(?:imagem|figura)(?:\s+(?:abaixo|acima|\d+|[a-e]))?\s*\)?\.?|https?:\/\/.*medevo.*)$/i.test(cleanTxt);
    return {
      ...o,
      text: isPurePlaceholder || !cleanTxt ? publicUrl : o.text,
      images: [publicUrl]
    };
  });

  const SUPABASE_TABLES = new Set([
    'questions',
    'questions_expansion_direto',
    'questions_expansion_r_plus',
    'questions_expansion_revalida',
    'questions_expansion_titulo_especialista'
  ]);
  if (SUPABASE_TABLES.has(srcTable) && qid) {
    const { error: dbErr } = await supabase.from(srcTable).update({ options: updatedOpts }).eq('id', qid);
    if (dbErr) throw new Error(`Falha ao atualizar options em ${srcTable}: ${dbErr.message}`);
    if (srcTable !== 'questions') {
      await supabase.from('questions').update({ options: updatedOpts }).eq('id', qid);
    }
  }

  const optsJsonStr = JSON.stringify(updatedOpts);
  if (ssot_id || issueItem?.ssot_id) {
    db.prepare('UPDATE questions_curated_staging SET options = ? WHERE id = ?').run(optsJsonStr, ssot_id || issueItem.ssot_id);
  } else if (issueItem?.code) {
    db.prepare('UPDATE questions_curated_staging SET options = ? WHERE code = ?').run(optsJsonStr, issueItem.code);
  }
  if (qid) {
    db.prepare('UPDATE image_triage_questions SET options = ? WHERE question_id = ?').run(optsJsonStr, qid);
  }

  if (issueItem) {
    issueItem.options = updatedOpts;
    issueItem.affected_options = (issueItem.affected_options || []).filter(ao => ao.letter !== lt);
    if (issueItem.affected_options.length === 0) {
      issuesData.items = (issuesData.items || []).filter(it => it.key !== key);
    }
    saveOptionIssues(issuesData);
  }

  return { ok: true, letter: lt, public_url: publicUrl, remaining_options: issueItem?.affected_options?.length || 0 };
}

async function handleRevert(body) {
  const { source_table, question_id, target_status = 'pendente', notes = '' } = body;
  if (!source_table || !question_id) throw new Error('source_table e question_id são obrigatórios');
  if (!['pendente', 'aprovada'].includes(target_status)) {
    throw new Error('target_status deve ser "pendente" ou "aprovada"');
  }

  const itemRow = db.prepare('SELECT code, original_images FROM image_triage_items WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!itemRow) throw new Error('Questão não encontrada na triagem');

  const originalImages = parseJsonSafe(itemRow.original_images, []);
  if (originalImages.length === 0) {
    throw new Error('Nenhuma imagem original registrada para restaurar');
  }

  // Restaura as imagens originais nas tabelas do Supabase que possuem esse question_id
  const mirrors = db.prepare('SELECT source_table FROM image_triage_items WHERE question_id = ?').all(question_id);
  const tablesToRestore = mirrors.length > 0 ? mirrors.map(m => m.source_table) : [source_table];

  for (const tbl of tablesToRestore) {
    const { error: dbErr } = await supabase
      .from(tbl)
      .update({ images: originalImages })
      .eq('id', question_id);
    if (dbErr) throw new Error(`Falha ao restaurar imagem em ${tbl}: ${dbErr.message}`);
  }

  const now = new Date().toISOString();
  const approvedJson = target_status === 'aprovada' ? JSON.stringify(originalImages) : '[]';

  db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
    .run(JSON.stringify(originalImages), question_id);

  db.prepare(`
    UPDATE image_triage_items
    SET status = ?, approved_images = ?, notes = ?, reviewed_at = ?, updated_at = ?
    WHERE question_id = ?
  `).run(target_status, approvedJson, notes, target_status === 'aprovada' ? now : null, now, question_id);

  const manifest = loadManifest();
  const key = `${source_table}__${question_id}`;
  if (manifest.items[key]) {
    manifest.items[key].status = target_status;
    manifest.items[key].reverted_at = now;
    saveManifest(manifest);
  }
  syncStateSnapshot();

  await syncRemoteTriageRow({
    source_table,
    question_id,
    code: itemRow.code || null,
    status: target_status,
    original_images: originalImages,
    approved_images: target_status === 'aprovada' ? originalImages : [],
    notes,
    reviewed_at: target_status === 'aprovada' ? now : null,
    updated_at: now
  });

  return { ok: true, status: target_status, restored_images: originalImages };
}

async function handleCrop(body) {
  const { source_table, question_id, image_idx = 0, crop, approve = false, notes = '' } = body;
  if (!source_table || !question_id || !crop) {
    throw new Error('source_table, question_id e crop são obrigatórios');
  }

  const row = db.prepare('SELECT images, code, banca, institution, year FROM image_triage_questions WHERE source_table = ? AND question_id = ?').get(source_table, question_id);
  if (!row) throw new Error('Questão não encontrada na base local');

  const currentImages = parseJsonSafe(row.images, []);
  const isAlreadyHomologated = currentImages.some(u => typeof u === 'string' && u.startsWith(SUPABASE_URL) && u.includes('/homologadas/'));
  const preFiles = isAlreadyHomologated ? null : resolvePreHygieneFiles(question_id, row.code);

  let rawBuffer = null;
  if (preFiles && preFiles[image_idx] && fs.existsSync(preFiles[image_idx])) {
    rawBuffer = fs.readFileSync(preFiles[image_idx]);
  } else {
    const targetUrl = currentImages[image_idx] || currentImages[0];
    if (!targetUrl) throw new Error('Nenhuma imagem encontrada para recortar');
    const localPath = resolveLocalImageForUrl(targetUrl);
    if (localPath && fs.existsSync(localPath)) {
      rawBuffer = fs.readFileSync(localPath);
    } else if (/^https?:\/\//i.test(targetUrl)) {
      const resp = await fetch(targetUrl);
      if (!resp.ok) throw new Error(`Falha ao baixar imagem (${resp.status}) para recorte`);
      rawBuffer = Buffer.from(await resp.arrayBuffer());
    } else {
      throw new Error(`Arquivo local não encontrado para recorte: ${targetUrl}`);
    }
  }

  const meta = await sharp(rawBuffer).metadata();
  const imgW = meta.width || 0;
  const imgH = meta.height || 0;
  if (!imgW || !imgH) throw new Error('Não foi possível ler as dimensões da imagem');

  const left = Math.max(0, Math.min(imgW - 10, Math.round((crop.x || 0) * imgW)));
  const top = Math.max(0, Math.min(imgH - 10, Math.round((crop.y || 0) * imgH)));
  const width = Math.max(10, Math.min(imgW - left, Math.round((crop.width || 1) * imgW)));
  const height = Math.max(10, Math.min(imgH - top, Math.round((crop.height || 1) * imgH)));

  const croppedBuffer = await sharp(rawBuffer)
    .extract({ left, top, width, height })
    .webp({ quality: 92, effort: 6, smartSubsample: true })
    .toBuffer();

  const bancaSlug = slugify(row.banca || row.institution || 'geral');
  const yearStr = String(row.year || 'sem-ano');
  const storagePath = `homologadas/${bancaSlug}/${yearStr}/${question_id}_${image_idx + 1}.webp`;

  const { error: upErr } = await supabase.storage
    .from('questoes')
    .upload(storagePath, croppedBuffer, { contentType: 'image/webp', upsert: true });
  if (upErr) throw new Error(`Falha ao enviar recorte ao Storage: ${upErr.message}`);

  const { data: pub } = supabase.storage.from('questoes').getPublicUrl(storagePath);
  const publicUrl = `${pub.publicUrl}?v=${Date.now()}`;

  const nextImages = [...currentImages];
  nextImages[image_idx] = publicUrl;

  const mirrors = db.prepare('SELECT source_table FROM image_triage_items WHERE question_id = ?').all(question_id);
  const tablesToUpdate = mirrors.length > 0 ? mirrors.map(m => m.source_table) : [source_table];
  for (const tbl of tablesToUpdate) {
    const { error: dbErr } = await supabase.from(tbl).update({ images: nextImages }).eq('id', question_id);
    if (dbErr) throw new Error(`Falha ao atualizar imagem recortada em ${tbl}: ${dbErr.message}`);
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE image_triage_questions SET images = ? WHERE question_id = ?')
    .run(JSON.stringify(nextImages), question_id);

  if (approve) {
    db.prepare(`
      UPDATE image_triage_items
      SET status = 'aprovada', approved_images = ?, notes = ?, reviewed_at = ?, updated_at = ?
      WHERE question_id = ?
    `).run(JSON.stringify(nextImages), notes, now, now, question_id);
    syncStateSnapshot();
    await syncRemoteTriageRow({
      source_table,
      question_id,
      code: row.code || null,
      status: 'aprovada',
      approved_images: nextImages,
      notes,
      reviewed_at: now,
      updated_at: now
    });
  }

  return { ok: true, public_url: publicUrl, width, height, approved: approve };
}

const HTML_UI = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Triagem & Homologação de Imagens — Banco Residência</title>
<style>
  :root {
    --bg: #0f0f10;
    --surface: #18181b;
    --surface-2: #222226;
    --border: #2e2e34;
    --text: #f4f4f5;
    --muted: #a1a1aa;
    --accent: #3b82f6;
    --green: #22c55e;
    --green-bg: rgba(34,197,94,0.14);
    --red: #ef4444;
    --red-bg: rgba(239,68,68,0.14);
    --amber: #f59e0b;
    --amber-bg: rgba(245,158,11,0.14);
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif;
    background: var(--bg); color: var(--text); line-height: 1.5;
  }
  header {
    position: sticky; top: 0; z-index: 30;
    background: rgba(15,15,16,0.92); backdrop-filter: blur(10px);
    border-bottom: 1px solid var(--border); padding: 12px 16px;
  }
  .header-inner {
    max-width: 1440px; margin: 0 auto;
    display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between;
  }
  .brand { font-weight: 700; font-size: 16px; letter-spacing: -0.02em; }
  .tabs { display: flex; flex-wrap: wrap; gap: 8px; }
  .tab-btn {
    border: 1px solid var(--border); background: var(--surface); color: var(--text);
    padding: 8px 14px; border-radius: 10px; cursor: pointer; font-size: 13px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 8px; transition: 0.15s;
  }
  .tab-btn:hover { border-color: #52525b; }
  .tab-btn.active { border-color: var(--accent); background: rgba(59,130,246,0.16); color: #93c5fd; }
  .badge { padding: 2px 8px; border-radius: 999px; font-size: 12px; font-weight: 700; }
  .b-pend { background: var(--amber-bg); color: var(--amber); }
  .b-ok { background: var(--green-bg); color: var(--green); }
  .b-fix { background: var(--red-bg); color: var(--red); }

  .container { max-width: 1440px; margin: 0 auto; padding: 16px; }
  .filters {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
    gap: 10px; margin-bottom: 16px; background: var(--surface);
    padding: 12px; border-radius: 12px; border: 1px solid var(--border);
  }
  input, select {
    width: 100%; padding: 9px 11px; border-radius: 8px;
    border: 1px solid var(--border); background: var(--surface-2); color: var(--text);
    font-size: 13px;
  }
  .grid { display: flex; flex-direction: column; gap: 16px; }
  .card {
    background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
    overflow: hidden; transition: border-color 0.15s, box-shadow 0.15s; cursor: pointer;
  }
  .card.selected { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); background: rgba(59,130,246,0.06); }
  .bulk-bar {
    max-width: 1440px; margin: 10px auto 0;
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
    background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 8px 12px;
  }
  .card-head {
    padding: 12px 16px; border-bottom: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
    background: var(--surface-2);
  }
  .meta-tags { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; }
  .tag { background: #27272a; color: #d4d4d8; padding: 3px 8px; border-radius: 6px; }
  .card-body {
    display: grid; grid-template-columns: minmax(280px, 1.05fr) minmax(300px, 1.25fr);
    gap: 16px; padding: 16px;
  }
  @media (max-width: 900px) {
    .container { padding: 10px; }
    .card-body { grid-template-columns: 1fr; padding: 12px; gap: 12px; }
    .card-head { padding: 10px 12px; }
    .actions { padding: 10px 12px; flex-direction: column; align-items: stretch; }
    .actions input { max-width: 100% !important; }
    .btn-group { width: 100%; }
    .btn { flex: 1 1 auto; justify-content: center; }
    .tab-btn { padding: 7px 10px; font-size: 12px; }
  }
  .media-box {
    display: flex; flex-direction: column; gap: 10px;
    background: #111113; border: 1px solid var(--border); border-radius: 10px; padding: 12px;
  }
  .img-wrap {
    position: relative; display: flex; align-items: center; justify-content: center;
    min-height: 240px; max-height: 520px; overflow: auto; background: #09090b; border-radius: 8px;
  }
  .img-wrap img {
    max-width: 100%; max-height: 500px; object-fit: contain; transition: transform 0.2s, filter 0.2s;
    cursor: zoom-in;
  }
  .img-wrap img.zoomed { max-width: none; max-height: none; transform: scale(1.6); cursor: zoom-out; }
  .wm-bar {
    display: flex; flex-wrap: wrap; gap: 10px; align-items: center;
    background: #18181b; border: 1px solid var(--border); border-radius: 8px; padding: 8px 10px;
  }
  .wm-ctrl { display: flex; align-items: center; gap: 6px; font-size: 11px; color: var(--muted); flex: 1 1 130px; }
  .wm-ctrl input[type="range"] { padding: 0; height: 6px; accent-color: var(--accent); cursor: pointer; }
  .mini-btn.active { border-color: var(--accent); background: rgba(59,130,246,0.22); color: #93c5fd; }
  .img-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; }
  .mini-btn {
    background: var(--surface-2); color: var(--text); border: 1px solid var(--border);
    padding: 5px 10px; border-radius: 7px; font-size: 12px; cursor: pointer;
  }
  .url-line { font-size: 11px; color: var(--muted); word-break: break-all; }

  .stem-box { display: flex; flex-direction: column; gap: 12px; }
  .statement { font-size: 14px; white-space: pre-wrap; color: #e4e4e7; }
  .options { display: flex; flex-direction: column; gap: 6px; }
  .opt {
    padding: 8px 10px; border-radius: 8px; background: var(--surface-2);
    border: 1px solid var(--border); font-size: 13px;
  }
  .opt.correct { border-color: rgba(34,197,94,0.45); background: rgba(34,197,94,0.08); }
  .opt-imgs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
  .opt-img-card { display: flex; flex-direction: column; gap: 4px; max-width: 100%; }
  .opt-img-card img { max-width: 100%; max-height: 220px; object-fit: contain; border-radius: 6px; background: #09090b; cursor: zoom-in; transition: transform 0.2s; }
  .opt-img-card img.zoomed { max-height: none; transform: scale(1.45); transform-origin: left top; cursor: zoom-out; position: relative; z-index: 15; }

  .actions {
    padding: 12px 16px; border-top: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;
  }
  .btn-group { display: flex; flex-wrap: wrap; gap: 10px; }
  .btn {
    border: none; padding: 10px 16px; border-radius: 9px; font-size: 13px; font-weight: 700;
    cursor: pointer; transition: 0.15s; display: inline-flex; align-items: center; gap: 6px;
  }
  .btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .btn-approve { background: var(--green); color: #052e16; }
  .btn-reject { background: var(--red); color: #fff; }
  .btn-homologate { background: var(--accent); color: #fff; }

  .dropzone {
    border: 2px dashed #3f3f46; border-radius: 10px; padding: 16px; text-align: center;
    cursor: pointer; transition: 0.15s; background: #141417; font-size: 13px; color: var(--muted);
  }
  .dropzone.dragover { border-color: var(--accent); background: rgba(59,130,246,0.1); color: var(--text); }

  .pager {
    display: flex; gap: 10px; align-items: center; justify-content: center;
    margin: 20px 0 40px;
  }
  .toast {
    position: fixed; bottom: 18px; right: 18px; z-index: 50;
    background: #18181b; border: 1px solid var(--border); color: var(--text);
    padding: 10px 16px; border-radius: 10px; font-size: 13px; display: none;
    box-shadow: 0 10px 30px rgba(0,0,0,0.45);
  }
  .crop-modal {
    position: fixed; inset: 0; z-index: 60; background: rgba(0,0,0,0.84);
    display: none; align-items: center; justify-content: center; padding: 14px;
  }
  .crop-modal.open { display: flex; }
  .crop-box {
    background: var(--surface); border: 1px solid var(--border); border-radius: 14px;
    max-width: 980px; width: 100%; max-height: 94vh; display: flex; flex-direction: column; overflow: hidden;
  }
  .crop-head {
    padding: 12px 16px; border-bottom: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
  }
  .crop-stage-wrap {
    flex: 1; overflow: auto; display: flex; align-items: center; justify-content: center;
    background: #09090b; padding: 14px; touch-action: none;
  }
  .crop-stage { position: relative; display: inline-block; user-select: none; line-height: 0; }
  .crop-stage img { max-width: 100%; max-height: 64vh; display: block; pointer-events: none; }
  .crop-rect {
    position: absolute; border: 2px solid #3b82f6; background: rgba(59,130,246,0.18);
    box-shadow: 0 0 0 9999px rgba(0,0,0,0.5); pointer-events: none;
  }
  .crop-foot {
    padding: 12px 16px; border-top: 1px solid var(--border);
    display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between;
  }
</style>
</head>
<body>
<svg style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true">
  <defs>
    <filter id="wm-rb-filter" color-interpolation-filters="sRGB">
      <feColorMatrix type="matrix" values="
        12  0 -12 0 0.04
        -6 12  -6 0 0.04
       -12  0  12 0 0.04
         0  0   0 1 0
      " />
    </filter>
  </defs>
</svg>
<header>
  <div class="header-inner">
    <div class="brand">🖼️ Triagem & Homologação de Imagens</div>
    <div class="tabs">
      <button class="tab-btn active" data-tab="pendente" onclick="setTab('pendente')">
        Pendentes <span class="badge b-pend" id="cnt-pendente">0</span>
      </button>
      <button class="tab-btn" data-tab="aprovada" onclick="setTab('aprovada')">
        Aprovadas <span class="badge b-ok" id="cnt-aprovada">0</span>
      </button>
      <button class="tab-btn" data-tab="para_correcao" onclick="setTab('para_correcao')">
        Para Correção <span class="badge b-fix" id="cnt-para_correcao">0</span>
      </button>
      <button class="tab-btn" data-tab="alt_images" onclick="setTab('alt_images')">
        Alt. c/ Imagem <span class="badge" style="background:rgba(168,85,247,0.18);color:#d8b4fe" id="cnt-alt_images">0</span>
      </button>
    </div>
  </div>
  <div class="bulk-bar" id="bulk-bar">
    <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
      <button class="mini-btn" onclick="selectAllPage()">☑️ Selecionar página</button>
      <button class="mini-btn" onclick="clearSelection()">Limpar</button>
      <button class="mini-btn" onclick="undoLast()" title="Desfazer última ação (Ctrl+Z)">↩️ Desfazer (Ctrl+Z)</button>
      <span id="sel-count" style="font-size:13px;font-weight:700;color:#93c5fd">0 selecionadas</span>
    </div>
    <div id="bulk-actions" class="btn-group"></div>
  </div>
</header>

<div class="container">
  <div class="filters">
    <input id="f-q" type="search" placeholder="Buscar código, ID, instituição ou texto..." oninput="debouncedLoad()" />
    <select id="f-table" onchange="resetAndLoad()">
      <option value="">Todas as tabelas</option>
    </select>
    <select id="f-spec" onchange="resetAndLoad()">
      <option value="">Todas as especialidades</option>
    </select>
    <input id="f-year" type="number" placeholder="Ano (ex: 2025)" oninput="debouncedLoad()" />
    <select id="f-rescue" onchange="resetAndLoad()">
      <option value="">Resgate / Status: Todos</option>
      <option value="rescued">🌐 Resgatadas</option>
      <option value="not_rescued">⏳ Não Resgatadas</option>
      <option value="aprovada">✅ Triagem: Aprovada</option>
      <option value="para_correcao">🛠️ Triagem: Para Correção</option>
      <option value="nao_triada">⚪ Não Triadas</option>
    </select>
  </div>

  <div id="list" class="grid"></div>
  <div id="pager" class="pager"></div>
</div>
<div id="toast" class="toast"></div>

<div id="crop-modal" class="crop-modal">
  <div class="crop-box">
    <div class="crop-head">
      <div style="font-weight:700;font-size:14px">✂️ Recortar Imagem (<span id="crop-code"></span>)</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">
        <button class="mini-btn" onclick="presetCrop(0,0,1,0.88)">Cortar Rodapé (-12%)</button>
        <button class="mini-btn" onclick="presetCrop(0,0.12,1,0.88)">Cortar Topo (-12%)</button>
        <button class="mini-btn" onclick="presetCrop(0,0,1,1)">Área Total</button>
      </div>
    </div>
    <div class="crop-stage-wrap">
      <div class="crop-stage" id="crop-stage">
        <img id="crop-img" src="" />
        <div class="crop-rect" id="crop-rect"></div>
      </div>
    </div>
    <div class="crop-foot">
      <span id="crop-info" style="font-size:12px;color:var(--muted)">Arraste na imagem para selecionar a área</span>
      <div class="btn-group">
        <button class="mini-btn" onclick="closeCropModal()">Cancelar</button>
        <button class="btn btn-homologate" style="padding:8px 14px" onclick="submitCrop(false)">✂️ Aplicar Corte</button>
        <button class="btn btn-approve" style="padding:8px 14px" onclick="submitCrop(true)">✂️ Cortar e Aprovar</button>
      </div>
    </div>
  </div>
</div>

<script>
let state = { tab: 'pendente', page: 1, limit: 50, totalPages: 1 };
let currentItems = [];
let selectedMap = new Map();
let pendingHideSet = new Set();
let inFlightCount = 0;
let inFlightPromises = new Set();
let lastSelectedIdx = -1;
let timer = null;

function showToast(msg, ok = true) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.style.borderColor = ok ? '#22c55e' : '#ef4444';
  el.style.display = 'block';
  setTimeout(() => { el.style.display = 'none'; }, 3200);
}

function setTab(tab) {
  state.tab = tab;
  state.page = 1;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  loadData();
}

function resetAndLoad() { state.page = 1; loadData(); }
function debouncedLoad() { clearTimeout(timer); timer = setTimeout(resetAndLoad, 280); }

async function loadStats() {
  const res = await fetch('/api/triage/stats');
  const data = await res.json();
  document.getElementById('cnt-pendente').textContent = data.counts.pendente;
  document.getElementById('cnt-aprovada').textContent = data.counts.aprovada;
  document.getElementById('cnt-para_correcao').textContent = data.counts.para_correcao;
  const altEl = document.getElementById('cnt-alt_images');
  if (altEl) altEl.textContent = data.counts.alt_images || 0;

  const tSel = document.getElementById('f-table');
  if (tSel.options.length === 1) {
    data.tables.forEach(t => { const o = new Option(t, t); tSel.add(o); });
  }
  const sSel = document.getElementById('f-spec');
  if (sSel.options.length === 1) {
    data.specialties.forEach(s => { const o = new Option(s, s); sSel.add(o); });
  }
}

function esc(s) {
  return String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function loadData() {
  await loadStats();
  const excludeQids = Array.from(pendingHideSet).map(k => k.split('__')[1]).filter(Boolean);
  const params = new URLSearchParams({
    tab: state.tab,
    page: state.page,
    limit: state.limit,
    table: document.getElementById('f-table').value,
    especialidade: document.getElementById('f-spec').value,
    year: document.getElementById('f-year').value,
    rescue: document.getElementById('f-rescue').value,
    q: document.getElementById('f-q').value,
    exclude: excludeQids.join(',')
  });
  const res = await fetch('/api/triage/list?' + params.toString());
  const data = await res.json();
  state.totalPages = data.totalPages;
  currentItems = (data.items || []).filter(it => !pendingHideSet.has(it.source_table + '__' + it.question_id));
  lastSelectedIdx = -1;

  const listEl = document.getElementById('list');
  if (!currentItems.length) {
    listEl.innerHTML = '<div class="card" style="padding:28px;text-align:center;color:var(--muted);cursor:default">Nenhuma questão encontrada nesta aba.</div>';
  } else {
    listEl.innerHTML = currentItems.map(it => renderCard(it)).join('');
  }
  renderBulkBar();
  renderPager(data.total);
}

function renderCard(item) {
  const key = item.source_table + '__' + item.question_id;
  const isSel = selectedMap.has(key);
  const mediaList = (item.resolved_media && item.resolved_media.length)
    ? item.resolved_media
    : ((item.images && item.images.length) ? item.images : (item.original_images || [])).map(u => ({ original_url: u, display_url: u, is_local: false }));
  const previewLocal = item.local_fix?.local_webp_filename ? ('/local-fix/' + encodeURIComponent(item.local_fix.local_webp_filename) + '?t=' + Date.now()) : '';
  const optIssue = item.option_issue || null;
  const affectedSet = new Set((optIssue?.affected_options || []).map(a => a.letter));
  const optsHtml = (item.options || []).map(o => {
    const lt = String(o.letter || '').toUpperCase();
    const isOk = lt && lt === String(item.correct_answer || '').toUpperCase();
    const optImgs = (o.resolved_images || []).map(im =>
      '<div class="opt-img-card">' +
        (im.is_blocked || !im.display_url
          ? '<div class="url-line" style="color:#fca5a5">🚫 Requisição externa bloqueada (sem cópia local): ' + esc(im.original_url) + '</div>'
          : '<img src="' + esc(im.display_url) + '" onclick="event.stopPropagation();this.classList.toggle(\\'zoomed\\')" onerror="this.alt=\\'❌ Imagem quebrada: ' + esc(im.original_url) + '\\'" />' +
            '<span class="url-line">' + (im.is_local ? '📁 Local · ' : '🌐 Remota · ') + esc(im.original_url) + '</span>') +
      '</div>'
    ).join('');
    let optFixHtml = '';
    if (state.tab === 'alt_images' && (affectedSet.has(lt) || affectedSet.size === 0)) {
      const optCand = optIssue?.candidates?.[lt];
      const optUpFn = optIssue?.uploads?.[lt];
      const optDomId = esc(key + '__' + lt);
      optFixHtml = '<div style="margin-top:6px;padding:8px;border:1px dashed rgba(168,85,247,0.45);border-radius:8px;background:rgba(168,85,247,0.06);display:flex;flex-direction:column;gap:6px" onclick="event.stopPropagation()">' +
        (optCand?.local_filename
          ? '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<img src="/option-candidate/' + encodeURIComponent(optCand.local_filename) + '" style="max-height:90px;border-radius:6px;border:1px solid #22c55e" onclick="this.classList.toggle(\\'zoomed\\')" />' +
              '<button class="btn btn-approve" style="padding:5px 10px;font-size:12px" onclick="homologateOption(\\'' + esc(key) + '\\',\\'' + esc(item.ssot_id || '') + '\\',\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\',\\'' + esc(lt) + '\\',true)">✅ Usar Resgatada Alt. ' + esc(lt) + '</button>' +
            '</div>'
          : '') +
        '<div class="dropzone" style="padding:8px;font-size:12px" tabindex="0" ' +
          'ondragover="event.preventDefault();this.classList.add(\\'dragover\\')" ' +
          'ondragleave="this.classList.remove(\\'dragover\\')" ' +
          'ondrop="handleOptDrop(event,\\'' + esc(key) + '\\',\\'' + esc(lt) + '\\')" ' +
          'onpaste="handleOptPaste(event,\\'' + esc(key) + '\\',\\'' + esc(lt) + '\\')" ' +
          'onclick="document.getElementById(\\'opt-file-' + optDomId + '\\').click()">' +
          '📤 Alt. ' + esc(lt) + ': clique, arraste ou cole (Ctrl+V) a imagem' +
          '<input id="opt-file-' + optDomId + '" type="file" accept="image/*" style="display:none" onchange="handleOptFileInput(this,\\'' + esc(key) + '\\',\\'' + esc(lt) + '\\')" />' +
        '</div>' +
        '<div id="opt-prev-' + optDomId + '">' +
          (optUpFn ? '<img src="/local-option-fix/' + encodeURIComponent(optUpFn) + '?t=' + Date.now() + '" style="max-height:90px;border-radius:6px" />' : '') +
        '</div>' +
        '<button class="btn btn-homologate" style="padding:5px 10px;font-size:12px;align-self:flex-start" onclick="homologateOption(\\'' + esc(key) + '\\',\\'' + esc(item.ssot_id || '') + '\\',\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\',\\'' + esc(lt) + '\\',false)">🚀 Homologar Alt. ' + esc(lt) + ' no Supabase</button>' +
      '</div>';
    }
    return '<div class="opt ' + (isOk ? 'correct' : '') + '"><b>' + esc(lt) + ')</b> ' + esc(o.text || '') + (optImgs ? '<div class="opt-imgs">' + optImgs + '</div>' : '') + optFixHtml + '</div>';
  }).join('');

  const mediaHtml = mediaList.map((m, idx) => {
    const uid = esc(key) + '-' + idx;
    return '<div class="img-wrap">' +
      '<img id="img-' + uid + '" src="' + esc(m.display_url) + '" style="filter:saturate(13)" onclick="this.classList.toggle(\\'zoomed\\')" onerror="this.alt=\\'❌ Imagem quebrada ou inacessível: ' + esc(m.original_url) + '\\'" />' +
    '</div>' +
    '<div class="wm-bar">' +
      '<label class="wm-ctrl">Contraste <input id="wm-c-' + uid + '" type="range" min="0" max="100" value="0" oninput="updateWm(\\'' + uid + '\\')" /><span id="wm-cv-' + uid + '">0</span></label>' +
      '<label class="wm-ctrl">Saturação <input id="wm-s-' + uid + '" type="range" min="0" max="100" value="100" oninput="updateWm(\\'' + uid + '\\')" /><span id="wm-sv-' + uid + '">100</span></label>' +
      '<button id="wm-rb-' + uid + '" class="mini-btn" data-on="0" onclick="toggleWmRb(\\'' + uid + '\\')">Negativo R-B</button>' +
      '<button class="mini-btn" onclick="resetWm(\\'' + uid + '\\')">Resetar</button>' +
    '</div>' +
    '<div class="img-tools">' +
      '<span class="tag" style="background:' + (m.is_pre_hygiene ? 'rgba(59,130,246,0.18);color:#93c5fd' : (m.is_local ? 'rgba(34,197,94,0.16);color:#86efac' : 'rgba(245,158,11,0.16);color:#fcd34d')) + '">' + (m.is_pre_hygiene ? '🕰️ Pré-Higienização' : (m.is_local ? '📁 Cópia Local' : '🌐 Remota')) + '</span>' +
      '<div style="display:flex;gap:6px">' +
        '<button class="mini-btn" onclick="openCropModal(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\',' + idx + ',\\'' + esc(m.display_url) + '\\',\\'' + esc(item.code || item.question_id) + '\\')">✂️ Cortar</button>' +
        '<a class="mini-btn" href="' + esc(m.display_url) + '" target="_blank" rel="noopener">Abrir</a>' +
      '</div>' +
    '</div>' +
    '<div class="url-line">' + esc(m.original_url) + '</div>';
  }).join('');

  const cand = item.web_candidate;
  const candAnsHtml = (cand && cand.web_answer_text) ? (
    '<div style="font-size:12px;padding:6px 8px;border-radius:6px;border:1px solid ' +
      (cand.web_answer_matches_local === false ? 'rgba(239,68,68,0.5);background:rgba(239,68,68,0.12);color:#fca5a5' : 'rgba(34,197,94,0.35);background:rgba(34,197,94,0.1);color:#bbf7d0') + '">' +
      '<b>' + (cand.web_answer_matches_local === false ? '⚠️ Divergência de gabarito' : '🎯 Gabarito Web') + ':</b> ' +
      esc((cand.web_answer_matched_letter ? cand.web_answer_matched_letter + ') ' : '') + cand.web_answer_text) +
    '</div>'
  ) : '';
  const candHtml = (state.tab === 'para_correcao' && cand && cand.local_filename) ? (
    '<div style="border:1px solid rgba(34,197,94,0.4);background:rgba(34,197,94,0.06);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap">' +
        '<span class="tag" style="background:rgba(34,197,94,0.2);color:#86efac">🌐 Resgatada Web (' + (cand.words_used || 25) + 'w · opts ' + (cand.matched_options || 0) + '/' + (cand.total_text_options || 0) + ')</span>' +
        '<a class="mini-btn" href="' + esc(cand.page_url || '#') + '" target="_blank" rel="noopener">Fonte</a>' +
      '</div>' +
      '<div class="img-wrap"><img src="/web-candidate/' + encodeURIComponent(cand.local_filename) + '" onclick="event.stopPropagation();this.classList.toggle(\\'zoomed\\')" /></div>' +
      candAnsHtml +
      '<button class="btn btn-approve" style="padding:8px 12px;justify-content:center" onclick="useWebCandidate(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">✅ Usar Resgatada e Homologar</button>' +
    '</div>'
  ) : '';

  const fixArea = state.tab === 'para_correcao' ? (
    candHtml +
    '<div class="dropzone" tabindex="0" ' +
      'ondragover="event.preventDefault();this.classList.add(\\'dragover\\')" ' +
      'ondragleave="this.classList.remove(\\'dragover\\')" ' +
      'ondrop="handleDrop(event,\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')" ' +
      'onpaste="handlePaste(event,\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')" ' +
      'onclick="document.getElementById(\\'file-' + esc(key) + '\\').click()">' +
      '📤 Clique para selecionar, arraste a imagem ou cole (Ctrl+V) aqui (converte p/ WebP)' +
      '<input id="file-' + esc(key) + '" type="file" accept="image/*" style="display:none" onchange="handleFileInput(this,\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')" />' +
    '</div>' +
    '<div id="fix-preview-' + esc(key) + '">' +
      (previewLocal ? '<div class="img-wrap"><img src="' + previewLocal + '" /></div><div class="url-line">✅ WebP local pronto para homologação (' + (item.local_fix.width || '?') + 'x' + (item.local_fix.height || '?') + ')</div>' : '') +
    '</div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 10px;border:1px solid var(--border);border-radius:8px;background:rgba(255,255,255,0.02)" onclick="event.stopPropagation()">' +
      '<label style="font-size:12px;color:var(--muted);font-weight:600">🎯 Alternativa Correta:</label>' +
      '<select id="ans-sel-' + esc(key) + '" style="width:auto;min-width:160px;padding:5px 8px;font-size:12px">' +
        '<option value="">' + (item.correct_answer ? 'Manter atual (' + esc(item.correct_answer) + ')' : 'Selecionar gabarito (opcional)') + '</option>' +
        ['A', 'B', 'C', 'D', 'E'].map(lt => '<option value="' + lt + '"' + (String(item.correct_answer || '').toUpperCase() === lt ? ' selected' : '') + '>' + lt + '</option>').join('') +
      '</select>' +
      '<button class="btn btn-homologate" style="padding:6px 12px;font-size:12px;margin-left:auto" onclick="homologateItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">🚀 Homologar para o Supabase</button>' +
    '</div>'
  ) : '';

  const actionsHtml = state.tab === 'para_correcao'
    ? '<button class="btn btn-homologate" onclick="homologateItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">🚀 Enviar para o Supabase e Homologar</button>' +
      '<button class="btn" style="background:#3f3f46;color:#fff" onclick="revertItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\',\\'pendente\\')">↩️ Reverter p/ Pendente</button>' +
      '<button class="btn btn-approve" onclick="revertItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\',\\'aprovada\\')">✅ Reverter e Aprovar</button>'
    : '<button class="btn btn-approve" onclick="approveItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">✅ Aprovada</button>' +
      '<button class="btn btn-reject" onclick="rejectItem(\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">🛠️ Para Correção (Remover do Supabase)</button>';

  const statusBadge = state.tab === 'alt_images' && optIssue
    ? '<span class="tag" style="background:' +
        (optIssue.triage_status === 'aprovada' ? 'rgba(34,197,94,0.2);color:#86efac' :
         optIssue.triage_status === 'para_correcao' ? 'rgba(239,68,68,0.2);color:#fca5a5' :
         'rgba(148,163,184,0.2);color:#cbd5e1') + '">' +
        (optIssue.triage_status === 'aprovada' ? '✅ Aprovada' :
         optIssue.triage_status === 'para_correcao' ? '🛠️ Para Correção' :
         optIssue.triage_status === 'pendente' ? '⏳ Pendente' : '⚪ Não Triada') +
      '</span>' +
      '<span class="tag" style="background:rgba(168,85,247,0.18);color:#d8b4fe">' + esc((optIssue.issue_types || []).join(', ')) + '</span>'
    : '';

  return '<div class="card ' + (isSel ? 'selected' : '') + '" id="card-' + esc(key) + '" onclick="onCardClick(event,\\'' + esc(item.source_table) + '\\',\\'' + esc(item.question_id) + '\\')">' +
    '<div class="card-head">' +
      '<div class="meta-tags" style="align-items:center">' +
        '<span class="tag"><b>' + esc(item.code || item.question_id) + '</b></span>' +
        '<span class="tag">' + esc(item.source_table) + '</span>' +
        '<span class="tag">' + esc(item.especialidade || 'Sem espec.') + '</span>' +
        '<span class="tag">' + esc(item.institution || item.banca || '') + ' ' + esc(item.year || '') + '</span>' +
        statusBadge +
      '</div>' +
      '<span class="tag">Comentário: ' + esc(item.commentary_tier || 'n/a') + '</span>' +
    '</div>' +
    '<div class="card-body">' +
      '<div class="media-box">' + mediaHtml + fixArea + '</div>' +
      '<div class="stem-box">' +
        '<div class="statement">' + esc(item.statement) + '</div>' +
        '<div class="options">' + optsHtml + '</div>' +
      '</div>' +
    '</div>' +
    '<div class="actions">' +
      '<div class="btn-group">' + actionsHtml + '</div>' +
      '<input id="notes-' + esc(key) + '" placeholder="Observação opcional..." value="' + esc(item.notes) + '" style="max-width:340px" />' +
    '</div>' +
  '</div>';
}

function renderPager(total) {
  document.getElementById('pager').innerHTML =
    '<button class="mini-btn" ' + (state.page <= 1 ? 'disabled' : '') + ' onclick="state.page--;loadData()">← Anterior</button>' +
    '<span style="font-size:13px;color:var(--muted)">Página ' + state.page + ' de ' + state.totalPages + ' (' + total + ' itens)</span>' +
    '<button class="mini-btn" ' + (state.page >= state.totalPages ? 'disabled' : '') + ' onclick="state.page++;loadData()">Próxima →</button>';
}

async function approveItem(source_table, question_id) {
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  pendingHideSet.add(key);
  selectedMap.delete(key);
  document.getElementById('card-' + key)?.remove();
  currentItems = currentItems.filter(it => (it.source_table + '__' + it.question_id) !== key);
  renderBulkBar();
  if (currentItems.length === 0) {
    loadData();
  }
  inFlightCount++;
  const p = fetch('/api/triage/approve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source_table, question_id, notes })
  }).then(async res => {
    const data = await res.json();
    if (!res.ok) showToast(data.error || 'Erro ao aprovar', false);
    else showToast('Aprovada! Disponível para a esteira de comentários.');
  }).catch(() => showToast('Erro de rede ao aprovar', false)).finally(() => {
    inFlightCount--;
    inFlightPromises.delete(p);
    pendingHideSet.delete(key);
    loadStats();
  });
  inFlightPromises.add(p);
}

async function rejectItem(source_table, question_id) {
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  pendingHideSet.add(key);
  selectedMap.delete(key);
  document.getElementById('card-' + key)?.remove();
  currentItems = currentItems.filter(it => (it.source_table + '__' + it.question_id) !== key);
  renderBulkBar();
  if (currentItems.length === 0) {
    loadData();
  }
  inFlightCount++;
  const p = fetch('/api/triage/reject', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source_table, question_id, notes })
  }).then(async res => {
    const data = await res.json();
    if (!res.ok) showToast(data.error || 'Erro ao enviar para correção', false);
    else showToast('Removida do Supabase e movida para "Para Correção".');
  }).catch(() => showToast('Erro de rede ao enviar para correção', false)).finally(() => {
    inFlightCount--;
    inFlightPromises.delete(p);
    pendingHideSet.delete(key);
    loadStats();
  });
  inFlightPromises.add(p);
}

function uploadFileBlob(file, source_table, question_id) {
  const reader = new FileReader();
  reader.onload = async () => {
    const res = await fetch('/api/triage/upload-fix', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_table, question_id, filename: file.name, dataUrl: reader.result })
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.error || 'Erro no upload', false);
    const key = source_table + '__' + question_id;
    document.getElementById('fix-preview-' + key).innerHTML =
      '<div class="img-wrap"><img src="' + data.preview_url + '" /></div>' +
      '<div class="url-line">✅ WebP local pronto (' + data.width + 'x' + data.height + ', ' + Math.round(data.size_bytes/1024) + ' KB)</div>';
    showToast('Imagem convertida para WebP e salva localmente!');
  };
  reader.readAsDataURL(file);
}

function handleFileInput(input, st, qid) {
  if (input.files && input.files[0]) uploadFileBlob(input.files[0], st, qid);
}
function handleDrop(ev, st, qid) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('dragover');
  if (ev.dataTransfer.files && ev.dataTransfer.files[0]) uploadFileBlob(ev.dataTransfer.files[0], st, qid);
}
function handlePaste(ev, st, qid) {
  const items = ev.clipboardData?.items || [];
  for (const it of items) {
    if (it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) uploadFileBlob(f, st, qid);
      break;
    }
  }
}

async function uploadOptionBlob(file, key, letter) {
  const reader = new FileReader();
  reader.onload = async () => {
    const res = await fetch('/api/triage/upload-option-fix', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, letter, dataUrl: reader.result })
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.error || 'Erro no upload da alternativa', false);
    const prev = document.getElementById('opt-prev-' + key + '__' + letter);
    if (prev) prev.innerHTML = '<img src="' + data.preview_url + '" style="max-height:90px;border-radius:6px" />';
    showToast('Alt. ' + letter + ' convertida p/ WebP (' + data.width + 'x' + data.height + ')');
  };
  reader.readAsDataURL(file);
}
function handleOptFileInput(input, key, letter) {
  if (input.files && input.files[0]) uploadOptionBlob(input.files[0], key, letter);
}
function handleOptDrop(ev, key, letter) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('dragover');
  if (ev.dataTransfer.files && ev.dataTransfer.files[0]) uploadOptionBlob(ev.dataTransfer.files[0], key, letter);
}
function handleOptPaste(ev, key, letter) {
  const items = ev.clipboardData?.items || [];
  for (const it of items) {
    if (it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) uploadOptionBlob(f, key, letter);
      break;
    }
  }
}
async function homologateOption(key, ssot_id, source_table, question_id, letter, use_candidate) {
  const res = await fetch('/api/triage/homologate-option', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ key, ssot_id, source_table, question_id, letter, use_candidate })
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Erro ao homologar alternativa', false);
  showToast('✅ Alternativa ' + letter + ' homologada!');
  loadStats();
  loadData();
}

async function homologateItem(source_table, question_id) {
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  const correct_answer = document.getElementById('ans-sel-' + key)?.value || '';
  const res = await fetch('/api/triage/homologate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source_table, question_id, notes, correct_answer })
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Erro ao homologar', false);
  showToast('Homologada! Enviada ao Supabase e liberada para comentários.');
  loadStats();
  loadData();
}

async function useWebCandidate(source_table, question_id) {
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  const correct_answer = document.getElementById('ans-sel-' + key)?.value || '';
  const res = await fetch('/api/triage/use-candidate', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source_table, question_id, notes, correct_answer })
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Erro ao usar candidata web', false);
  showToast('✅ Imagem resgatada homologada no Supabase!');
  loadStats();
  loadData();
}

async function revertItem(source_table, question_id, target_status) {
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  const res = await fetch('/api/triage/revert', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source_table, question_id, target_status, notes })
  });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Erro ao reverter', false);
  showToast(target_status === 'aprovada'
    ? 'Imagem restaurada no Supabase e marcada como Aprovada!'
    : 'Imagem restaurada no Supabase e devolvida para Pendentes!');
  loadData();
}

function updateWm(uid) {
  const img = document.getElementById('img-' + uid);
  if (!img) return;
  const cVal = Number(document.getElementById('wm-c-' + uid)?.value || 0);
  const sVal = Number(document.getElementById('wm-s-' + uid)?.value || 0);
  const rbOn = document.getElementById('wm-rb-' + uid)?.dataset.on === '1';
  document.getElementById('wm-cv-' + uid).textContent = String(cVal);
  document.getElementById('wm-sv-' + uid).textContent = String(sVal);

  const sat = 1 + (sVal * 0.12);
  const t = cVal / 100;
  const bright = 1 - (0.485 * Math.pow(t, 0.7));
  const cont = 1 + (t * t) * 16;
  const parts = [];
  if (sVal > 0) parts.push('saturate(' + sat.toFixed(2) + ')');
  if (cVal > 0) {
    parts.push('brightness(' + bright.toFixed(3) + ')');
    parts.push('contrast(' + cont.toFixed(2) + ')');
  }
  if (rbOn) parts.push('url(#wm-rb-filter)');
  img.style.filter = parts.join(' ');
}

function toggleWmRb(uid) {
  const btn = document.getElementById('wm-rb-' + uid);
  if (!btn) return;
  const next = btn.dataset.on === '1' ? '0' : '1';
  btn.dataset.on = next;
  btn.classList.toggle('active', next === '1');
  updateWm(uid);
}

function resetWm(uid) {
  const c = document.getElementById('wm-c-' + uid);
  const s = document.getElementById('wm-s-' + uid);
  const rb = document.getElementById('wm-rb-' + uid);
  if (c) c.value = 0;
  if (s) s.value = 100;
  if (rb) { rb.dataset.on = '0'; rb.classList.remove('active'); }
  updateWm(uid);
}

function onCardClick(ev, source_table, question_id) {
  if (ev.target.closest('button, a, input, select, textarea, label, .wm-bar, .dropzone, .img-wrap img')) return;
  const k = source_table + '__' + question_id;
  const nextChecked = !selectedMap.has(k);
  if (nextChecked) selectedMap.set(k, { source_table, question_id });
  else selectedMap.delete(k);
  const card = document.getElementById('card-' + k);
  if (card) card.classList.toggle('selected', nextChecked);
  renderBulkBar();
}

function selectAllPage() {
  for (let i = 0; i < currentItems.length; i++) {
    const it = currentItems[i];
    const k = it.source_table + '__' + it.question_id;
    selectedMap.set(k, { source_table: it.source_table, question_id: it.question_id });
    const card = document.getElementById('card-' + k);
    if (card) card.classList.add('selected');
  }
  renderBulkBar();
}

function clearSelection() {
  selectedMap.clear();
  document.querySelectorAll('.card.selected').forEach(c => c.classList.remove('selected'));
  renderBulkBar();
}

function renderBulkBar() {
  const n = selectedMap.size;
  const cntEl = document.getElementById('sel-count');
  const actEl = document.getElementById('bulk-actions');
  if (cntEl) cntEl.textContent = n + (n === 1 ? ' selecionada' : ' selecionadas');
  if (!actEl) return;
  if (n === 0) {
    actEl.innerHTML = '';
    return;
  }
  if (state.tab === 'para_correcao') {
    actEl.innerHTML =
      '<button class="btn" style="background:#3f3f46;color:#fff;padding:7px 12px" onclick="runBulk(\\'revert_pendente\\')">↩️ Reverter p/ Pendente (' + n + ')</button>' +
      '<button class="btn btn-approve" style="padding:7px 12px" onclick="runBulk(\\'revert_aprovada\\')">✅ Reverter e Aprovar (' + n + ')</button>';
  } else {
    actEl.innerHTML =
      '<button class="btn btn-approve" style="padding:7px 12px" onclick="runBulk(\\'approve\\')">✅ Aprovar (' + n + ')</button>' +
      '<button class="btn btn-reject" style="padding:7px 12px" onclick="runBulk(\\'reject\\')">🛠️ Para Correção (' + n + ')</button>';
  }
}

async function runBulk(action) {
  const items = Array.from(selectedMap.values());
  if (items.length === 0) return;

  const keys = items.map(it => it.source_table + '__' + it.question_id);
  keys.forEach(k => {
    pendingHideSet.add(k);
    document.getElementById('card-' + k)?.remove();
  });
  const keySet = new Set(keys);
  currentItems = currentItems.filter(it => !keySet.has(it.source_table + '__' + it.question_id));
  selectedMap.clear();
  renderBulkBar();

  // Já avança para a próxima página imediatamente enquanto salva em segundo plano
  if (currentItems.length === 0) {
    loadData();
  }

  inFlightCount++;
  showToast('⏳ Salvando ' + items.length + ' questões em segundo plano...');
  const p = fetch('/api/triage/bulk', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, items })
  }).then(async res => {
    const data = await res.json();
    if (!res.ok) showToast(data.error || 'Erro na ação em lote', false);
    else showToast('✅ Lote salvo: ' + data.processed + ' processadas' + (data.failed ? (', ' + data.failed + ' falhas') : '') + '.');
  }).catch(() => {
    showToast('Erro de rede ao processar lote', false);
  }).finally(() => {
    inFlightCount--;
    inFlightPromises.delete(p);
    keys.forEach(k => pendingHideSet.delete(k));
    loadStats();
  });
  inFlightPromises.add(p);
}

async function undoLast() {
  if (inFlightPromises.size > 0) {
    showToast('⏳ Aguardando salvamento atual para desfazer...');
    await Promise.allSettled(Array.from(inFlightPromises));
  }
  const res = await fetch('/api/triage/undo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  const data = await res.json();
  if (!res.ok) return showToast(data.error || 'Nada para desfazer', false);
  showToast('↩️ Desfeito (' + data.restored + (data.restored === 1 ? ' questão restaurada' : ' questões restauradas') + ' no Supabase)!');
  loadData();
}

document.addEventListener('keydown', ev => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z' && !ev.shiftKey) {
    if (ev.target && ev.target.closest('input, textarea, select')) return;
    ev.preventDefault();
    undoLast();
  }
});

let cropCtx = null;
let cropRectNorm = { x: 0, y: 0, width: 1, height: 1 };
let cropDragStart = null;

function openCropModal(source_table, question_id, image_idx, display_url, code) {
  cropCtx = { source_table, question_id, image_idx };
  document.getElementById('crop-code').textContent = code;
  const img = document.getElementById('crop-img');
  img.src = display_url;
  presetCrop(0, 0, 1, 1);
  document.getElementById('crop-modal').classList.add('open');
}

function closeCropModal() {
  document.getElementById('crop-modal').classList.remove('open');
  cropCtx = null;
}

function presetCrop(x, y, width, height) {
  cropRectNorm = { x, y, width, height };
  updateCropRectUI();
}

function updateCropRectUI() {
  const el = document.getElementById('crop-rect');
  const info = document.getElementById('crop-info');
  el.style.left = (cropRectNorm.x * 100).toFixed(2) + '%';
  el.style.top = (cropRectNorm.y * 100).toFixed(2) + '%';
  el.style.width = (cropRectNorm.width * 100).toFixed(2) + '%';
  el.style.height = (cropRectNorm.height * 100).toFixed(2) + '%';
  info.textContent = 'Seleção: ' + Math.round(cropRectNorm.width * 100) + '% × ' + Math.round(cropRectNorm.height * 100) + '%';
}

(function bindCropStage() {
  const stage = document.getElementById('crop-stage');
  if (!stage) return;
  const getRel = ev => {
    const r = stage.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
    return { x, y };
  };
  stage.addEventListener('pointerdown', ev => {
    stage.setPointerCapture(ev.pointerId);
    cropDragStart = getRel(ev);
    presetCrop(cropDragStart.x, cropDragStart.y, 0.01, 0.01);
  });
  stage.addEventListener('pointermove', ev => {
    if (!cropDragStart) return;
    const cur = getRel(ev);
    const x = Math.min(cropDragStart.x, cur.x);
    const y = Math.min(cropDragStart.y, cur.y);
    const width = Math.max(0.02, Math.abs(cur.x - cropDragStart.x));
    const height = Math.max(0.02, Math.abs(cur.y - cropDragStart.y));
    presetCrop(x, y, Math.min(1 - x, width), Math.min(1 - y, height));
  });
  stage.addEventListener('pointerup', () => { cropDragStart = null; });
})();

async function submitCrop(approve) {
  if (!cropCtx) return;
  const { source_table, question_id, image_idx } = cropCtx;
  const key = source_table + '__' + question_id;
  const notes = document.getElementById('notes-' + key)?.value || '';
  const payload = { source_table, question_id, image_idx, crop: cropRectNorm, approve, notes };
  closeCropModal();

  if (approve) {
    pendingHideSet.add(key);
    selectedMap.delete(key);
    document.getElementById('card-' + key)?.remove();
    currentItems = currentItems.filter(it => (it.source_table + '__' + it.question_id) !== key);
    renderBulkBar();
    if (currentItems.length === 0) loadData();
  }

  showToast('✂️ Aplicando corte e enviando para o Supabase...');
  try {
    const res = await fetch('/api/triage/crop', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) return showToast(data.error || 'Erro ao recortar', false);
    if (approve) {
      showToast('✅ Imagem recortada, enviada ao Supabase e Aprovada!');
    } else {
      const imgEl = document.getElementById('img-' + key + '-' + image_idx);
      if (imgEl) imgEl.src = data.public_url;
      showToast('✂️ Corte aplicado e salvo no Supabase! Pode aprovar quando quiser.');
    }
  } catch {
    showToast('Erro de rede ao recortar imagem', false);
  } finally {
    if (approve) pendingHideSet.delete(key);
    loadStats();
  }
}

loadData();
</script>
</body>
</html>`;

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML_UI);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/local-pre') {
      const qid = url.searchParams.get('qid') || '';
      const code = url.searchParams.get('code') || '';
      const idx = Math.max(0, parseInt(url.searchParams.get('idx') || '0', 10));
      const files = resolvePreHygieneFiles(qid, code);
      const localPath = files && files[idx];
      if (!localPath || !fs.existsSync(localPath)) {
        res.writeHead(404);
        res.end('Pre-hygiene image not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': getMimeType(localPath), 'Cache-Control': 'no-store' });
      fs.createReadStream(localPath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/local-cache') {
      const targetUrl = url.searchParams.get('url') || '';
      const localPath = resolveLocalImageForUrl(targetUrl);
      if (!localPath || !fs.existsSync(localPath)) {
        res.writeHead(404);
        res.end('Local cache not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': getMimeType(localPath), 'Cache-Control': 'no-store' });
      fs.createReadStream(localPath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/web-candidate/')) {
      const fileName = path.basename(decodeURIComponent(url.pathname.slice('/web-candidate/'.length)));
      const filePath = path.join(WEB_CANDIDATES_DIR, fileName);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/local-fix/')) {
      const fileName = path.basename(decodeURIComponent(url.pathname.slice('/local-fix/'.length)));
      const filePath = path.join(UPLOADS_DIR, fileName);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/option-candidate/')) {
      const fileName = path.basename(decodeURIComponent(url.pathname.slice('/option-candidate/'.length)));
      const filePath = path.join(OPTION_CANDIDATES_DIR, fileName);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname.startsWith('/local-option-fix/')) {
      const fileName = path.basename(decodeURIComponent(url.pathname.slice('/local-option-fix/'.length)));
      const filePath = path.join(OPTION_UPLOADS_DIR, fileName);
      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'no-store' });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/triage/stats') {
      return sendJson(res, 200, getStats());
    }
    if (req.method === 'GET' && url.pathname === '/api/triage/list') {
      return sendJson(res, 200, listItems(url.searchParams));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/approve') {
      const body = await readBody(req);
      const snap = snapshotItemState(body.source_table, body.question_id);
      const out = await handleApprove(body);
      pushUndoBatch([snap]);
      return sendJson(res, 200, out);
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/reject') {
      const body = await readBody(req);
      const snap = snapshotItemState(body.source_table, body.question_id);
      const out = await handleReject(body);
      pushUndoBatch([snap]);
      return sendJson(res, 200, out);
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/upload-fix') {
      return sendJson(res, 200, await handleUploadFix(await readBody(req)));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/upload-option-fix') {
      return sendJson(res, 200, await handleUploadOptionFix(await readBody(req)));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/homologate-option') {
      return sendJson(res, 200, await handleHomologateOption(await readBody(req)));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/homologate') {
      return sendJson(res, 200, await handleHomologate(await readBody(req)));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/use-candidate') {
      const { source_table, question_id, notes = '', correct_answer = '' } = await readBody(req);
      const key = `${source_table}__${question_id}`;
      const srcPath = path.join(WEB_CANDIDATES_DIR, `${key}.webp`);
      if (!fs.existsSync(srcPath)) throw new Error('Candidata web não encontrada no disco');
      fs.copyFileSync(srcPath, path.join(UPLOADS_DIR, `${key}.webp`));
      return sendJson(res, 200, await handleHomologate({ source_table, question_id, notes, correct_answer }));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/revert') {
      return sendJson(res, 200, await handleRevert(await readBody(req)));
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/crop') {
      const body = await readBody(req);
      const snap = snapshotItemState(body.source_table, body.question_id);
      const out = await handleCrop(body);
      pushUndoBatch([snap]);
      return sendJson(res, 200, out);
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/undo') {
      return sendJson(res, 200, await handleUndo());
    }
    if (req.method === 'POST' && url.pathname === '/api/triage/bulk') {
      const { action, items = [] } = await readBody(req);
      if (!Array.isArray(items) || items.length === 0) throw new Error('Nenhum item selecionado');
      const snaps = items.map(it => snapshotItemState(it.source_table, it.question_id)).filter(Boolean);
      let processed = 0;
      let failed = 0;
      const errors = [];
      const CONCURRENCY = 5;
      for (let i = 0; i < items.length; i += CONCURRENCY) {
        const chunk = items.slice(i, i + CONCURRENCY);
        await Promise.all(chunk.map(async it => {
          try {
            if (action === 'approve') await handleApprove(it);
            else if (action === 'reject') await handleReject(it);
            else if (action === 'revert_pendente') await handleRevert({ ...it, target_status: 'pendente' });
            else if (action === 'revert_aprovada') await handleRevert({ ...it, target_status: 'aprovada' });
            else throw new Error('Ação em lote inválida');
            processed++;
          } catch (err) {
            failed++;
            errors.push(`${it.question_id}: ${err.message}`);
          }
        }));
      }
      if (processed > 0) pushUndoBatch(snaps);
      return sendJson(res, 200, { ok: true, processed, failed, errors });
    }

    sendJson(res, 404, { error: 'Rota não encontrada' });
  } catch (err) {
    sendJson(res, 400, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`🚀 Servidor de Triagem & Homologação de Imagens ativo em http://localhost:${PORT}`);
});
