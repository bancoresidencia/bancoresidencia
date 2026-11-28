#!/usr/bin/env node
/**
 * Auditoria global de imagens quebradas ou placeholders nas alternativas (options).
 * Varre todo o banco (questions_curated_staging + image_triage_questions) e cruza
 * com image_triage_items para identificar se cada questão já está:
 *   - aprovada
 *   - para_correcao
 *   - pendente
 *   - nao_triada
 *
 * Gera: data/images_para_correcao/option_image_issues.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const OUT_PATH = path.resolve('data/images_para_correcao/option_image_issues.json');

const LOCAL_MEDIA_DIRS = [
  path.resolve('data/imagens_medq_originais'),
  path.resolve('data/imagens_convertidas_webp'),
  path.resolve('data/imagens_resgatadas_gate6'),
  path.resolve('data/imagens_provaderesidencia'),
  path.resolve('data/sanar_media/webp'),
  path.resolve('data/extracted_images_webp'),
  path.resolve('public/images/questoes')
];

const rePlaceholderOpt = /^\s*(?:\[\s*(?:ver\s+)?(?:imagem|figura|foto|gr[áa]fico|quadro|esquema)[^\]]*\]|\(?\s*(?:ver\s+)?(?:a\s+)?(?:imagem|figura|foto|gr[áa]fico|quadro|esquema)(?:\s+(?:abaixo|acima|ao\s+lado|\d+|[a-e]))?\s*\)?\.?)\s*$/i;
const reContainsVerImg = /\bver\s+(?:a\s+)?(?:imagem|figura)\b|\[\s*(?:imagem|figura)\b/i;

function parseJsonSafe(raw, fallback = []) {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function buildOptFileIndex() {
  const idx = new Set();
  for (const dir of LOCAL_MEDIA_DIRS) {
    if (!fs.existsSync(dir)) continue;
    const walk = d => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        if (entry.isDirectory()) walk(path.join(d, entry.name));
        else if (/\.(webp|png|jpe?g|gif|bmp)$/i.test(entry.name)) {
          idx.add(entry.name);
          const optMatch = entry.name.match(/([A-Z0-9-]+_opt_[A-Z])\.(?:webp|png|jpe?g|gif|bmp)$/i);
          if (optMatch) idx.add(optMatch[1].toUpperCase());
        }
      }
    };
    walk(dir);
  }
  return idx;
}

export function analyzeQuestionOptions(optionsRaw, code, localIdx) {
  const opts = parseJsonSafe(optionsRaw, []);
  if (!Array.isArray(opts) || opts.length === 0) return null;

  const affectedOptions = [];
  const issueTypes = new Set();

  for (const o of opts) {
    if (!o || typeof o !== 'object') continue;
    const letter = String(o.letter || '').toUpperCase().trim();
    const rawText = String(o.text || o.label || o.content || '');
    const cleanText = rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    const optReasons = [];
    const brokenUrls = [];

    const hasLocalOpt = code && letter && localIdx.has(`${String(code).toUpperCase()}_OPT_${letter}`);

    // 1. Check placeholder texts ("(VER IMAGEM)", "Figura 1.", etc.)
    if (rePlaceholderOpt.test(cleanText) || reContainsVerImg.test(cleanText)) {
      if (!hasLocalOpt) {
        optReasons.push('placeholder_text');
        issueTypes.add('placeholder_text');
      }
    }

    // 2. Check URLs in image / image_url / images / text
    const candidates = [];
    if (typeof o.image === 'string' && o.image.trim()) candidates.push(o.image.trim());
    if (typeof o.image_url === 'string' && o.image_url.trim()) candidates.push(o.image_url.trim());
    if (Array.isArray(o.images)) {
      for (const u of o.images) if (typeof u === 'string' && u.trim()) candidates.push(u.trim());
    }
    const urlMatches = rawText.match(/https?:\/\/[^"'\s>\\]+/gi) || [];
    for (const u of [...candidates, ...urlMatches]) {
      const cleanU = u.split('?')[0].trim();
      const base = path.basename(cleanU);
      const isSupabaseImg = cleanU.includes('supabase.co/storage') && /\.(webp|png|jpe?g|gif|svg)/i.test(cleanU);
      const hasLocal = hasLocalOpt || localIdx.has(base);

      if (/medevo\.com\.br/i.test(cleanU) && !hasLocal) {
        optReasons.push('medevo_blocked');
        issueTypes.add('medevo_blocked');
        brokenUrls.push(u);
      } else if (/^https?:\/\//i.test(cleanU) && !isSupabaseImg && !hasLocal && /\.(webp|png|jpe?g|gif|svg)|\/images?\//i.test(cleanU)) {
        optReasons.push('external_url');
        issueTypes.add('external_url');
        brokenUrls.push(u);
      }
    }

    if (/<img\b/i.test(rawText) && !hasLocalOpt && brokenUrls.length === 0) {
      optReasons.push('broken_img_tag');
      issueTypes.add('broken_img_tag');
    }

    if (optReasons.length > 0) {
      affectedOptions.push({
        letter,
        text_preview: cleanText.slice(0, 120),
        reasons: optReasons,
        broken_urls: brokenUrls
      });
    }
  }

  if (affectedOptions.length === 0) return null;
  return {
    issue_types: Array.from(issueTypes),
    affected_options: affectedOptions
  };
}

export function runAuditOptionImages() {
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const localIdx = buildOptFileIndex();

  const triageByKey = new Map();
  const triageByCode = new Map();
  const triageByQid = new Map();
  for (const r of db.prepare(`
    SELECT i.source_table, i.question_id, i.status, i.notes, i.reviewed_at,
           q.code, q.institution, q.banca, q.year, q.especialidade, q.tema,
           q.statement, q.options, q.correct_answer, q.commentary_tier, q.images
    FROM image_triage_items i
    JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
  `).all()) {
    const k = `${r.source_table}__${r.question_id}`;
    triageByKey.set(k, r);
    if (r.code && !triageByCode.has(r.code)) triageByCode.set(r.code, r);
    if (!triageByQid.has(r.question_id)) triageByQid.set(r.question_id, r);
  }

  const ssotCleanMap = new Map();
  for (const m of db.prepare('SELECT ssot_id, clean_id FROM ssot_id_mapping WHERE is_primary = 1').all()) {
    ssotCleanMap.set(m.ssot_id, m.clean_id);
  }

  const results = new Map();

  // 1. Scan image_triage_questions first (catches live medevo URLs not yet synced to staging)
  for (const r of triageByKey.values()) {
    const analysis = analyzeQuestionOptions(r.options, r.code, localIdx);
    if (!analysis) continue;
    const dedupKey = r.code || `${r.source_table}__${r.question_id}`;
    results.set(dedupKey, {
      key: `${r.source_table}__${r.question_id}`,
      ssot_id: null,
      source_table: r.source_table,
      question_id: r.question_id,
      code: r.code || r.question_id,
      institution: r.institution,
      banca: r.banca,
      year: r.year,
      especialidade: r.especialidade,
      tema: r.tema,
      statement: r.statement,
      options: parseJsonSafe(r.options, []),
      correct_answer: r.correct_answer,
      commentary_tier: r.commentary_tier,
      images: parseJsonSafe(r.images, []),
      triage_status: r.status,
      issue_types: analysis.issue_types,
      affected_options: analysis.affected_options
    });
  }

  // 2. Scan entire questions_curated_staging (254k+)
  const stagingRows = db.prepare(`
    SELECT id, code, institution, banca, year, especialidade, tema,
           statement, options, correct_answer, commentary_tier, images, source_tables
    FROM questions_curated_staging
    WHERE options IS NOT NULL
  `).all();

  for (const r of stagingRows) {
    const analysis = analyzeQuestionOptions(r.options, r.code, localIdx);
    if (!analysis) continue;
    const dedupKey = r.code || r.id;
    const srcTables = parseJsonSafe(r.source_tables, []);
    const cleanId = ssotCleanMap.get(r.id) || String(r.id).replace(/^questions_expansion_(?:direto|r_plus|revalida|titulo_especialista)_/, '').replace(/^questions_/, '');
    const triage = (r.code && triageByCode.get(r.code)) || triageByQid.get(cleanId) || null;
    const sourceTable = triage?.source_table || srcTables[0] || 'questions';
    const questionId = triage?.question_id || cleanId;

    if (results.has(dedupKey)) {
      const existing = results.get(dedupKey);
      existing.ssot_id = r.id;
      for (const t of analysis.issue_types) {
        if (!existing.issue_types.includes(t)) existing.issue_types.push(t);
      }
      continue;
    }

    results.set(dedupKey, {
      key: `${sourceTable}__${questionId}`,
      ssot_id: r.id,
      source_table: sourceTable,
      question_id: questionId,
      code: r.code || questionId,
      institution: r.institution,
      banca: r.banca,
      year: r.year,
      especialidade: r.especialidade,
      tema: r.tema,
      statement: r.statement,
      options: parseJsonSafe(r.options, []),
      correct_answer: r.correct_answer,
      commentary_tier: r.commentary_tier,
      images: parseJsonSafe(r.images, []),
      triage_status: triage ? triage.status : 'nao_triada',
      issue_types: analysis.issue_types,
      affected_options: analysis.affected_options
    });
  }

  const items = Array.from(results.values()).sort((a, b) => (b.year || 0) - (a.year || 0) || String(a.code).localeCompare(String(b.code)));
  const summary = {
    total: items.length,
    by_triage_status: {},
    by_issue_type: {}
  };
  for (const it of items) {
    summary.by_triage_status[it.triage_status] = (summary.by_triage_status[it.triage_status] || 0) + 1;
    for (const t of it.issue_types) {
      summary.by_issue_type[t] = (summary.by_issue_type[t] || 0) + 1;
    }
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify({ updated_at: new Date().toISOString(), summary, items }, null, 2));
  db.close();
  return { summary, items };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const { summary } = runAuditOptionImages();
  console.log('🔎 Auditoria de Imagens nas Alternativas concluída:');
  console.log(JSON.stringify(summary, null, 2));
}
