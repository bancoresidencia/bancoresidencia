import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 3339;
const STATE_1 = path.resolve('data/backups/production_gineco_ped_obs_state.json');
const STATE_2 = path.resolve('data/backups/production_obstetricia_state.json');

function readState(p) {
  try {
    if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {}
  return { status: 'IDLE', totalTarget: 0, processed: 0, ok4of4: 0, failed: 0, inTok: 0, outTok: 0, reasTok: 0, elapsedSec: 0, bySpecialty: {}, failures: [], recent: [] };
}

const HTML = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Monitor de Produção Dupla — Chave 1 + Chave 2</title>
<style>
  :root {
    --bg: #0c0f14; --card: #151922; --border: #262d3b; --text: #e8ecf4; --muted: #94a3b8;
    --ok: #22c55e; --bad: #ef4444; --accent: #3b82f6; --pink: #ec4899;
  }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Inter, system-ui, sans-serif; background: var(--bg); color: var(--text); padding: 24px; }
  .wrap { max-width: 1280px; margin: 0 auto; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 20px; }
  .pill { font-size: 12px; font-weight: 700; padding: 5px 12px; border-radius: 999px; background: #1e293b; border: 1px solid var(--border); }
  .pill.run { background: rgba(59,130,246,0.2); border-color: var(--accent); color: #93c5fd; }
  .pill.done { background: rgba(34,197,94,0.2); border-color: var(--ok); color: #86efac; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 20px; }
  .kpi { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
  .kpi .lbl { font-size: 11px; text-transform: uppercase; color: var(--muted); letter-spacing: .05em; }
  .kpi .val { font-size: 26px; font-weight: 800; margin-top: 6px; }
  .kpi .sub { font-size: 12px; color: var(--muted); margin-top: 4px; }
  .kpi.ok .val { color: var(--ok); }
  .kpi.bad .val { color: var(--bad); }
  .bars-box { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 18px; }
  .bar-row { margin-bottom: 14px; }
  .bar-row:last-child { margin-bottom: 0; }
  .bar-head { display: flex; justify-content: space-between; align-items: center; font-size: 13px; margin-bottom: 6px; }
  .bar-bg { width: 100%; height: 14px; background: #1e2430; border-radius: 999px; overflow: hidden; border: 1px solid var(--border); }
  .bar-fill-1 { height: 100%; background: linear-gradient(90deg, #3b82f6, #22c55e); transition: width .4s ease; }
  .bar-fill-2 { height: 100%; background: linear-gradient(90deg, #ec4899, #a855f7); transition: width .4s ease; }
  .panel { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px; margin-bottom: 18px; }
  .panel h2 { margin: 0 0 12px; font-size: 14px; text-transform: uppercase; color: var(--muted); letter-spacing: .04em; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); }
  th { color: var(--muted); font-weight: 600; font-size: 12px; }
  .ok-tag { color: #86efac; font-weight: 700; }
  .bad-tag { color: #fca5a5; font-weight: 700; }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div>
      <h1>Produção Paralela Padrão Ouro — Chave 1 + Chave 2</h1>
      <div id="subInfo" style="font-size:12px;color:var(--muted);margin-top:4px;">gpt-5-mini | effort=low | Pipeline C | 20 + 20 workers</div>
    </div>
    <span id="statusPill" class="pill">Carregando...</span>
  </div>

  <div class="bars-box">
    <div class="bar-row">
      <div class="bar-head">
        <strong>Chave 1 (aguiarnathan010) — Medicina Preventiva e Social</strong>
        <span id="b1Text">0 / 0</span>
      </div>
      <div class="bar-bg"><div id="b1Bar" class="bar-fill-1" style="width:0%"></div></div>
    </div>
    <div class="bar-row">
      <div class="bar-head">
        <strong>Chave 2 (frogerocha-3386) — Clínica Médica</strong>
        <span id="b2Text">0 / 0</span>
      </div>
      <div class="bar-bg"><div id="b2Bar" class="bar-fill-2" style="width:0%"></div></div>
    </div>
  </div>

  <div class="grid">
    <div class="kpi ok">
      <div class="lbl">4/4 Padrão Ouro (Total Consolidado)</div>
      <div class="val" id="kOk">0</div>
      <div class="sub" id="kProg">0 / 0 processadas</div>
    </div>
    <div class="kpi bad">
      <div class="lbl">Falharam (Total Consolidado)</div>
      <div class="val" id="kFail">0</div>
      <div class="sub" id="kFailRate">0.00% de falha</div>
    </div>
    <div class="kpi">
      <div class="lbl">Gasto Total ($0.25/1M in · $2.00/1M out)</div>
      <div class="val" id="kCost">$0.0000</div>
      <div class="sub" id="kCostAvg">$0.00 / 1.000 q.</div>
    </div>
    <div class="kpi">
      <div class="lbl">Tokens Totais (Chave 1 + Chave 2)</div>
      <div class="val" id="kTok">0</div>
      <div class="sub" id="kTokDet">In: 0 | Out: 0</div>
    </div>
    <div class="kpi">
      <div class="lbl">Velocidade Combinada</div>
      <div class="val" id="kSpeed">0 q/min</div>
      <div class="sub" id="kEta">--</div>
    </div>
  </div>

  <div class="panel">
    <h2>Progresso por Especialidade &amp; Chave</h2>
    <table>
      <thead><tr><th>Especialidade</th><th>Chave</th><th>Processadas / Total</th><th>4/4 Padrão Ouro</th><th>Falhas</th><th>Input Tokens</th><th>Output Tokens</th><th>Gasto ($0.25/$2.00)</th></tr></thead>
      <tbody id="specBody"></tbody>
    </table>
  </div>

  <div class="panel" id="failPanel" style="display:none">
    <h2>Últimas Falhas</h2>
    <table>
      <thead><tr><th>Código</th><th>Especialidade</th><th>Motivo</th><th>Horário</th></tr></thead>
      <tbody id="failBody"></tbody>
    </table>
  </div>

  <div class="panel">
    <h2>Últimas Questões Processadas (Ambas as Chaves)</h2>
    <table>
      <thead><tr><th>Código</th><th>Especialidade</th><th>Status</th><th>Input</th><th>Output</th><th>Custo</th><th>Horário</th></tr></thead>
      <tbody id="recentBody"></tbody>
    </table>
  </div>
</div>

<script>
async function refresh() {
  try {
    const res = await fetch('/api/status');
    const { s1, s2 } = await res.json();

    const p1 = s1.totalTarget > 0 ? (s1.processed / s1.totalTarget) * 100 : 0;
    const p2 = s2.totalTarget > 0 ? (s2.processed / s2.totalTarget) * 100 : 0;
    document.getElementById('b1Bar').style.width = p1.toFixed(1) + '%';
    document.getElementById('b2Bar').style.width = p2.toFixed(1) + '%';
    document.getElementById('b1Text').textContent = s1.processed.toLocaleString('pt-BR') + ' / ' + s1.totalTarget.toLocaleString('pt-BR') + ' (' + p1.toFixed(1) + '%) · 4/4=' + s1.ok4of4 + ' · falhas=' + s1.failed;
    document.getElementById('b2Text').textContent = s2.processed.toLocaleString('pt-BR') + ' / ' + s2.totalTarget.toLocaleString('pt-BR') + ' (' + p2.toFixed(1) + '%) · 4/4=' + s2.ok4of4 + ' · falhas=' + s2.failed;

    const totTarget = (s1.totalTarget || 0) + (s2.totalTarget || 0);
    const totProc = (s1.processed || 0) + (s2.processed || 0);
    const totOk = (s1.ok4of4 || 0) + (s2.ok4of4 || 0);
    const totFail = (s1.failed || 0) + (s2.failed || 0);
    const totIn = (s1.inTok || 0) + (s2.inTok || 0);
    const totOut = (s1.outTok || 0) + (s2.outTok || 0);
    const totReas = (s1.reasTok || 0) + (s2.reasTok || 0);

    const pill = document.getElementById('statusPill');
    const bothDone = s1.status === 'DONE' && s2.status === 'DONE';
    pill.textContent = (bothDone ? 'CONCLUÍDO' : 'RODANDO EM PARALELO') + ' (' + (totTarget > 0 ? ((totProc/totTarget)*100).toFixed(1) : '0.0') + '%)';
    pill.className = 'pill ' + (bothDone ? 'done' : 'run');

    document.getElementById('kOk').textContent = totOk.toLocaleString('pt-BR');
    document.getElementById('kProg').textContent = totProc.toLocaleString('pt-BR') + ' / ' + totTarget.toLocaleString('pt-BR') + ' processadas';
    document.getElementById('kFail').textContent = totFail.toLocaleString('pt-BR');
    document.getElementById('kFailRate').textContent = (totProc > 0 ? ((totFail/totProc)*100).toFixed(2) : '0.00') + '% de falha';

    const fullCost = (totIn / 1e6) * 0.25 + (totOut / 1e6) * 2.00;
    document.getElementById('kCost').textContent = '$' + fullCost.toFixed(4);
    document.getElementById('kCostAvg').textContent = '~$' + (totOk > 0 ? ((fullCost/totOk)*1000).toFixed(2) : '0.00') + ' / 1.000 q.';

    document.getElementById('kTok').textContent = (totIn + totOut).toLocaleString('pt-BR');
    document.getElementById('kTokDet').textContent = 'In: ' + totIn.toLocaleString('pt-BR') + ' | Out: ' + totOut.toLocaleString('pt-BR') + ' (reas: ' + totReas.toLocaleString('pt-BR') + ')';

    const r1 = s1.elapsedSec > 5 ? (s1.processed / (s1.elapsedSec / 60)) : 0;
    const r2 = s2.elapsedSec > 5 ? (s2.processed / (s2.elapsedSec / 60)) : 0;
    const rate = r1 + r2;
    document.getElementById('kSpeed').textContent = rate.toFixed(1) + ' q/min';
    const rem1 = r1 > 0 ? Math.ceil((s1.totalTarget - s1.processed) / r1) : 0;
    const rem2 = r2 > 0 ? Math.ceil((s2.totalTarget - s2.processed) / r2) : 0;
    document.getElementById('kEta').textContent = 'ETA Chave 1: ' + rem1 + 'm | Chave 2: ' + rem2 + 'm';

    const rows = [];
    for (const [name, d] of Object.entries(s1.bySpecialty || {})) rows.push({ name, key: 'Chave 1', ...d });
    for (const [name, d] of Object.entries(s2.bySpecialty || {})) rows.push({ name, key: 'Chave 2', ...d });
    document.getElementById('specBody').innerHTML = rows.map(d => {
      const c = (d.inTok / 1e6) * 0.25 + (d.outTok / 1e6) * 2.00;
      return '<tr><td><strong>' + d.name + '</strong></td><td>' + d.key + '</td><td>' + d.processed + ' / ' + d.target + '</td><td class="ok-tag">' + d.ok4of4 + '</td><td class="' + (d.failed?'bad-tag':'') + '">' + d.failed + '</td><td>' + d.inTok.toLocaleString('pt-BR') + '</td><td>' + d.outTok.toLocaleString('pt-BR') + '</td><td>$' + c.toFixed(4) + '</td></tr>';
    }).join('');

    const fails = [...(s1.failures || []), ...(s2.failures || [])].slice(0, 40);
    const fp = document.getElementById('failPanel');
    if (fails.length > 0) {
      fp.style.display = 'block';
      document.getElementById('failBody').innerHTML = fails.map(f =>
        '<tr><td>' + f.code + '</td><td>' + f.especialidade + '</td><td class="bad-tag">' + f.error + '</td><td>' + f.at + '</td></tr>'
      ).join('');
    }

    const recents = [...(s2.recent || []).slice(0, 15), ...(s1.recent || []).slice(0, 15)];
    document.getElementById('recentBody').innerHTML = recents.map(r =>
      '<tr><td>' + r.code + '</td><td>' + r.especialidade + '</td><td class="' + (r.status.includes('4/4')?'ok-tag':'bad-tag') + '">' + r.status + '</td><td>' + r.inTok + '</td><td>' + r.outTok + '</td><td>$' + r.costUSD.toFixed(6) + '</td><td>' + r.at + '</td></tr>'
    ).join('');
  } catch {}
}
refresh();
setInterval(refresh, 2000);
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  if (req.url === '/api/status') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ s1: readState(STATE_1), s2: readState(STATE_2) }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(HTML);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`✅ Monitor Duplo de Produção ativo em http://localhost:${PORT}`);
});
