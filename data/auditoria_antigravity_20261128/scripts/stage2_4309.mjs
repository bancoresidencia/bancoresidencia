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
  return String(str || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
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
  return normalizeForLex(str).split(' ').filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function extractCommand(statement) {
  const s = String(statement || '').trim();
  const parts = s.split(/(?<=[.?!])\s+/);
  return parts.length <= 2 ? s : parts.slice(-2).join(' ');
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
            leaves.push({ tree_id: crypto.createHash('sha256').update(fullStr).digest('hex').slice(0, 12), parts, full: fullStr, especialidade: esp });
            validPrefixes.add(JSON.stringify(parts));
          }
        }
      }
    }
  }
  return { leaves, validPrefixes };
}

async function main() {
  const t0 = Date.now();
  const tree = JSON.parse(fs.readFileSync(TREE_PATH, 'utf8'));
  const { leaves, validPrefixes } = flattenTree(tree);
  const dim = 384;
  const buf = fs.readFileSync(path.join(OUT_DIR, 'tree_embeddings_v3.f32'));
  const treeEmbs = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);

  const extractor = await pipeline('feature-extraction', 'Xenova/paraphrase-multilingual-MiniLM-L12-v2', { local_files_only: true });

  const df = new Map();
  const leafTokens = leaves.map((l) => {
    const toks = tokenize(l.parts.slice(1).join(' '));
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
    const idx = Array.from({ length: N }, (_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const rankMap = new Int32Array(N);
    for (let r = 0; r < N; r++) rankMap[idx[r]] = r + 1;
    return rankMap;
  }

  function semanticRanks(qEmb) {
    const scores = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      const off = i * dim;
      for (let j = 0; j < dim; j++) s += qEmb[j] * treeEmbs[off + j];
      scores[i] = s;
    }
    const idx = Array.from({ length: N }, (_, i) => i).sort((a, b) => scores[b] - scores[a]);
    const rankMap = new Int32Array(N);
    for (let r = 0; r < N; r++) rankMap[idx[r]] = r + 1;
    return rankMap;
  }

  const eligible = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'eligible_4309.json'), 'utf8'));
  const outStream = fs.createWriteStream(path.join(OUT_DIR, 'eligible_4004_candidates.jsonl'), 'utf8');

  for (let pIdx = 0; pIdx < eligible.length; pIdx++) {
    const q = eligible[pIdx];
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
      rrf[i] = 1 / (60 + semFull[i]) + 1 / (60 + semCmd[i]) + 1 / (60 + lexFull[i]) + 1 / (60 + lexCmd[i]);
    }
    const sortedIdx = Array.from({ length: N }, (_, i) => i).sort((a, b) => rrf[b] - rrf[a]);

    const chosen = [];
    const chosenSet = new Set();
    const seenEsp = new Set();
    for (const i of sortedIdx) {
      if (chosen.length >= 7) break;
      chosen.push(i);
      chosenSet.add(i);
      seenEsp.add(leaves[i].especialidade);
    }
    for (const i of sortedIdx) {
      if (chosen.length >= 10) break;
      if (!chosenSet.has(i) && !seenEsp.has(leaves[i].especialidade)) {
        chosen.push(i);
        chosenSet.add(i);
        seenEsp.add(leaves[i].especialidade);
      }
    }
    for (const i of sortedIdx) {
      if (chosen.length >= 10) break;
      if (!chosenSet.has(i)) { chosen.push(i); chosenSet.add(i); }
    }

    const candidates = chosen.map((i, rank) => ({ rank: rank + 1, path: leaves[i].full }));
    outStream.write(JSON.stringify({
      ...q,
      backup_valid: q.backup_path.length > 0 && validPrefixes.has(JSON.stringify(q.backup_path)),
      supabase_valid: q.supabase_path.length > 0 && validPrefixes.has(JSON.stringify(q.supabase_path)),
      candidates_top10: candidates,
    }) + '\n');

    if ((pIdx + 1) % 500 === 0) console.log(`Processed ${pIdx + 1}/${eligible.length}`);
  }
  outStream.end();
  console.log(`Stage 2 (4,004) complete in ${((Date.now() - t0) / 1000).toFixed(2)}s`);
}

main().catch((err) => { console.error(err); process.exit(1); });
