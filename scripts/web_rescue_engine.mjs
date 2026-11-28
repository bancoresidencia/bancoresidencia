import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from 'playwright';
import sharp from 'sharp';

const DB_PATH = path.resolve('data/supabase_tables/supabase_tables.db');
const OUT_DIR = path.resolve('data/images_para_correcao/web_candidates');
const MANIFEST_PATH = path.resolve('data/images_para_correcao/web_candidates.json');

fs.mkdirSync(OUT_DIR, { recursive: true });

function loadCandidatesManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch { }
  return { items: {}, updated_at: new Date().toISOString() };
}

function saveCandidatesManifest(data) {
  data.updated_at = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function firstNWords(statement, n) {
  return String(statement || '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, n)
    .join(' ');
}

export function extractTargetedKeywords(statement, wordCount) {
  const stop = new Set(['para', 'como', 'mais', 'pelo', 'pela', 'pelos', 'pelas', 'com', 'uma', 'uns', 'umas', 'dos', 'das', 'que', 'por', 'apos', 'após', 'entre', 'sobre', 'paciente', 'anos', 'meses', 'dias', 'apresenta', 'refere', 'queixa', 'procura', 'pronto', 'atendimento', 'exame', 'fisico', 'abaixo', 'quadro', 'clinico', 'sexo', 'masculino', 'feminino', 'idade']);
  const words = normalizeText(firstNWords(statement, wordCount))
    .split(' ')
    .filter(w => w.length >= 5 && !stop.has(w));
  const unique = [];
  for (const w of words) {
    if (!unique.includes(w)) unique.push(w);
    if (unique.length >= 7) break;
  }
  return unique.join(' ');
}

export function scorePageMatch(pageText, statement, options, wordCount) {
  const normPage = normalizeText(pageText);
  if (normPage.length < 80) return { ok: false, stmtRatio: 0, matchedOptions: 0, totalTextOptions: 0 };

  const snippet = normalizeText(firstNWords(statement, wordCount));
  const tokens = snippet.split(' ').filter(w => w.length >= 4);
  let hitTokens = 0;
  for (const t of tokens) {
    if (normPage.includes(t)) hitTokens++;
  }
  const stmtRatio = tokens.length > 0 ? hitTokens / tokens.length : 0;

  let matchedOptions = 0;
  let totalTextOptions = 0;
  for (const opt of options || []) {
    const txt = normalizeText(opt?.text || '');
    if (!txt || txt.includes('http') || txt.includes('storage questoes') || txt.length < 6) continue;
    totalTextOptions++;
    const optTokens = txt.split(' ').filter(w => w.length >= 3).slice(0, 8);
    if (optTokens.length === 0) continue;
    let optHits = 0;
    for (const ot of optTokens) {
      if (normPage.includes(ot)) optHits++;
    }
    if (optHits / optTokens.length >= 0.7) matchedOptions++;
  }

  const optionsOk = totalTextOptions === 0 ? stmtRatio >= 0.75 : matchedOptions >= Math.min(2, totalTextOptions);
  return {
    ok: stmtRatio >= 0.55 && optionsOk,
    stmtRatio: Number(stmtRatio.toFixed(2)),
    matchedOptions,
    totalTextOptions
  };
}

async function searchDuckDuckGo(page, query) {
  const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  const bodyText = await page.evaluate(() => document.body?.innerText || '');
  if (/captcha|anomaly|robot|blocked/i.test(bodyText)) {
    return { blocked: true, links: [] };
  }
  const links = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('a.result__a, a.result__url').forEach(a => {
      const href = a.href || '';
      if (href && href.startsWith('http') && !href.includes('duckduckgo.com') && !href.includes('bancoresidencia')) {
        if (!out.includes(href)) out.push(href);
      }
    });
    return out.slice(0, 6);
  });
  return { blocked: false, links };
}

export async function searchBing(page, query) {
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&cc=BR&setlang=pt-BR`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForSelector('li.b_algo h2 a', { timeout: 6000 }).catch(() => { });
    const bodyText = await page.evaluate(() => document.body?.innerText || '');
    if (/captcha|verify you are human/i.test(bodyText)) {
      return { blocked: true, links: [] };
    }
    const rawHrefs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('li.b_algo h2 a')).map(a => a.href || '').filter(Boolean)
    );
    const links = [];
    for (const h of rawHrefs) {
      let target = h;
      try {
        const uObj = new URL(h);
        if (uObj.hostname.includes('bing.com') && uObj.pathname.startsWith('/ck/')) {
          const uParam = uObj.searchParams.get('u');
          if (uParam && uParam.startsWith('a1')) {
            const b64 = uParam.slice(2).replace(/-/g, '+').replace(/_/g, '/');
            target = Buffer.from(b64, 'base64').toString('utf8');
          }
        }
      } catch { }
      if (target.startsWith('http') && !target.includes('bing.com') && !target.includes('bancoresidencia') && !links.includes(target)) {
        links.push(target);
      }
    }
    return { blocked: false, links: links.slice(0, 7) };
  } catch {
    return { blocked: false, links: [] };
  }
}

export async function extractCorrectAnswerFromPage(page, options) {
  const clicked = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button, a'));
    for (const b of btns) {
      const t = (b.innerText || '').trim();
      if (/\b(ver resposta|ver gabarito|mostrar resposta|mostrar gabarito|exibir resposta|ver solu[cç][aã]o)\b/i.test(t) && t.length < 45) {
        b.click();
        return true;
      }
    }
    return false;
  }).catch(() => false);
  if (clicked) await page.waitForTimeout(2400);
  const raw = await page.evaluate(() => {
    const out = { domText: '', pageText: document.body?.innerText || '' };
    const medCheck = Array.from(document.querySelectorAll('[class*="bg-emerald-500"]'))
      .find(el => (el.innerText || '').trim().toLowerCase() === 'check' && el.parentElement);
    if (medCheck && medCheck.parentElement) {
      out.domText = (medCheck.parentElement.innerText || '').replace(/^check\s*/i, '').trim();
      return out;
    }
    const selectors = [
      '[data-correct="true"]', '.correct-answer', '.is-correct', '.alternativa-correta',
      '.gabarito-correto', '.answer-correct', '.option.correct'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el && (el.innerText || '').trim().length >= 3) {
        out.domText = (el.innerText || '').trim();
        break;
      }
    }
    return out;
  });

  const norm = s => normalizeText(s);
  const matchOptionByText = (candidateText) => {
    const nc = norm(candidateText);
    if (!nc || nc.length < 4) return null;
    const scored = [];
    for (const o of options || []) {
      const ot = norm(o?.text || '');
      if (!ot || ot.length < 4) continue;
      if ((nc.includes(ot) && nc.length <= Math.max(ot.length * 2.5, ot.length + 60)) ||
          (ot.includes(nc) && nc.length >= Math.min(12, Math.floor(ot.length * 0.5)))) {
        scored.push({ o, score: 1 });
        continue;
      }
      const toks = ot.split(' ').filter(w => w.length >= 3);
      if (toks.length === 0) continue;
      const hits = toks.filter(t => nc.includes(t)).length;
      const ratio = hits / toks.length;
      if (ratio >= 0.72) {
        scored.push({ o, score: ratio });
      }
    }
    if (scored.length === 0) return null;
    scored.sort((a, b) => b.score - a.score);
    if (scored.length > 1 && scored[0].score === scored[1].score && scored[0].score < 1) return null;
    if (scored.length > 1 && scored[0].score === 1 && scored[1].score === 1) return null;
    return scored[0].o;
  };

  if (raw.domText) {
    const mOpt = matchOptionByText(raw.domText);
    if (mOpt) return { web_answer_text: mOpt.text, matched_letter: mOpt.letter };
    return { web_answer_text: raw.domText.slice(0, 220), matched_letter: null };
  }

  // Fallback textual: procura "Gabarito: X" / "Alternativa correta: X" e valida pelo texto da alternativa X (nunca só pela letra)
  const gMatch = raw.pageText.match(/(?:gabarito(?:\s+oficial)?|resposta\s+correta|alternativa\s+correta)\s*[:\-–]?\s*(?:alternativa|letra)?\s*\b([A-E])\b(?:\s*[:\)\-–]\s*([^\n]{5,180}))?/i);
  if (gMatch) {
    const inlineText = (gMatch[2] || '').trim();
    if (inlineText) {
      const mOpt = matchOptionByText(inlineText);
      if (mOpt) return { web_answer_text: mOpt.text, matched_letter: mOpt.letter };
    }
    const letter = gMatch[1].toUpperCase();
    const lineRegex = new RegExp(`(?:^|\\n)\\s*${letter}(?:[\\)\\.\\-:\\s]+|\\s*\\n\\s*)([^\\n]{5,220})`, 'i');
    const lineMatch = raw.pageText.match(lineRegex);
    if (lineMatch && lineMatch[1]) {
      const mOpt = matchOptionByText(lineMatch[1]);
      if (mOpt) return { web_answer_text: mOpt.text, matched_letter: mOpt.letter };
    }
  }
  return { web_answer_text: null, matched_letter: null };
}

async function extractBestImageFromPage(page, snippetWords) {
  const keyWords = normalizeText(snippetWords).split(' ').filter(w => w.length >= 4).slice(0, 6);
  return page.evaluate((words) => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const candidates = [];
    for (const img of imgs) {
      const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
      if (!src || src.startsWith('data:image/svg')) continue;
      if (/logo|avatar|icon|favicon|banner|promo|header|cover|og-image|ads|whatsapp|instagram|facebook|youtube|play-store|\/api\/images\/website\/|\/assets\/|signature\.webp|r1_direct_access/i.test(src)) continue;
      const rect = img.getBoundingClientRect();
      const natW = img.naturalWidth || rect.width || 0;
      const natH = img.naturalHeight || rect.height || 0;
      if (natW < 80 || natH < 60) continue;
      if (Math.round(natW) === 1756 && Math.round(natH) === 524) continue;

      let nearbyScore = 0;
      let parent = img.parentElement;
      for (let depth = 0; depth < 6 && parent; depth++) {
        const txt = (parent.innerText || '').toLowerCase();
        let hits = 0;
        for (const w of words) if (txt.includes(w)) hits++;
        if (hits > 0) {
          nearbyScore = hits * 10 - depth;
          break;
        }
        parent = parent.parentElement;
      }
      candidates.push({
        src,
        width: Math.round(natW),
        height: Math.round(natH),
        area: natW * natH,
        nearbyScore
      });
    }
    candidates.sort((a, b) => (b.nearbyScore - a.nearbyScore) || (b.area - a.area));
    return candidates[0] || null;
  }, keyWords);
}

export async function runWebRescue({ wordCount = 25, limit = 5, onlyMissing = true, urlsFile = null } = {}) {
  const preloadedUrls = urlsFile && fs.existsSync(urlsFile) ? JSON.parse(fs.readFileSync(urlsFile, 'utf8')) : null;
  const db = new DatabaseSync(DB_PATH, { readOnly: true });
  const rows = db.prepare(`
    SELECT q.source_table, q.question_id, q.code, q.institution, q.year, q.statement, q.options, q.correct_answer
    FROM image_triage_items i
    JOIN image_triage_questions q ON q.source_table = i.source_table AND q.question_id = i.question_id
    WHERE i.status = 'para_correcao'
      AND (i.source_table != 'questions' OR NOT EXISTS (
        SELECT 1 FROM image_triage_items m WHERE m.question_id = i.question_id AND m.source_table != 'questions'
      ))
    ORDER BY q.year DESC NULLS LAST, q.code ASC
  `).all();
  db.close();

  const manifest = loadCandidatesManifest();
  const targets = rows.filter(r => {
    if (preloadedUrls && !preloadedUrls[r.code]) return false;
    if (!onlyMissing) return true;
    const key = `${r.source_table}__${r.question_id}`;
    return !manifest.items[key]?.local_filename;
  }).slice(0, limit);

  console.log(`🔎 [Motor ${wordCount} palavras] Alvos: ${targets.length} questões (de ${rows.length} em "Para Correção")`);
  if (targets.length === 0) return { total: 0, found: 0, results: [] };

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1366, height: 900 }
  });
  const page = await context.newPage();
  // Conecta sessão Chrome DevTools Protocol (CDP)
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');

  const results = [];
  let found = 0;

  try {
    for (const q of targets) {
      const key = `${q.source_table}__${q.question_id}`;
      const options = (() => { try { return JSON.parse(q.options || '[]'); } catch { return []; } })();
      const query = firstNWords(q.statement, wordCount);
      console.log(`\n📌 [${q.code}] Buscando (${wordCount}w): "${query.slice(0, 90)}..."`);

      let searchRes = null;
      if (preloadedUrls && preloadedUrls[q.code]) {
        searchRes = { blocked: false, links: preloadedUrls[q.code] };
      } else {
        const kw = extractTargetedKeywords(q.statement, wordCount);
        const targetedQuery = `${kw} (site:sanarmed.com OR site:medbrave.com.br OR site:oslermedicina.com.br OR site:estrategiamed.com.br)`;
        searchRes = await searchBing(page, targetedQuery);
        if (!searchRes.blocked && searchRes.links.length === 0) {
          searchRes = await searchBing(page, query);
        }
      }

      if (searchRes.blocked) {
        console.log('  ⛔ Mecanismo de busca pediu verificação/CAPTCHA. Pulando questão.');
        results.push({ code: q.code, status: 'captcha_blocked' });
        continue;
      }

      console.log(`  🔗 ${searchRes.links.length} links encontrados. Abrindo para validar enunciado + alternativas...`);
      let matched = null;

      for (const link of searchRes.links) {
        try {
          if (/\.pdf(\?|$)/i.test(link)) continue;
          await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await page.waitForTimeout(2500);
          const pageText = await page.evaluate(() => document.body?.innerText || '');
          const score = scorePageMatch(pageText, q.statement, options, wordCount);
          console.log(`     • ${link.slice(0, 75)} -> stmt=${score.stmtRatio}, opts=${score.matchedOptions}/${score.totalTextOptions}`);
          if (!score.ok) continue;

          const bestImg = await extractBestImageFromPage(page, query);
          if (!bestImg) {
            console.log('       ⚠️ Questão bateu, mas nenhuma imagem válida encontrada na página.');
            continue;
          }

          const imgResp = await context.request.get(bestImg.src, { timeout: 15000 });
          if (!imgResp.ok()) continue;
          const imgBuf = Buffer.from(await imgResp.body());
          const fileName = `${key}.webp`;
          const outPath = path.join(OUT_DIR, fileName);
          const info = await sharp(imgBuf).webp({ quality: 90, effort: 6 }).toFile(outPath);

          const ansInfo = await extractCorrectAnswerFromPage(page, options);
          const localAnsOpt = options.find(o => String(o?.letter || '').toUpperCase() === String(q.correct_answer || '').toUpperCase());
          const webAnswerMatchesLocal = (ansInfo.matched_letter && q.correct_answer)
            ? (String(ansInfo.matched_letter).toUpperCase() === String(q.correct_answer).toUpperCase())
            : null;

          matched = {
            source_table: q.source_table,
            question_id: q.question_id,
            code: q.code,
            words_used: wordCount,
            page_url: link,
            image_url: bestImg.src,
            local_filename: fileName,
            width: info.width,
            height: info.height,
            stmt_ratio: score.stmtRatio,
            matched_options: score.matchedOptions,
            total_text_options: score.totalTextOptions,
            local_correct_letter: q.correct_answer || null,
            local_correct_text: localAnsOpt?.text || null,
            web_answer_text: ansInfo.web_answer_text,
            web_answer_matched_letter: ansInfo.matched_letter,
            web_answer_matches_local: webAnswerMatchesLocal,
            rescued_at: new Date().toISOString()
          };
          manifest.items[key] = matched;
          saveCandidatesManifest(manifest);
          found++;
          console.log(`  ✅ MATCH CONFIRMADO! Salvo em ${fileName} (${info.width}x${info.height})`);
          break;
        } catch (err) {
          console.log(`     ⚠️ Erro ao abrir ${link.slice(0, 55)}: ${err.message}`);
        }
      }

      results.push({ code: q.code, status: matched ? 'found' : 'not_found', matched });
    }
  } finally {
    await browser.close();
  }

  console.log(`\n🏁 Concluído (${wordCount}w): ${found}/${targets.length} imagens resgatadas.`);
  return { total: targets.length, found, results };
}
