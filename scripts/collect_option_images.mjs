#!/usr/bin/env node
/**
 * Coletor Web de Imagens para Alternativas (Opções A–E)
 * Lê data/images_para_correcao/option_image_issues.json, abre URLs validadas
 * (via --urls-file ou Bing fallback), extrai as imagens de cada alternativa
 * afetada, converte para WebP em data/images_para_correcao/option_candidates/
 * e grava data/images_para_correcao/option_candidates.json para revisão na aba
 * "Alt. c/ Imagem" do servidor de triagem.
 *
 * Uso:
 *   node scripts/collect_option_images.mjs --limit=10 --status=aprovada,para_correcao,nao_triada
 *   node scripts/collect_option_images.mjs --urls-file=data/images_para_correcao/opt_urls_1.json
 */

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { normalizeText, firstNWords, scorePageMatch, searchBing } from './web_rescue_engine.mjs';

const ISSUES_JSON = path.resolve('data/images_para_correcao/option_image_issues.json');
const OPT_CAND_DIR = path.resolve('data/images_para_correcao/option_candidates');
const OPT_CAND_JSON = path.resolve('data/images_para_correcao/option_candidates.json');

fs.mkdirSync(OPT_CAND_DIR, { recursive: true });

const BAD_SRC_RE = /logo|avatar|icon|favicon|banner|ads|sprite|emoji|medevo|sanar|estrategia|medway|medcof|medcurso|medgrupo|hardwork|\/api\/images\/website\/|\/assets\/|signature\.webp|r1_direct_access/i;

function loadOptCandidates() {
  try {
    if (fs.existsSync(OPT_CAND_JSON)) return JSON.parse(fs.readFileSync(OPT_CAND_JSON, 'utf8'));
  } catch { }
  return { updated_at: new Date().toISOString(), items: {} };
}

function saveOptCandidates(store) {
  store.updated_at = new Date().toISOString();
  fs.writeFileSync(OPT_CAND_JSON, JSON.stringify(store, null, 2));
}

async function extractOptionImagesFromPage(page, affectedLetters) {
  return page.evaluate((letters) => {
    const isBadSrc = (s) => !s || s.startsWith('data:image/svg') || /logo|avatar|icon|favicon|banner|ads|sprite|emoji|medevo|sanar|estrategia|medway|medcof|medcurso|medgrupo|hardwork|\/api\/images\/website\/|\/assets\/|signature\.webp|r1_direct_access/i.test(s);
    const byLetter = {};
    const allImgs = Array.from(document.querySelectorAll('img')).map(im => {
      const rect = im.getBoundingClientRect();
      return {
        src: im.currentSrc || im.src || '',
        w: im.naturalWidth || Math.round(rect.width),
        h: im.naturalHeight || Math.round(rect.height),
        top: rect.top,
        el: im
      };
    }).filter(x => x.src && !isBadSrc(x.src) && x.w >= 60 && x.h >= 60);

    // 1. Try matching imgs inside containers labeled A), B), C), D), E)
    for (const lt of letters) {
      const reOpt = new RegExp(`^\\s*\\(?${lt}\\)?[\\)\\.\\-:\\s]`, 'i');
      for (const im of allImgs) {
        let p = im.el.parentElement;
        for (let depth = 0; depth < 4 && p; depth++, p = p.parentElement) {
          const txt = (p.innerText || '').trim();
          if (txt.length > 0 && txt.length < 400 && reOpt.test(txt)) {
            if (!byLetter[lt]) byLetter[lt] = im.src;
            break;
          }
        }
        if (byLetter[lt]) break;
      }
    }

    // 2. Fallback: if we found >= letters.length distinct images in vertical order and none mapped yet
    const mappedCount = Object.keys(byLetter).length;
    if (mappedCount === 0 && allImgs.length >= letters.length) {
      const sorted = allImgs.sort((a, b) => a.top - b.top);
      // Take the last cluster of `letters.length` images if there is a main image before them, or first N
      const startIdx = sorted.length === letters.length + 1 ? 1 : 0;
      for (let i = 0; i < letters.length; i++) {
        if (sorted[startIdx + i]) byLetter[letters[i]] = sorted[startIdx + i].src;
      }
    }

    return byLetter;
  }, affectedLetters);
}

async function downloadToWebp(page, imgUrl, outPath) {
  let buf = null;
  if (imgUrl.startsWith('data:image/')) {
    const m = imgUrl.match(/^data:[^;]+;base64,(.+)$/);
    if (m) buf = Buffer.from(m[1], 'base64');
  } else {
    const resp = await page.request.get(imgUrl, { timeout: 12000 }).catch(() => null);
    if (resp && resp.ok()) {
      const ab = await resp.body();
      buf = Buffer.from(ab);
    }
  }
  if (!buf || buf.length < 400) return null;
  const info = await sharp(buf).webp({ quality: 90, effort: 5, smartSubsample: true }).toFile(outPath);
  return info;
}

async function main() {
  if (!fs.existsSync(ISSUES_JSON)) {
    console.error('❌ Rode primeiro: node scripts/audit_option_images.mjs');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const limitArg = args.find(a => a.startsWith('--limit='));
  const statusArg = args.find(a => a.startsWith('--status='));
  const urlsFileArg = args.find(a => a.startsWith('--urls-file='));

  const limit = limitArg ? parseInt(limitArg.split('=')[1], 10) : 10;
  const allowedStatuses = statusArg ? new Set(statusArg.split('=')[1].split(',').map(s => s.trim())) : null;
  const externalUrlsMap = urlsFileArg && fs.existsSync(urlsFileArg.split('=')[1])
    ? JSON.parse(fs.readFileSync(urlsFileArg.split('=')[1], 'utf8'))
    : {};

  const issuesData = JSON.parse(fs.readFileSync(ISSUES_JSON, 'utf8'));
  const candStore = loadOptCandidates();

  let targets = (issuesData.items || []).filter(it => {
    if (allowedStatuses && !allowedStatuses.has(it.triage_status)) return false;
    if (Object.keys(externalUrlsMap).length > 0 && !externalUrlsMap[it.code] && !externalUrlsMap[it.key]) return false;
    // Skip if all affected options already have candidates
    const existing = candStore.items[it.key]?.options || {};
    const missing = (it.affected_options || []).some(ao => !existing[ao.letter]?.local_filename);
    return missing;
  });

  if (limit > 0) targets = targets.slice(0, limit);
  console.log(`🔎 [Coletor Alternativas] Alvos: ${targets.length} questões`);
  if (targets.length === 0) return;

  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 900 }
  });
  const page = await ctx.newPage();

  let rescuedQuestions = 0;
  for (const item of targets) {
    const qSnippet = firstNWords(item.statement, 25);
    console.log(`\n📌 [${item.code}] (${item.triage_status}) Buscando: "${qSnippet.slice(0, 75)}..."`);
    const manualUrls = externalUrlsMap[item.code] || externalUrlsMap[item.key] || [];
    const bingRes = manualUrls.length > 0 ? null : await searchBing(page, `"${qSnippet}" -site:sanarmed.com`);
    const urls = manualUrls.length > 0 ? manualUrls : (bingRes?.links || []);

    if (urls.length === 0) {
      console.log('  ⚠️ Nenhuma URL encontrada.');
      continue;
    }

    const letters = (item.affected_options || []).map(o => o.letter).filter(Boolean);
    for (const u of urls) {
      try {
        await page.goto(u, { waitUntil: 'networkidle', timeout: 18000 }).catch(() => {});
        await page.waitForTimeout(800);
        const match = await scorePageMatch(page, item.statement, item.options || []);
        console.log(`     • ${u.slice(0, 60)} -> stmt=${match.stmtRatio}`);
        if (!match.ok && match.stmtRatio < 0.72) continue;

        const foundMap = await extractOptionImagesFromPage(page, letters);
        const savedOpts = { ...(candStore.items[item.key]?.options || {}) };
        let savedCount = 0;

        for (const [lt, imgUrl] of Object.entries(foundMap)) {
          if (BAD_SRC_RE.test(imgUrl)) continue;
          const fileName = `${item.code}_opt_${lt}.webp`.replace(/[^a-zA-Z0-9._-]/g, '_');
          const outPath = path.join(OPT_CAND_DIR, fileName);
          const info = await downloadToWebp(page, imgUrl, outPath);
          if (info && info.width >= 60 && info.height >= 60) {
            savedOpts[lt] = {
              letter: lt,
              local_filename: fileName,
              width: info.width,
              height: info.height,
              source_img_url: imgUrl,
              page_url: page.url(),
              rescued_at: new Date().toISOString()
            };
            savedCount++;
          }
        }

        if (savedCount > 0) {
          candStore.items[item.key] = {
            key: item.key,
            code: item.code,
            options: savedOpts,
            updated_at: new Date().toISOString()
          };
          saveOptCandidates(candStore);
          rescuedQuestions++;
          console.log(`  ✅ ${savedCount}/${letters.length} imagens de alternativas salvas!`);
          break;
        }
      } catch (err) {
        console.log(`     ⚠️ Erro: ${err.message.slice(0, 80)}`);
      }
    }
  }

  await browser.close();
  console.log(`\n🏁 Concluído: ${rescuedQuestions}/${targets.length} questões com alternativas resgatadas.`);
}

main().catch(err => {
  console.error('❌ Erro fatal:', err);
  process.exit(1);
});
