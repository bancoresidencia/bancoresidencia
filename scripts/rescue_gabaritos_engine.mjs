export function normalizeText(str) {
  return String(str || '')
    .replace(/\\n/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanSnippet(statement, maxWords = 18) {
  return String(statement || '')
    .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .slice(0, maxWords)
    .join(' ');
}

export function extractQueryKeywords(statement, maxKeywords = 8) {
  const stop = new Set([
    'para', 'como', 'mais', 'pelo', 'pela', 'pelos', 'pelas', 'sobre', 'entre',
    'apos', 'após', 'ante', 'onde', 'quando', 'qual', 'quais', 'quem', 'cujo',
    'paciente', 'anos', 'meses', 'dias', 'horas', 'apresenta', 'refere', 'queixa',
    'procura', 'pronto', 'atendimento', 'exame', 'fisico', 'físico', 'abaixo',
    'acima', 'quadro', 'clinico', 'clínico', 'sexo', 'masculino', 'feminino',
    'idade', 'historia', 'história', 'assinale', 'alternativa', 'correta',
    'incorreta', 'correto', 'incorreto', 'diante', 'disso', 'dessa', 'desse',
    'deste', 'desta', 'nesse', 'nessa', 'neste', 'nesta', 'podemos', 'afirmar'
  ]);
  const words = cleanSnippet(statement, 35)
    .replace(/[.,;:!?()[\]{}"'“”/\\]/g, ' ')
    .split(/\s+/)
    .filter(w => {
      const n = normalizeText(w);
      return n.length >= 4 && !stop.has(n);
    });
  const unique = [];
  const seen = new Set();
  for (const w of words) {
    const n = normalizeText(w);
    if (!seen.has(n)) {
      seen.add(n);
      unique.push(w);
    }
    if (unique.length >= maxKeywords) break;
  }
  return unique.join(' ');
}

export function textSimilarity(a, b) {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.length >= 12 && nb.length >= 12 && (na.includes(nb) || nb.includes(na))) return 0.94;

  const wa = new Set(na.split(' ').filter(w => w.length >= 3 || /^\d+$/.test(w)));
  const wb = new Set(nb.split(' ').filter(w => w.length >= 3 || /^\d+$/.test(w)));
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  const jaccard = inter / new Set([...wa, ...wb]).size;
  const containment = inter / Math.min(wa.size, wb.size);
  return Number(Math.max(jaccard, containment * 0.92).toFixed(3));
}

export function scorePageMatch(pageText, statement, options) {
  const normPage = normalizeText(pageText);
  if (normPage.length < 100) {
    return { ok: false, stmtRatio: 0, matchedOptions: 0, totalTextOptions: 0, alignedCount: 0 };
  }

  const tokens = normalizeText(cleanSnippet(statement, 30))
    .split(' ')
    .filter(w => w.length >= 4);
  let hits = 0;
  for (const t of tokens) if (normPage.includes(t)) hits++;
  const stmtRatio = tokens.length > 0 ? hits / tokens.length : 0;

  let matchedOptions = 0;
  let totalTextOptions = 0;
  const optionPositions = [];

  for (const opt of options || []) {
    const txt = normalizeText(opt?.text || '');
    if (!txt || txt.includes('http')) continue;
    totalTextOptions++;
    const longTokens = txt.split(' ').filter(w => w.length >= 3 || /^\d+$/.test(w)).slice(0, 8);
    const optTokens = longTokens.length > 0 ? longTokens : txt.split(' ').filter(Boolean).slice(0, 4);
    if (optTokens.length === 0) continue;
    let optHits = 0;
    for (const ot of optTokens) {
      const rx = ot.length <= 2 ? new RegExp(`\\b${ot}\\b`) : null;
      if (rx ? rx.test(normPage) : normPage.includes(ot)) optHits++;
    }
    if (optHits / optTokens.length >= 0.7) {
      matchedOptions++;
      const anchor = optTokens.slice(0, 3).join(' ');
      const pos = normPage.indexOf(anchor);
      if (pos !== -1) optionPositions.push({ letter: String(opt.letter || '').toUpperCase(), pos });
    }
  }

  let positionalAligned = false;
  if (optionPositions.length >= 3) {
    let inOrder = true;
    for (let i = 1; i < optionPositions.length; i++) {
      if (optionPositions[i].pos <= optionPositions[i - 1].pos) {
        inOrder = false;
        break;
      }
    }
    positionalAligned = inOrder;
  }

  const avgOptLen = totalTextOptions > 0
    ? (options || []).reduce((acc, o) => acc + normalizeText(o?.text || '').length, 0) / totalTextOptions
    : 0;
  const minStmtRatio = avgOptLen > 0 && avgOptLen <= 4 ? 0.85 : 0.6;
  const minOptsRequired = totalTextOptions >= 4 ? 3 : Math.min(2, totalTextOptions);
  const optsOk = totalTextOptions === 0
    ? stmtRatio >= 0.8
    : (matchedOptions >= minOptsRequired || (matchedOptions >= 2 && stmtRatio >= 0.78));

  return {
    ok: stmtRatio >= minStmtRatio && optsOk,
    stmtRatio: Number(stmtRatio.toFixed(2)),
    matchedOptions,
    totalTextOptions,
    positionalAligned
  };
}

function decodeDdgLink(rawHref) {
  let u = String(rawHref || '').trim();
  if (!u) return '';
  if (u.includes('uddg=')) {
    try {
      const m = u.match(/uddg=([^&]+)/);
      if (m && m[1]) u = globalThis.decodeURIComponent(m[1]);
    } catch { }
  }
  return u;
}

export async function searchDuckDuckGo(page, query) {
  try {
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    const bodyText = await page.evaluate(() => document.body?.innerText || '');
    if (/captcha|anomaly|robot|blocked|confirm you are human/i.test(bodyText)) {
      return { blocked: true, links: [] };
    }
    const rawLinks = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a.result__a, a.result__url'))
        .map(a => a.href || '')
        .filter(Boolean)
    );
    const links = [];
    for (const raw of rawLinks) {
      const target = decodeDdgLink(raw);
      if (
        target.startsWith('http') &&
        !target.includes('duckduckgo.com') &&
        !target.includes('bancoresidencia') &&
        !/\.pdf(\?|$)/i.test(target) &&
        !links.includes(target)
      ) {
        links.push(target);
      }
    }
    return { blocked: false, links: links.slice(0, 7) };
  } catch {
    return { blocked: false, links: [] };
  }
}

export async function searchBing(page, query) {
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&cc=BR&setlang=pt-BR`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.waitForSelector('li.b_algo h2 a', { timeout: 5000 }).catch(() => { });
    const bodyText = await page.evaluate(() => document.body?.innerText || '');
    if (/captcha|verify you are human|confirm you are human/i.test(bodyText)) {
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
      if (
        target.startsWith('http') &&
        !target.includes('bing.com') &&
        !target.includes('bancoresidencia') &&
        !/\.pdf(\?|$)/i.test(target) &&
        !links.includes(target)
      ) {
        links.push(target);
      }
    }
    return { blocked: false, links: links.slice(0, 7) };
  } catch {
    return { blocked: false, links: [] };
  }
}

const SKIP_DOMAINS = ['sanarmed.com']; // Cloudflare anti-bot wall em headless

function prioritizeLinks(links) {
  const scoreDomain = url => {
    if (url.includes('med.estrategia.com')) return 100;
    if (url.includes('estrategiamed.com.br')) return 90;
    if (url.includes('medbrave.com.br')) return 80;
    if (url.includes('oslermedicina.com.br')) return 75;
    if (url.includes('questoes.grancursosonline.com.br')) return 65;
    if (url.includes('qconcursos.com')) return 60;
    if (url.includes('medq.com.br')) return 55;
    return 20;
  };
  return [...links]
    .filter(u => !SKIP_DOMAINS.some(d => u.includes(d)))
    .sort((a, b) => scoreDomain(b) - scoreDomain(a));
}

export async function findCandidateUrls(page, q) {
  const kw = extractQueryKeywords(q.statement, 7);
  const kwShort = extractQueryKeywords(q.statement, 5);
  const banca = String(q.banca || q.institution || '').trim();
  const year = q.year ? String(q.year) : '';

  const allLinks = [];
  const addLinks = arr => {
    for (const u of arr) {
      if (!allLinks.includes(u)) allLinks.push(u);
    }
  };

  // Query 1: Estratégia MED direto via DuckDuckGo (pública e com solução comentada)
  const q1 = `${kw} site:med.estrategia.com`;
  let res1 = await searchDuckDuckGo(page, q1);
  addLinks(res1.links);

  // Query 2: Demais bancos de questões médicas sem CAPTCHA bloqueante
  if (allLinks.length < 2) {
    const q2 = `${kw} (site:medbrave.com.br OR site:oslermedicina.com.br OR site:questoes.grancursosonline.com.br OR site:qconcursos.com OR site:medq.com.br)`;
    const res2 = await searchDuckDuckGo(page, q2);
    addLinks(res2.links);
  }

  // Query 3: Busca ampla com contexto de prova de residência
  if (allLinks.length === 0) {
    const q3 = `${kwShort} ${banca} ${year} questao gabarito`.replace(/\s+/g, ' ').trim();
    let res3 = await searchDuckDuckGo(page, q3);
    if (res3.blocked || res3.links.length === 0) {
      res3 = await searchBing(page, q3);
    }
    addLinks(res3.links);
  }

  return prioritizeLinks(allLinks).slice(0, 6);
}

function matchOptionByText(candidateText, options) {
  let best = null;
  let bestSim = 0;
  for (const o of options || []) {
    const sim = textSimilarity(candidateText, o?.text || '');
    if (sim >= 0.74 && sim > bestSim) {
      bestSim = sim;
      best = o;
    }
  }
  return best ? { option: best, similarity: bestSim } : null;
}

function extractPageOptionTexts(pageText) {
  const map = {};
  const reA = /Alternativa\s+([A-E])\s*\n([^\n]{3,350})/gi;
  let m;
  while ((m = reA.exec(pageText)) !== null) {
    const l = m[1].toUpperCase();
    if (!map[l]) map[l] = m[2].trim();
  }
  const reB = /(?:^|\n)\s*([A-E])\s*[\)\.\-]\s+([^\n]{3,350})/g;
  while ((m = reB.exec(pageText)) !== null) {
    const l = m[1].toUpperCase();
    if (!map[l]) map[l] = m[2].trim();
  }
  return map;
}

function checkCommentaryConflict(existingCommentary, candidateLetter) {
  const comm = String(existingCommentary || '').trim();
  if (!comm || comm.length < 40) return false;
  if (candidateLetter === 'ANULADA') {
    return !/\banulada\b/i.test(comm) && /(?:alternativa|gabarito|op[çc][ãa]o)\s+(?:correta|certa|[ée])\s*(?:a\s+)?(?:letra\s+)?[A-E]\b/i.test(comm);
  }
  const m = comm.match(/(?:gabarito(?:\s+oficial)?|alternativa\s+correta|op[çc][ãa]o\s+correta|resposta\s+correta)\s*[:\-]?\s*(?:a\s+)?(?:alternativa|letra|op[çc][ãa]o)?\s*\b([A-E])\b/i);
  if (m && m[1]) {
    return m[1].toUpperCase() !== candidateLetter;
  }
  return false;
}

export async function inspectPageForGabarito(page, q, options, matchScore) {
  // 0. Extração estruturada direta de payload SSR/Nuxt (ex: window.__NUXT__ no Estratégia MED)
  const nuxtCorrect = await page.evaluate(() => {
    try {
      const seen = new WeakSet();
      const findCorrectArr = (obj, depth = 0) => {
        if (!obj || typeof obj !== 'object' || depth > 10 || seen.has(obj)) return null;
        seen.add(obj);
        if (Array.isArray(obj) && obj.length >= 2 && obj[0] && typeof obj[0] === 'object' && 'correct' in obj[0]) {
          return obj;
        }
        for (const k of Object.keys(obj)) {
          const r = findCorrectArr(obj[k], depth + 1);
          if (r) return r;
        }
        return null;
      };
      const arr = findCorrectArr(window.__NUXT__);
      if (!arr) return null;
      const trues = arr.filter(o => o && o.correct === true);
      if (trues.length !== 1) return null;
      const chosen = trues[0];
      const rawBody = String(chosen.body_text || chosen.body || chosen.text || '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return { text: rawBody, position: chosen.position ?? null };
    } catch {
      return null;
    }
  });

  if (nuxtCorrect && nuxtCorrect.text && nuxtCorrect.text.length >= 1) {
    const m = matchOptionByText(nuxtCorrect.text, options);
    if (m) {
      const localLetter = String(m.option.letter).toUpperCase();
      return {
        matched_letter: localLetter,
        matched_text: m.option.text,
        page_letter: typeof nuxtCorrect.position === 'number' && nuxtCorrect.position >= 1 && nuxtCorrect.position <= 5
          ? ['A', 'B', 'C', 'D', 'E'][nuxtCorrect.position - 1]
          : null,
        page_answer_text: nuxtCorrect.text.slice(0, 220),
        text_similarity: m.similarity,
        extraction_method: 'nuxt_structured_correct',
        confidence_tier: 'ALTISSIMA_CONFIANCA',
        conflict_with_commentary: checkCommentaryConflict(q.commentary, localLetter)
      };
    }
  }

  // Tenta expandir solução pública quando disponível (ex: Estratégia MED, Gran)
  await page.getByText(/Ver solu[çc][ãa]o/i).first().click({ timeout: 2500 }).catch(() => { });
  await page.waitForTimeout(1200);

  const pageData = await page.evaluate(() => {
    const bodyText = document.body?.innerText || '';
    const html = document.documentElement?.innerHTML || '';
    let domCorrectText = '';
    const selectors = [
      '[data-correct="true"]',
      '.correct-answer',
      '.is-correct',
      '.alternativa-correta',
      '.gabarito-correto',
      '.answer-correct',
      '.option.correct'
    ];
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      const t = (el?.innerText || '').trim();
      if (t.length >= 3) {
        domCorrectText = t;
        break;
      }
    }
    return { bodyText, html, domCorrectText };
  });

  if (/confirm you are human|verify you are human|checking your browser|fa[çc]a login para ver/i.test(pageData.bodyText)) {
    return null;
  }

  const pageOptMap = extractPageOptionTexts(pageData.bodyText);

  // 1. Extração via DOM marcado como correto + validação semântica por texto
  if (pageData.domCorrectText) {
    const m = matchOptionByText(pageData.domCorrectText, options);
    if (m) {
      return {
        matched_letter: String(m.option.letter).toUpperCase(),
        matched_text: m.option.text,
        page_letter: null,
        page_answer_text: pageData.domCorrectText.slice(0, 220),
        text_similarity: m.similarity,
        extraction_method: 'dom_correct_element',
        confidence_tier: 'ALTISSIMA_CONFIANCA',
        conflict_with_commentary: checkCommentaryConflict(q.commentary, String(m.option.letter).toUpperCase())
      };
    }
  }

  // 2. Questão anulada explicitamente na página/solução
  const anuladaRx = /(?:gabarito(?:\s+oficial)?|quest[aã]o)\s*(?:foi|:|\-)?\s*(?:oficialmente\s+)?anulada\b/i;
  if (anuladaRx.test(pageData.bodyText)) {
    return {
      matched_letter: 'ANULADA',
      matched_text: 'Questão anulada pela banca',
      page_letter: 'ANULADA',
      page_answer_text: 'Questão anulada',
      text_similarity: 1.0,
      extraction_method: 'anulada_explicit',
      confidence_tier: matchScore.stmtRatio >= 0.72 && matchScore.matchedOptions >= 2 ? 'ALTISSIMA_CONFIANCA' : 'MEDIA_CONFIANCA',
      conflict_with_commentary: checkCommentaryConflict(q.commentary, 'ANULADA')
    };
  }

  // 3. Texto explícito de gabarito no corpo visível OU no payload SSR hidratado (Estratégia/etc.)
  const textSources = [pageData.bodyText, pageData.html.replace(/\\u003C[^>]+\\u003E|<[^>]+>/g, ' ')];
  const gabPatterns = [
    /(?:portanto,?\s*o\s+gabarito\s+[ée]\s+(?:a\s+)?|gabarito(?:\s+oficial|\s+definitivo)?\s*[:\-–]?\s*|resposta\s+correta\s*[:\-–]?\s*|alternativa\s+correta\s*[:\-–]?\s*)(?:a\s+)?(?:alternativa|letra|op[çc][ãa]o)?\s*\b([A-E])\b(?:\s*[:\)\-–]\s*([^\n]{4,180}))?/i,
    /(?:gabarito|resposta)\s*[:\-]\s*\b([A-E])\b/i
  ];

  let foundLetter = null;
  let inlineCandidateText = '';
  for (const src of textSources) {
    for (const rx of gabPatterns) {
      const gm = src.match(rx);
      if (gm && gm[1]) {
        foundLetter = gm[1].toUpperCase();
        inlineCandidateText = (gm[2] || '').trim();
        break;
      }
    }
    if (foundLetter) break;
  }

  if (!foundLetter) return null;

  // Tenta validar o texto da alternativa encontrada na página contra o nosso banco (previne embaralhamento!)
  const pageCandidateText = inlineCandidateText.length >= 6 ? inlineCandidateText : (pageOptMap[foundLetter] || '');
  if (pageCandidateText && pageCandidateText.length >= 5) {
    const m = matchOptionByText(pageCandidateText, options);
    if (m) {
      const localLetter = String(m.option.letter).toUpperCase();
      return {
        matched_letter: localLetter,
        matched_text: m.option.text,
        page_letter: foundLetter,
        page_answer_text: pageCandidateText.slice(0, 220),
        text_similarity: m.similarity,
        extraction_method: localLetter !== foundLetter ? 'remapped_option_text' : 'page_gabarito_plus_option_text',
        confidence_tier: 'ALTISSIMA_CONFIANCA',
        conflict_with_commentary: checkCommentaryConflict(q.commentary, localLetter)
      };
    }
  }

  // Fallback seguro apenas quando as alternativas estão na mesma ordem sequencial (A..E alinhadas)
  const localHasLetter = (options || []).some(o => String(o?.letter || '').toUpperCase() === foundLetter);
  if (localHasLetter && matchScore.positionalAligned) {
    return {
      matched_letter: foundLetter,
      matched_text: options.find(o => String(o?.letter || '').toUpperCase() === foundLetter)?.text || '',
      page_letter: foundLetter,
      page_answer_text: pageCandidateText || null,
      text_similarity: null,
      extraction_method: 'positional_aligned_letter',
      confidence_tier: matchScore.stmtRatio >= 0.75 && matchScore.matchedOptions >= 4 ? 'ALTISSIMA_CONFIANCA' : 'MEDIA_CONFIANCA',
      conflict_with_commentary: checkCommentaryConflict(q.commentary, foundLetter)
    };
  }

  return null;
}
