#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function resolveImageRef(ref) {
  const t = String(ref || '').trim();
  if (!t) return '';
  if (t.startsWith('/storage/questoes/')) {
    const rel = t.replace(/^\/storage\/questoes\//, '');
    const base = path.basename(rel);
    const candidates = [
      path.resolve('data', rel),
      path.resolve('data/imagens_convertidas_webp', base),
      path.resolve('data/imagens_resgatadas_gate6', base),
      path.resolve('data/imagens_banco_geral', base),
      path.resolve('data/imagens_higienizadas_medq', base),
      path.resolve('public', t.replace(/^\//, ''))
    ];
    for (const c of candidates) if (fs.existsSync(c)) return c;
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (sbUrl) return `${sbUrl}/storage/v1/object/public/questoes/${rel}`;
  }
  return t;
}

function isImagePathText(text) {
  const t = String(text || '').trim();
  return (t.startsWith('http://') || t.startsWith('https://') || t.startsWith('/images/') || t.startsWith('/storage/questoes/')) &&
    /\.(webp|png|jpe?g|gif)(\?.*)?$/i.test(t);
}

const PORT = 3341;
const STATE_PATH = path.resolve('data/backups/produce_images_state.json');

const env = {};
if (fs.existsSync('.env.local')) {
  for (const l of fs.readFileSync('.env.local', 'utf8').split('\n')) {
    const t = l.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i > 0) env[t.slice(0, i).trim()] = l.slice(i + 1).trim().replace(/^['"]|['"]$/g, '');
  }
}

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY || env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const esc = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const mdBold = s => esc(s).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');

function parseCommentaryBlocks(comm) {
  const txt = String(comm || '').trim();
  const mainMatch = txt.match(/Principal Motivo de Erro:\s*\n([\s\S]*?)(?:\n\nTake-Home Message:|$)/i);
  const thMatch = txt.match(/Take-Home Message:\s*\n([\s\S]*?)(?:\n\n(?:Evolu|Refer)|$)/i);
  const body = txt.split(/\n\nPrincipal Motivo de Erro:/i)[0].trim();
  return {
    body,
    armadilha: mainMatch ? mainMatch[1].trim() : '',
    takeHome: thMatch ? thMatch[1].trim() : ''
  };
}

let cachedRows = null;

async function loadLast50() {
  if (cachedRows) return cachedRows;
  const st = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  const entries = Object.entries(st.visuallyVerified || {}).slice(-50);
  const ids = entries.map(([id]) => id);
  const byId = new Map();

  for (let i = 0; i < ids.length; i += 25) {
    const { data, error } = await supabase
      .from('questions_direto')
      .select('id,code,institution,banca,year,especialidade,tema,correct_answer,is_anulada,statement,options,commentary,images')
      .in('id', ids.slice(i, i + 25));
    if (error) throw error;
    for (const r of data || []) byId.set(r.id, r);
  }

  cachedRows = entries
    .map(([id, meta], idx) => ({ idx: idx + 1, meta, q: byId.get(id) }))
    .filter(x => x.q);
  return cachedRows;
}

function renderHtml(rows) {
  const cards = rows.map(({ idx, meta, q }) => {
    const blocks = parseCommentaryBlocks(q.commentary);
    const imgs = (Array.isArray(q.images) ? q.images : []).map(u => {
      const src = u.startsWith('http') ? u : `/local-img?ref=${encodeURIComponent(u)}`;
      return `<img class="stmt-img" src="${src}" alt="Imagem ${esc(q.code)}" loading="lazy" />`;
    }).join('');

    const optsHtml = (Array.isArray(q.options) ? q.options : []).map(o => {
      const isAns = String(o.letter || '').toUpperCase() === String(q.correct_answer || '').toUpperCase();
      const optMedia = isImagePathText(o.text)
        ? `<img class="opt-img" src="/local-img?ref=${encodeURIComponent(o.text)}" alt="Alt ${esc(o.letter)}" loading="lazy" />`
        : `<div class="opt-txt">${mdBold(o.text || '')}</div>`;
      return `
        <div class="opt ${isAns ? 'correct' : ''}">
          <div class="opt-head">
            <span class="letter">${esc(o.letter)}</span>
            ${isAns ? '<span class="tag-ok">Gabarito Oficial</span>' : ''}
          </div>
          ${optMedia}
          <p class="opt-exp">${mdBold(o.explanation || '')}</p>
        </div>
      `;
    }).join('');

    return `
      <section class="card">
        <div class="card-top">
          <div>
            <h2>#${idx} · ${esc(q.code)}</h2>
            <div class="meta">${esc(q.banca || q.institution)} (${esc(q.year)}) · ${esc(q.especialidade)} · ${esc(q.tema)} · Modelo: <code>${esc(meta.model || '')}</code></div>
          </div>
          <span class="badge">Gabarito: ${esc(q.correct_answer)}</span>
        </div>
        <div class="grid-main">
          <div class="col-img">
            <div class="label">Imagem(ns)</div>
            ${imgs || '<div class="muted">Sem imagem</div>'}
            ${meta.imageAnalysis ? `<div class="box-analysis"><div class="label">Leitura Visual</div><p>${mdBold(meta.imageAnalysis)}</p></div>` : ''}
          </div>
          <div class="col-text">
            <div class="label">Enunciado</div>
            <p class="stmt">${mdBold(q.statement || '')}</p>
            <div class="label">Comentário Padrão-Ouro</div>
            <p class="comm">${mdBold(blocks.body)}</p>
            <div class="sub-box"><div class="label">Principal Motivo de Erro (Armadilha)</div><p>${mdBold(blocks.armadilha)}</p></div>
            <div class="sub-box takehome"><div class="label">Take-Home Message</div><p>${mdBold(blocks.takeHome)}</p></div>
          </div>
        </div>
        <div class="label" style="margin-top:16px">Alternativas &amp; Justificativas</div>
        <div class="opts-grid">${optsHtml}</div>
      </section>
    `;
  }).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>50 Questões com Imagens · Padrão Ouro</title>
<style>
  :root { --bg:#0b0f14; --card:#121821; --border:#232d3b; --text:#e6edf3; --muted:#8b9bb0; --ok:#22c55e; --accent:#38bdf8; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:Inter,system-ui,-apple-system,sans-serif; background:var(--bg); color:var(--text); line-height:1.55; padding:24px; }
  header { max-width:1280px; margin:0 auto 24px; border-bottom:1px solid var(--border); padding-bottom:14px; }
  h1 { margin:0; font-size:20px; }
  .summary { color:var(--muted); font-size:13px; margin-top:4px; }
  main { max-width:1280px; margin:0 auto; display:flex; flex-direction:column; gap:24px; }
  .card { background:var(--card); border:1px solid var(--border); border-radius:14px; padding:20px; }
  .card-top { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:16px; }
  h2 { margin:0; font-size:17px; color:#fff; }
  .meta { font-size:13px; color:var(--muted); margin-top:2px; }
  .badge { font-size:12px; font-weight:700; padding:6px 12px; border-radius:999px; background:rgba(34,197,94,0.14); color:#4ade80; border:1px solid rgba(34,197,94,0.35); }
  .grid-main { display:grid; grid-template-columns:360px 1fr; gap:20px; }
  @media (max-width:900px){ .grid-main{ grid-template-columns:1fr; } }
  .label { font-size:11px; text-transform:uppercase; letter-spacing:0.06em; color:var(--accent); font-weight:700; margin-bottom:6px; }
  .stmt-img { width:100%; max-height:320px; object-fit:contain; background:#070a0e; border:1px solid var(--border); border-radius:10px; padding:6px; margin-bottom:8px; }
  .box-analysis { margin-top:8px; background:rgba(56,189,248,0.07); border:1px solid rgba(56,189,248,0.22); border-radius:10px; padding:12px; font-size:13px; }
  .stmt { font-size:13.5px; color:#c8d3e0; margin:0 0 14px; }
  .comm { font-size:14.5px; margin:0 0 14px; }
  .sub-box { background:#0d121a; border:1px solid var(--border); border-radius:10px; padding:12px; margin-bottom:10px; font-size:13.5px; }
  .sub-box.takehome { border-color:rgba(34,197,94,0.3); background:rgba(34,197,94,0.05); }
  .sub-box p, .box-analysis p { margin:0; }
  .opts-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:12px; }
  .opt { background:#0d121a; border:1px solid var(--border); border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:8px; }
  .opt.correct { border-color:rgba(34,197,94,0.6); background:rgba(34,197,94,0.07); }
  .opt-head { display:flex; align-items:center; gap:8px; }
  .letter { width:24px; height:24px; border-radius:6px; background:#1e293b; display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:13px; }
  .tag-ok { font-size:11px; color:#4ade80; font-weight:600; }
  .opt-img { width:100%; height:140px; object-fit:contain; background:#070a0e; border-radius:8px; border:1px solid var(--border); }
  .opt-txt { font-size:13px; color:#cbd5e1; }
  .opt-exp { margin:0; font-size:13px; color:#e2e8f0; }
  strong { color:#fff; }
</style>
</head>
<body>
  <header>
    <h1>50 Questões com Imagens · Produzidas Hoje à Noite</h1>
    <div class="summary">Visualização completa: Imagem + Enunciado + Gabarito + Comentário Padrão-Ouro + Armadilha + Take-Home Message + Justificativas</div>
  </header>
  <main>${cards}</main>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    if (u.pathname === '/' || u.pathname === '/index.html') {
      const rows = await loadLast50();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderHtml(rows));
      return;
    }
    if (u.pathname === '/local-img') {
      const ref = u.searchParams.get('ref') || '';
      const resolved = resolveImageRef(ref);
      if (resolved.startsWith('http')) {
        res.writeHead(302, { Location: resolved });
        res.end();
        return;
      }
      if (resolved && fs.existsSync(resolved)) {
        res.writeHead(200, { 'Content-Type': 'image/webp' });
        fs.createReadStream(resolved).pipe(res);
        return;
      }
    }
    res.writeHead(404);
    res.end('Not found');
  } catch (err) {
    res.writeHead(500);
    res.end(err.message);
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`🖼️ Visualizador das 50 questões rodando em http://localhost:${PORT}`);
});
