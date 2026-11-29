"""Live localhost dashboard (`http://localhost:3345`) to monitor Wave 1 & Wave 2 exam collection."""

from __future__ import annotations

import json
import mimetypes
import sqlite3
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .config import IMAGES_WEBP_DIR, STAGING_DB_PATH
from .db import get_conn

WAVE1_INSTITUTIONS = {
    "USP-RP", "UNICAMP", "UNIFESP", "PSU-MG", "PSU-GO", "SUS-BA", "AMRIGS",
    "FAMERP", "IAMSPE", "FMJ", "FMABC", "HIAE", "HCPA", "UFCSPA", "SCMBH",
    "Santa Casa - RP", "PUC-SP", "PUC-PR", "UEL", "EMESCAM", "FCM-MG",
    "HNMD", "ENARE", "Santa Casa - LIMEIRA", "HPP", "IDPC", "FHSL", "HCOR",
    "PSU ES SUL", "PRMMT", "SMS-JP",
}

HTML_PAGE = r"""<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Banco Residência — Monitor de Coleta Ao Vivo (2027)</title>
<style>
  :root {
    --bg: #0f1115; --surface: #161a22; --surface-2: #1d232e; --border: #2a3241;
    --text: #eef2f7; --muted: #9aa5b6; --teal: #14b8a6; --amber: #f59e0b;
    --rose: #f43f5e; --emerald: #10b981; --sky: #38bdf8;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
  header { padding: 18px 28px; border-bottom: 1px solid var(--border); background: var(--surface); display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
  h1 { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
  .sub { color: var(--muted); font-size: 13px; margin-top: 3px; }
  .pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; border: 1px solid var(--border); background: var(--surface-2); }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--emerald); animation: pulse 1.8s infinite; }
  @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.35; } }
  main { max-width: 1460px; margin: 0 auto; padding: 20px 28px 48px; }
  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; margin-bottom: 20px; }
  .kpi { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; }
  .kpi .lbl { color: var(--muted); font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; }
  .kpi .val { font-size: 26px; font-weight: 700; margin-top: 6px; font-variant-numeric: tabular-nums; }
  .kpi .hint { color: var(--muted); font-size: 12px; margin-top: 4px; }
  .tabs { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; align-items: center; }
  .tab { background: var(--surface); color: var(--muted); border: 1px solid var(--border); padding: 8px 14px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer; }
  .tab.active { background: var(--teal); color: #052e2b; border-color: var(--teal); }
  .search { margin-left: auto; background: var(--surface); color: var(--text); border: 1px solid var(--border); padding: 8px 12px; border-radius: 8px; font-size: 13px; min-width: 240px; }
  .card { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; overflow: hidden; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: left; padding: 11px 12px; color: var(--muted); font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid var(--border); background: var(--surface-2); }
  td { padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: middle; font-variant-numeric: tabular-nums; }
  tr:hover td { background: rgba(255,255,255,0.02); }
  .badge { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 11px; font-weight: 600; }
  .b-ok { background: rgba(16,185,129,0.16); color: #34d399; }
  .b-prel { background: rgba(245,158,11,0.16); color: #fbbf24; }
  .b-due { background: rgba(56,189,248,0.16); color: #38bdf8; }
  .b-man { background: rgba(244,63,94,0.16); color: #fb7185; }
  .b-sch { background: rgba(148,163,184,0.15); color: #cbd5e1; }
  .btn { background: var(--surface-2); color: var(--text); border: 1px solid var(--border); padding: 5px 10px; border-radius: 6px; font-size: 12px; cursor: pointer; text-decoration: none; display: inline-block; }
  .btn:hover { border-color: var(--teal); color: var(--teal); }
  .modal-bg { position: fixed; inset: 0; background: rgba(0,0,0,0.72); display: none; justify-content: center; align-items: flex-start; padding: 32px 20px; overflow-y: auto; z-index: 50; }
  .modal-bg.open { display: flex; }
  .modal { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; width: 100%; max-width: 1080px; padding: 20px 24px; }
  .q-item { border: 1px solid var(--border); border-radius: 8px; padding: 14px; margin-bottom: 12px; background: var(--surface-2); }
  .q-head { display: flex; justify-content: space-between; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; font-size: 12px; color: var(--muted); }
  .q-stmt { white-space: pre-wrap; line-height: 1.5; font-size: 13.5px; margin-bottom: 10px; }
  .opt { padding: 5px 8px; border-radius: 6px; margin-bottom: 4px; font-size: 13px; }
  .opt.correct { background: rgba(16,185,129,0.18); border: 1px solid rgba(16,185,129,0.45); color: #a7f3d0; font-weight: 600; }
  .q-imgs img { max-width: 420px; max-height: 280px; border-radius: 6px; border: 1px solid var(--border); margin: 6px 8px 6px 0; }
  .log-box { background: #0a0c10; border: 1px solid var(--border); border-radius: 8px; padding: 12px; font-family: Consolas, monospace; font-size: 12px; color: #cbd5e1; max-height: 180px; overflow-y: auto; margin-bottom: 18px; white-space: pre-wrap; }
</style>
</head>
<body>
<header>
  <div>
    <h1>Banco Residência — Monitor de Coleta Ao Vivo (Provas 2027)</h1>
    <div class="sub">Staging local isolado • Nenhum envio automático ao Supabase • Comentários bloqueados até seu comando</div>
  </div>
  <div style="display:flex;gap:10px;align-items:center;">
    <span class="pill"><span class="dot"></span> <span id="syncStatus">Atualizando...</span></span>
    <button class="btn" onclick="loadData()">Atualizar agora</button>
  </div>
</header>

<main>
  <div class="kpis" id="kpis"></div>

  <div class="log-box" id="logBox">Aguardando logs da coleta...</div>

  <div class="tabs">
    <button class="tab active" data-tab="wave1" onclick="setTab('wave1', this)">Onda 1 — Principais 2027 (<span id="c-wave1">0</span>)</button>
    <button class="tab" data-tab="wave2" onclick="setTab('wave2', this)">Onda 2 — Hospitais Menores / Isolados (<span id="c-wave2">0</span>)</button>
    <button class="tab" data-tab="staged" onclick="setTab('staged', this)">Provas Coletadas no Staging (<span id="c-staged">0</span>)</button>
    <button class="tab" data-tab="future" onclick="setTab('future', this)">Agendadas Futuras (<span id="c-future">0</span>)</button>
    <input class="search" id="searchBox" placeholder="Filtrar instituição, banca ou status..." oninput="renderTable()" />
  </div>

  <div class="card">
    <table>
      <thead>
        <tr>
          <th>Instituição</th>
          <th>Ano / Mod.</th>
          <th>Data Prova</th>
          <th>Status Coleta</th>
          <th>PDFs</th>
          <th>Questões</th>
          <th>Gabarito 1:1</th>
          <th>Classificadas</th>
          <th>Ação / Portal</th>
        </tr>
      </thead>
      <tbody id="tbody"></tbody>
    </table>
  </div>
</main>

<div class="modal-bg" id="modalBg" onclick="if(event.target===this) closeModal()">
  <div class="modal">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
      <div>
        <h2 id="mTitle" style="margin:0;font-size:17px;">Auditoria Questão ↔ Gabarito</h2>
        <div id="mSub" class="sub"></div>
      </div>
      <button class="btn" onclick="closeModal()">Fechar</button>
    </div>
    <div id="mBody"></div>
  </div>
</div>

<script>
let DATA = null;
let TAB = 'wave1';

function setTab(t, btn) {
  TAB = t;
  document.querySelectorAll('.tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTable();
}

function statusBadge(st) {
  if (st === 'definitivo_collected' || st === 'completed') return '<span class="badge b-ok">Definitivo coletado</span>';
  if (st === 'preliminar_collected') return '<span class="badge b-prel">Preliminar coletado</span>';
  if (st === 'manual_needed') return '<span class="badge b-man">Pendência manual</span>';
  if (st === 'due_definitivo') return '<span class="badge b-due">Vencida (Definitivo)</span>';
  if (st === 'due_preliminar') return '<span class="badge b-due">Vencida (Coletar)</span>';
  return '<span class="badge b-sch">Agendada</span>';
}

async function loadData() {
  try {
    const res = await fetch('/api/overview');
    DATA = await res.json();
    document.getElementById('syncStatus').textContent = 'Ao vivo • ' + new Date().toLocaleTimeString('pt-BR');
    renderKpis();
    renderLog();
    renderTable();
  } catch (e) {
    document.getElementById('syncStatus').textContent = 'Reconectando...';
  }
}

function renderKpis() {
  const s = DATA.summary;
  document.getElementById('c-wave1').textContent = DATA.wave1.length;
  document.getElementById('c-wave2').textContent = DATA.wave2.length;
  document.getElementById('c-staged').textContent = DATA.staged_exams.length;
  document.getElementById('c-future').textContent = DATA.future.length;
  document.getElementById('kpis').innerHTML = `
    <div class="kpi"><div class="lbl">Onda 1 Coletadas</div><div class="val" style="color:var(--emerald)">${s.wave1_collected} / ${s.wave1_total}</div><div class="hint">Principais bancas 2027</div></div>
    <div class="kpi"><div class="lbl">Onda 2 Coletadas</div><div class="val" style="color:var(--sky)">${s.wave2_collected} / ${s.wave2_total}</div><div class="hint">Hospitais menores / isolados</div></div>
    <div class="kpi"><div class="lbl">Questões no Staging</div><div class="val">${s.total_staged_questions}</div><div class="hint">${s.total_with_gabarito} com gabarito 1:1 (${s.total_anuladas} anuladas)</div></div>
    <div class="kpi"><div class="lbl">Prontas p/ Upload</div><div class="val" style="color:var(--teal)">${s.ready_to_upload}</div><div class="hint">Taxonomia 5 níveis + dedup OK</div></div>
    <div class="kpi"><div class="lbl">Gabarito Preliminar</div><div class="val" style="color:var(--amber)">${s.preliminar_questions}</div><div class="hint">Definitivo: ${s.definitivo_questions}</div></div>
    <div class="kpi"><div class="lbl">Prontas p/ Comentário</div><div class="val">${s.ready_for_commentary}</div><div class="hint">Hydrogen MEDIUM (aguardando comando)</div></div>
  `;
}

function renderLog() {
  const box = document.getElementById('logBox');
  box.textContent = (DATA.live_log || 'Nenhum evento registrado ainda.').trim();
  box.scrollTop = box.scrollHeight;
}

function renderTable() {
  if (!DATA) return;
  const q = (document.getElementById('searchBox').value || '').toLowerCase().trim();
  let rows = TAB === 'wave1' ? DATA.wave1 : (TAB === 'wave2' ? DATA.wave2 : (TAB === 'staged' ? DATA.staged_exams : DATA.future));
  if (q) {
    rows = rows.filter(r => JSON.stringify(r).toLowerCase().includes(q));
  }
  const tbody = document.getElementById('tbody');
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:24px;">Nenhum registro nesta visão.</td></tr>';
    return;
  }
  tbody.innerHTML = rows.map(r => {
    const gabPct = r.staged_count > 0 ? Math.round((r.gabarito_count / r.staged_count) * 100) : 0;
    const gabCell = r.staged_count > 0
      ? `<span class="badge ${r.gabarito_status === 'definitivo' ? 'b-ok' : 'b-prel'}">${r.gabarito_count}/${r.staged_count} (${gabPct}%) • ${r.gabarito_status || '-'}</span>`
      : `<span style="color:var(--muted)">—</span>`;
    const clsCell = r.staged_count > 0 ? `${r.ready_count}/${r.staged_count}` : '—';
    const actions = [];
    if (r.staged_count > 0) actions.push(`<button class="btn" onclick="openInspector('${r.target_key}')">Auditar Q↔Gab</button>`);
    if (r.official_exam_url) actions.push(`<a class="btn" href="${r.official_exam_url}" target="_blank" rel="noopener">Portal</a>`);
    return `<tr>
      <td><strong>${r.institution_canonical}</strong><div style="font-size:11px;color:var(--muted)">${r.banca || ''}${r.notes ? ' • ' + r.notes.slice(0, 65) : ''}</div></td>
      <td>${r.exam_year} • ${r.modalidade}</td>
      <td>${r.data_aplicacao_prova || '—'}</td>
      <td>${statusBadge(r.collection_status)}</td>
      <td>${r.doc_count || 0}</td>
      <td>${r.staged_count || 0}</td>
      <td>${gabCell}</td>
      <td>${clsCell}</td>
      <td style="display:flex;gap:6px;flex-wrap:wrap;">${actions.join('')}</td>
    </tr>`;
  }).join('');
}

async function openInspector(targetKey) {
  document.getElementById('modalBg').classList.add('open');
  document.getElementById('mTitle').textContent = 'Carregando auditoria...';
  document.getElementById('mBody').innerHTML = '';
  const res = await fetch('/api/questions?target_key=' + encodeURIComponent(targetKey));
  const payload = await res.json();
  document.getElementById('mTitle').textContent = `${payload.target_key} — ${payload.questions.length} questões extraídas`;
  document.getElementById('mSub').textContent = 'Verifique a correspondência exata entre número da questão, caderno, alternativas e gabarito oficial.';
  document.getElementById('mBody').innerHTML = payload.questions.map(q => {
    const opts = (q.options || []).map(o => {
      const isCorr = !q.is_anulada && String(o.letter).toUpperCase() === String(q.correct_answer || '').toUpperCase();
      return `<div class="opt ${isCorr ? 'correct' : ''}"><strong>${o.letter})</strong> ${o.text}</div>`;
    }).join('');
    const imgs = (q.image_urls || []).map(u => `<img src="${u}" loading="lazy" />`).join('');
    const tax = q.especialidade ? `${q.especialidade} › ${q.tema} › ${q.foco} › ${q.subfoco} › ${q.sub_subfoco}` : 'Aguardando classificação';
    const gabTag = q.is_anulada
      ? '<span class="badge b-man">ANULADA</span>'
      : `<span class="badge ${q.gabarito_status === 'definitivo' ? 'b-ok' : 'b-prel'}">Gabarito: ${q.correct_answer || 'SEM'} (${q.gabarito_status})</span>`;
    return `<div class="q-item">
      <div class="q-head">
        <span><strong>Q${q.numero_questao}</strong> • Caderno: ${q.booklet_label} • ${q.difficulty || '-'} • ${q.taxonomy_model || '-'}</span>
        <span>${gabTag}</span>
      </div>
      <div style="font-size:11.5px;color:var(--teal);margin-bottom:6px;">${tax}</div>
      <div class="q-stmt">${q.statement}</div>
      ${imgs ? `<div class="q-imgs">${imgs}</div>` : ''}
      <div>${opts || '<em style="color:var(--muted)">Questão discursiva / sem alternativas</em>'}</div>
    </div>`;
  }).join('');
}

function closeModal() {
  document.getElementById('modalBg').classList.remove('open');
}

loadData();
setInterval(loadData, 4000);
</script>
</body>
</html>
"""

LIVE_LOG_PATH = STAGING_DB_PATH.parent / "live_collection.log"


def get_overview_payload(staging_path: Path | None = None) -> dict[str, Any]:
    conn = get_conn(staging_path)

    # Aggregate staged stats per target_key
    staged_map: dict[str, dict[str, Any]] = {}
    for r in conn.execute(
        """
        SELECT target_key,
               COUNT(*) AS staged_count,
               SUM(CASE WHEN (correct_answer IS NOT NULL AND TRIM(correct_answer) != '') OR is_anulada = 1 THEN 1 ELSE 0 END) AS gabarito_count,
               SUM(CASE WHEN pipeline_status = 'ready_to_upload' THEN 1 ELSE 0 END) AS ready_count,
               SUM(CASE WHEN is_anulada = 1 THEN 1 ELSE 0 END) AS anuladas,
               MAX(gabarito_status) AS gabarito_status
        FROM staged_questions
        GROUP BY target_key
        """
    ):
        staged_map[r["target_key"]] = dict(r)

    doc_map = {
        r["target_key"]: int(r["cnt"])
        for r in conn.execute("SELECT target_key, COUNT(*) AS cnt FROM exam_documents GROUP BY target_key")
    }

    wave1: list[dict[str, Any]] = []
    wave2: list[dict[str, Any]] = []
    future: list[dict[str, Any]] = []
    staged_exams: list[dict[str, Any]] = []

    for r in conn.execute(
        """
        SELECT * FROM exam_targets
        WHERE gap_type IN ('missing_applied', 'scheduled_future')
        ORDER BY data_aplicacao_prova DESC, institution_canonical ASC
        """
    ):
        item = dict(r)
        st = staged_map.get(item["target_key"], {})
        item["staged_count"] = int(st.get("staged_count") or 0)
        item["gabarito_count"] = int(st.get("gabarito_count") or 0)
        item["ready_count"] = int(st.get("ready_count") or 0)
        item["anuladas"] = int(st.get("anuladas") or 0)
        item["gabarito_status"] = st.get("gabarito_status")
        item["doc_count"] = doc_map.get(item["target_key"], 0)

        if item["staged_count"] > 0:
            staged_exams.append(item)

        if item["gap_type"] == "scheduled_future":
            future.append(item)
        elif item["institution_canonical"] in WAVE1_INSTITUTIONS and int(item["exam_year"]) == 2027:
            wave1.append(item)
        elif int(item["exam_year"]) == 2027:
            wave2.append(item)

    totals = conn.execute(
        """
        SELECT
            COUNT(*) AS total_q,
            SUM(CASE WHEN (correct_answer IS NOT NULL AND TRIM(correct_answer) != '') OR is_anulada = 1 THEN 1 ELSE 0 END) AS with_gab,
            SUM(CASE WHEN is_anulada = 1 THEN 1 ELSE 0 END) AS anuladas,
            SUM(CASE WHEN pipeline_status = 'ready_to_upload' AND dedup_status = 'unique' THEN 1 ELSE 0 END) AS ready,
            SUM(CASE WHEN gabarito_status = 'preliminar' THEN 1 ELSE 0 END) AS prelim,
            SUM(CASE WHEN gabarito_status = 'definitivo' THEN 1 ELSE 0 END) AS definit,
            SUM(CASE WHEN gabarito_status = 'definitivo' AND commentary_status = 'ready_for_commentary' AND dedup_status = 'unique' THEN 1 ELSE 0 END) AS ready_comm
        FROM staged_questions
        """
    ).fetchone()
    conn.close()

    live_log = ""
    if LIVE_LOG_PATH.exists():
        lines = LIVE_LOG_PATH.read_text(encoding="utf-8", errors="ignore").splitlines()
        live_log = "\n".join(lines[-80:])

    return {
        "summary": {
            "wave1_total": len(wave1),
            "wave1_collected": sum(1 for x in wave1 if x["staged_count"] > 0),
            "wave2_total": len(wave2),
            "wave2_collected": sum(1 for x in wave2 if x["staged_count"] > 0),
            "total_staged_questions": int(totals["total_q"] or 0),
            "total_with_gabarito": int(totals["with_gab"] or 0),
            "total_anuladas": int(totals["anuladas"] or 0),
            "ready_to_upload": int(totals["ready"] or 0),
            "preliminar_questions": int(totals["prelim"] or 0),
            "definitivo_questions": int(totals["definit"] or 0),
            "ready_for_commentary": int(totals["ready_comm"] or 0),
        },
        "wave1": wave1,
        "wave2": wave2,
        "staged_exams": staged_exams,
        "future": future[:80],
        "live_log": live_log,
    }


def get_target_questions(target_key: str, staging_path: Path | None = None) -> dict[str, Any]:
    conn = get_conn(staging_path)
    rows = conn.execute(
        """
        SELECT id, code, numero_questao, booklet_label, statement, options, correct_answer,
               gabarito_status, is_anulada, images, especialidade, tema, foco, subfoco,
               sub_subfoco, difficulty, taxonomy_model, pipeline_status
        FROM staged_questions
        WHERE target_key = ?
        ORDER BY booklet_label ASC, numero_questao ASC
        """,
        (target_key,),
    ).fetchall()
    conn.close()

    questions = []
    for r in rows:
        item = dict(r)
        item["options"] = json.loads(item["options"] or "[]")
        raw_imgs = json.loads(item["images"] or "[]")
        urls = []
        for p in raw_imgs:
            try:
                rel = Path(p).resolve().relative_to(IMAGES_WEBP_DIR.resolve())
                urls.append("/images/" + rel.as_posix())
            except Exception:
                pass
        item["image_urls"] = urls
        questions.append(item)
    return {"target_key": target_key, "questions": questions}


class DashboardHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args: Any) -> None:
        return

    def _send_json(self, obj: Any, status: int = 200) -> None:
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path in ("/", "/index.html"):
            body = HTML_PAGE.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if parsed.path == "/api/overview":
            self._send_json(get_overview_payload())
            return
        if parsed.path == "/api/questions":
            qs = urllib.parse.parse_qs(parsed.query)
            tkey = (qs.get("target_key") or [""])[0]
            self._send_json(get_target_questions(tkey))
            return
        if parsed.path.startswith("/images/"):
            rel = urllib.parse.unquote(parsed.path[len("/images/") :]).lstrip("/")
            candidate = (IMAGES_WEBP_DIR / rel).resolve()
            if not str(candidate).startswith(str(IMAGES_WEBP_DIR.resolve())) or not candidate.exists():
                self.send_error(404)
                return
            ctype = mimetypes.guess_type(str(candidate))[0] or "image/webp"
            raw = candidate.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        self.send_error(404)


def run_dashboard(host: str = "127.0.0.1", port: int = 3345) -> None:
    server = ThreadingHTTPServer((host, port), DashboardHandler)
    print(f"Live Exams Dashboard rodando em http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    run_dashboard()
