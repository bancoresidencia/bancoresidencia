import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline, env } from 'file:///C:/bancoresidencia/bancoresidencia/node_modules/@xenova/transformers/src/transformers.js';

const TREE_PATH = 'C:/Users/cnath/Documents/Codex/2026-11-27/es/work/tree.json';
const OUT_DIR = 'C:/Users/cnath/Documents/Codex/2026-11-27/es/outputs/auditoria_antigravity_20261128';
const MODEL_CACHE = 'C:/bancoresidencia/bancoresidencia/node_modules/@xenova/transformers/.cache';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = MODEL_CACHE;
env.cacheDir = MODEL_CACHE;

function normalizeForLex(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOPWORDS = new Set([
  'de','da','do','das','dos','e','em','no','na','nos','nas','um','uma','uns','umas',
  'o','a','os','as','para','por','com','sem','sob','sobre','entre','que','qual','quais',
  'paciente','anos','sexo','masculino','feminino','apresenta','refere','exame','fisico',
  'quadro','clinico','diagnostico','conduta','melhor','mais','provavel','assinale','alternativa',
  'correta','incorreta','exceto','nao','sim','ao','aos','ela','ele','seu','sua','seus','suas',
  'foi','sao','esta','estao','tem','tinha','pode','ser','como','pelo','pela','pelos','pelas'
]);

function tokenize(str) {
  return normalizeForLex(str)
    .split(' ')
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function extractCommand(statement) {
  const s = String(statement || '').trim();
  const parts = s.split(/(?<=[.?!])\s+/);
  if (parts.length <= 2) return s;
  return parts.slice(-2).join(' ');
}

function flattenTree(tree) {
  const leaves = [];
  const validPrefixes = new Set();
  for (const espObj of tree) {
    const esp = espObj.especialidade;
    validPrefixes.add(JSON.stringify([esp]));
    for (const temaObj of espObj.temas || []) {
      const tema = temaObj.tema;
      validPrefixes.add(JSON.stringify([esp, tema]));
      for (const focoObj of temaObj.focos || []) {
        const foco = focoObj.foco;
        validPrefixes.add(JSON.stringify([esp, tema, foco]));
        for (const subObj of focoObj.subfocos || []) {
          const sub = subObj.subfoco;
          validPrefixes.add(JSON.stringify([esp, tema, foco, sub]));
          for (const subsub of subObj.sub_subfocos || []) {
            const parts = [esp, tema, foco, sub, subsub];
            const fullStr = parts.join(' > ');
            const id = crypto.createHash('sha256').update(fullStr).digest('hex').slice(0, 12);
            leaves.push({
              tree_id: id,
              parts,
              full: fullStr,
              leaf: subsub,
              especialidade: esp,
            });
            validPrefixes.add(JSON.stringify(parts));
          }
        }
      }
    }
  }
  return { leaves, validPrefixes };
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

async function main() {
  const t0 = Date.now();
  const treeRaw = fs.readFileSync(TREE_PATH);
  const treeSha = crypto.createHash('sha256').update(treeRaw).digest('hex');
  const tree = JSON.parse(treeRaw.toString('utf8'));
  const { leaves, validPrefixes } = flattenTree(tree);
  console.log(`Tree SHA-256: ${treeSha}, leaves: ${leaves.length}`);

  const extractor = await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', {
    local_files_only: true,
  });

  const embCachePath = path.join(OUT_DIR, 'tree_embeddings_v3.f32');
  const dim = 384;
  let treeEmbs;

  if (fs.existsSync(embCachePath) && fs.statSync(embCachePath).size === leaves.length * dim * 4) {
    console.log('Loading cached tree embeddings...');
    const buf = fs.readFileSync(embCachePath);
    treeEmbs = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  } else {
    console.log('Computing tree embeddings offline...');
    treeEmbs = new Float32Array(leaves.length * dim);
    const batchSize = 64;
    for (let i = 0; i < leaves.length; i += batchSize) {
      const batch = leaves.slice(i, i + batchSize).map((l) => l.full);
      const out = await extractor(batch, { pooling: 'mean', normalize: true });
      treeEmbs.set(out.data, i * dim);
      if ((i / batchSize) % 20 === 0) console.log(`  embedded ${i}/${leaves.length}`);
    }
    fs.writeFileSync(embCachePath, Buffer.from(treeEmbs.buffer));
  }

  // Build inverted index for lexical BM25-like scoring
  const df = new Map();
  const leafTokens = leaves.map((l) => {
    const toks = tokenize(l.parts.slice(1).join(' ')); // emphasize tema..sub_subfoco
    const uniq = new Set(toks);
    for (const t of uniq) df.set(t, (df.get(t) || 0) + 1);
    return { toks, uniq, len: toks.length || 1 };
  });
  const N = leaves.length;
  const avgLen = leafTokens.reduce((a, b) => a + b.len, 0) / N;

  function lexicalRanks(queryText) {
    const qToks = Array.from(new Set(tokenize(queryText)));
    const scores = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const lt = leafTokens[i];
      let s = 0;
      for (const qt of qToks) {
        if (!lt.uniq.has(qt)) continue;
        const idf = Math.log(1 + (N - (df.get(qt) || 0) + 0.5) / ((df.get(qt) || 0) + 0.5));
        const tf = lt.toks.filter((x) => x === qt).length;
        s += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (lt.len / avgLen))));
      }
      scores[i] = s;
    }
    const idx = Array.from({ length: N }, (_, i) => i);
    idx.sort((a, b) => scores[b] - scores[a]);
    const rankMap = new Int32Array(N);
    for (let r = 0; r < N; r++) rankMap[idx[r]] = r + 1;
    return { rankMap, scores };
  }

  function semanticRanks(qEmb) {
    const scores = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      const off = i * dim;
      for (let j = 0; j < dim; j++) s += qEmb[j] * treeEmbs[off + j];
      scores[i] = s;
    }
    const idx = Array.from({ length: N }, (_, i) => i);
    idx.sort((a, b) => scores[b] - scores[a]);
    const rankMap = new Int32Array(N);
    for (let r = 0; r < N; r++) rankMap[idx[r]] = r + 1;
    return { rankMap, scores };
  }

  const pilot = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'pilot_100.json'), 'utf8'));
  const enriched = [];

  for (let pIdx = 0; pIdx < pilot.length; pIdx++) {
    const q = pilot[pIdx];
    const fullText = `${q.statement} ${q.options.map((o) => o.text).join(' ')}`;
    const cmdText = extractCommand(q.statement);

    const outFull = await extractor(fullText, { pooling: 'mean', normalize: true });
    const outCmd = await extractor(cmdText, { pooling: 'mean', normalize: true });

    const semFull = semanticRanks(outFull.data);
    const semCmd = semanticRanks(outCmd.data);
    const lexFull = lexicalRanks(fullText);
    const lexCmd = lexicalRanks(cmdText);

    const rrf = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      rrf[i] =
        1 / (60 + semFull.rankMap[i]) +
        1 / (60 + semCmd.rankMap[i]) +
        1 / (60 + lexFull.rankMap[i]) +
        1 / (60 + lexCmd.rankMap[i]);
    }

    const sortedIdx = Array.from({ length: N }, (_, i) => i).sort((a, b) => rrf[b] - rrf[a]);

    // Top 15 overall + ensure best 1 from each specialty not yet represented (up to 20 total)
    const chosen = [];
    const chosenSet = new Set();
    const seenEsp = new Set();
    for (const i of sortedIdx) {
      if (chosen.length >= 15) break;
      chosen.push(i);
      chosenSet.add(i);
      seenEsp.add(leaves[i].especialidade);
    }
    for (const i of sortedIdx) {
      if (chosen.length >= 20) break;
      if (!chosenSet.has(i) && !seenEsp.has(leaves[i].especialidade)) {
        chosen.push(i);
        chosenSet.add(i);
        seenEsp.add(leaves[i].especialidade);
      }
    }
    for (const i of sortedIdx) {
      if (chosen.length >= 20) break;
      if (!chosenSet.has(i)) {
        chosen.push(i);
        chosenSet.add(i);
      }
    }

    const candidates = chosen.map((i, rank) => ({
      rank: rank + 1,
      tree_id: leaves[i].tree_id,
      path: leaves[i].full,
      rrf: Number(rrf[i].toFixed(5)),
    }));

    const bKey = JSON.stringify(q.backup_path);
    const sKey = JSON.stringify(q.supabase_path);

    enriched.push({
      ...q,
      command_text: cmdText,
      backup_valid_in_tree: q.backup_path.length > 0 && validPrefixes.has(bKey),
      backup_is_leaf: q.backup_path.length === 5 && validPrefixes.has(bKey),
      supabase_valid_in_tree: q.supabase_path.length > 0 && validPrefixes.has(sKey),
      supabase_is_leaf: q.supabase_path.length === 5 && validPrefixes.has(sKey),
      candidates_top20: candidates,
    });
  }

  fs.writeFileSync(path.join(OUT_DIR, 'pilot_100_candidates.json'), JSON.stringify(enriched, null, 2), 'utf8');
  console.log(`Stage 2 complete in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
