import fs from 'node:fs';
import path from 'node:path';
import {
  API_KEYS,
  PAID_KEY,
  getSpecialtyGuideline,
  sanitizeText,
  fetchImagePart
} from './solve_questions_engine.mjs';

const DEFAULT_VISION_MODELS = [
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite'
];

const hasMarkdownBold = str => /\*\*[^*\n]{2,}\*\*/.test(String(str || ''));
const normalizeSemicolons = s =>
  String(s || '').replace(/;\s*(\*\*)?([a-zà-úA-ZÀ-Ú0-9])/g, (_, b = '', c) => `. ${b}${c.toUpperCase()}`);
const sanitizePg = s =>
  String(s || '').replace(/\u0000/g, '').replace(/\\u0000/g, '').replace(/[\u0000-\u0008\u000B-\u000C\u000E-\u001F]/g, '');

const BLIND_REFUSAL_RX = /(?:n[ãa]o\s+(?:consigo|foi\s+poss[íi]vel|posso)\s+(?:ver|visualizar|acessar)\s+a\s+imagem|imagem\s+n[ãa]o\s+(?:fornecida|anexada|dispon[íi]vel|vis[íi]vel)|sem\s+acesso\s+[àa]\s+imagem)/i;

let pairCursor = 0;
const cooldownUntil = new Map();

function nextFreeVisionPair(models) {
  const now = Date.now();
  const total = API_KEYS.length * models.length;
  for (let i = 0; i < total; i++) {
    const idx = (pairCursor + i) % total;
    const keyIdx = Math.floor(idx / models.length);
    const model = models[idx % models.length];
    const pk = `${keyIdx}_${model}`;
    if ((cooldownUntil.get(pk) || 0) <= now) {
      pairCursor = (idx + 1) % total;
      return { key: API_KEYS[keyIdx], keyIdx, model, pk };
    }
  }
  return null;
}

export function resolveImageRef(ref) {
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
    for (const c of candidates) {
      if (fs.existsSync(c)) return c;
    }
    const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (sbUrl) return `${sbUrl}/storage/v1/object/public/questoes/${rel}`;
  }
  return t;
}

export function isImagePathText(text) {
  const t = String(text || '').trim();
  return (
    (t.startsWith('http://') || t.startsWith('https://') || t.startsWith('/images/') || t.startsWith('/storage/questoes/')) &&
    /\.(webp|png|jpe?g|gif)(\?.*)?$/i.test(t)
  );
}

export function extractQuestionImageUrls(question) {
  const urls = [];
  if (question.imageUrl) urls.push(resolveImageRef(question.imageUrl));
  if (question.image_url) urls.push(resolveImageRef(question.image_url));
  if (Array.isArray(question.images)) {
    for (const img of question.images) {
      if (typeof img === 'string' && img.trim()) urls.push(resolveImageRef(img.trim()));
    }
  }
  const statement = String(question.statement || '');
  const imgRegex = /!\[.*?\]\((https?:\/\/[^\s)]+|\/images\/[^\s)]+|[^\s)]+\.(?:png|jpe?g|webp|gif))\)/gi;
  let m;
  while ((m = imgRegex.exec(statement)) !== null) urls.push(resolveImageRef(m[1]));

  if (Array.isArray(question.options)) {
    for (const opt of question.options) {
      if (opt?.imageUrl) urls.push(resolveImageRef(opt.imageUrl));
      if (opt?.image_url) urls.push(resolveImageRef(opt.image_url));
      if (isImagePathText(opt?.text)) urls.push(resolveImageRef(opt.text));
    }
  }
  return Array.from(new Set(urls.filter(Boolean)));
}

export async function solveImageQuestionDeep(question, {
  models = DEFAULT_VISION_MODELS,
  thinkingLevel = 'low',
  forcePaid = false
} = {}) {
  const isAnuladaInit = Boolean(question.is_anulada || question.isAnulada);
  const goldAnswer = String(question.correctAnswer || question.correct_answer || (isAnuladaInit ? 'ANULADA' : '')).toUpperCase().trim();
  if (!goldAnswer) {
    throw new Error(`Questão ${question.id} sem gabarito oficial homologado (bloqueada pela Âncora de Ouro).`);
  }

  const labeledParts = [];
  const stmtImgUrls = [];
  if (question.imageUrl) stmtImgUrls.push(resolveImageRef(question.imageUrl));
  if (question.image_url) stmtImgUrls.push(resolveImageRef(question.image_url));
  if (Array.isArray(question.images)) {
    for (const img of question.images) if (typeof img === 'string' && img.trim()) stmtImgUrls.push(resolveImageRef(img.trim()));
  }
  const statementRaw = String(question.statement || '');
  const imgRegex = /!\[.*?\]\((https?:\/\/[^\s)]+|\/images\/[^\s)]+|[^\s)]+\.(?:png|jpe?g|webp|gif))\)/gi;
  let mImg;
  while ((mImg = imgRegex.exec(statementRaw)) !== null) stmtImgUrls.push(resolveImageRef(mImg[1]));

  const uniqueStmtImgs = Array.from(new Set(stmtImgUrls.filter(Boolean)));
  let loadedImgCount = 0;
  for (let i = 0; i < uniqueStmtImgs.length; i++) {
    const part = await fetchImagePart(uniqueStmtImgs[i]);
    if (part) {
      labeledParts.push({ text: `[Imagem ${i + 1} do Enunciado]:` }, part);
      loadedImgCount++;
    }
  }

  for (const opt of Array.isArray(question.options) ? question.options : []) {
    const optRef = opt?.imageUrl || opt?.image_url || (isImagePathText(opt?.text) ? opt.text : '');
    if (!optRef) continue;
    const part = await fetchImagePart(resolveImageRef(optRef));
    if (part) {
      labeledParts.push({ text: `[Imagem da Alternativa ${String(opt.letter || '').toUpperCase()}]:` }, part);
      loadedImgCount++;
    }
  }

  if (loadedImgCount === 0) {
    throw new Error(`Falha ao baixar/carregar imagem(ns) da questão ${question.id} (abortado para não comentar às cegas).`);
  }

  const statement = String(question.statement || '');
  const options = Array.isArray(question.options) ? question.options : [];
  const isDiscursiva = options.length === 0 || /(discurs|dissert|aberta)/i.test(String(question.type || ''));
  const formattedOptions = options.map(opt => `${opt.letter}) ${opt.text}`).join('\n');
  const optLetters = isDiscursiva ? 'Questão discursiva (sem alternativas)' : options.map(o => o.letter).join(', ');
  const optionsSchemaExample = isDiscursiva
    ? '    "_discursiva": "Critério de pontuação e resposta esperada com achado visual e termo central em **negrito**"'
    : options
      .map(o => o.letter === goldAnswer
        ? `    "${o.letter}": "Justificativa direta integrando o achado visual da imagem e a conduta padrão-ouro em **negrito**"`
        : `    "${o.letter}": "Justificativa direta destacando apenas o conceito incorreto em **negrito** seguido da correção objetiva (100-140 carac)"`)
      .join(',\n');

  const hasRoman = /\b(I|II|III|IV)\b/.test(statement) &&
    (statement.includes('I.') || statement.includes('I -') || statement.includes('I –') || statement.includes('I)') || statement.includes('I :') || statement.includes('I, ') || statement.includes('I e '));

  const roleInstruction = getSpecialtyGuideline(question.especialidade || question.specialty, question.tema);

  const finalCommentaryInstruction = hasRoman
    ? `No campo "finalCommentary", estruture o texto EXCLUSIVAMENTE em tópicos correspondentes a cada item do enunciado (• Item I:, • Item II:, • Item III:), integrando os achados objetivos observados na imagem. NÃO adicione períodos finais discutindo nomes de diretrizes ou sociedades médicas. Destaque em **negrito** os achados visuais e condutas essenciais. EXTENSÃO: ~100 a 140 palavras (~600 a 650 caracteres).`
    : `No campo "finalCommentary", apresente o comentário em TEXTO CORRIDO ÚNICO, coeso, direto e bem explicativo. NÃO separe por subtópicos. Descreva de forma integrada os achados visuais concretos observados na imagem conectando-os diretamente ao diagnóstico e à conduta padrão-ouro. NÃO adicione períodos finais discutindo nomes de diretrizes ou sociedades médicas. Destaque em **negrito** os achados visuais, diagnósticos e condutas essenciais (~100 a 140 palavras / ~600 a 650 caracteres).`;

  const prompt = `${roleInstruction}
Fundamente com rigor acadêmico, concisão e exatidão clínica o gabarito oficial da banca examinadora a partir da ANÁLISE REAL DA(S) IMAGEM(NS) ANEXA(S).

Dados da Questão:
- Instituição/Banca: ${question.institution || question.banca || 'Oficial'} (${question.year || 2024})
- Referência de Catalogação: ${question.especialidade || 'Clínica'} - ${question.tema || 'Geral'}

Enunciado:
${statement}

Alternativas:
${formattedOptions}

🔒 GABARITO OFICIAL IMUTÁVEL (ÂNCORA DE OURO): ALTERNATIVA ${goldAnswer}.
Fundamente tecnicamente por que a alternativa ${goldAnswer} é a correta e aponte o erro dos demais distratores. Proibido divergir do gabarito oficial.

🖼️ PROTOCOLO OBRIGATÓRIO DE VISÃO MÉDICA (${loadedImgCount} imagem(ns) anexa(s)):
1. Inspecione minuciosamente a(s) imagem(ns) ANTES de redigir o comentário: identifique modalidade do exame/imagem, localização anatômica, sinais morfológicos/eletrocardiográficos/laboratoriais/gráficos precisos e achados-chave.
2. Preencha o campo "imageAnalysis" com essa leitura visual objetiva (1 a 2 frases técnicas).
3. Integre os achados visuais reais no "finalCommentary" e na justificativa da alternativa correta (${goldAnswer}), demonstrando exatamente o que na imagem confirma o gabarito.
4. ⚠️ ORDEM CANÔNICA DAS ALTERNATIVAS: Se a imagem contiver uma tabela ou lista com letras (A, B, C, D, E), IGNORE a numeração/letras impressas dentro da imagem e siga EXCLUSIVAMENTE as letras e os textos fornecidos no bloco "Alternativas:" deste prompt. Cada justificativa em "optionExplanations[letra]" DEVE comentar exatamente o texto daquela letra no bloco "Alternativas:".
5. Defina "visualGabaritoDivergence": true SOMENTE se o conteúdo da letra ${goldAnswer} no bloco "Alternativas:" contradizer claramente o quadro clínico/imagem (nunca por letras reordenadas dentro de uma tabela na imagem). Caso contrário, mantenha "visualGabaritoDivergence": false.

REGRAS OBRIGATÓRIAS:
1. Justificativas das Opções (${optLetters}):
   - Letra correta (${goldAnswer}): destaque o conceito padrão-ouro ou achado visual confirmatório em **negrito** (nunca negrite a frase inteira).
   - Distratores incorretos: 1 a 2 frases curtas (100-140 caracteres), destacando o conceito incorreto em **negrito** seguido da correção objetiva. Não comece com "Erro em".
   - Sem metarretórica ("A alternativa está correta/incorreta").
2. Comentário Final:
   ${finalCommentaryInstruction}
3. Principal Motivo do Erro: identifique a pegadinha visual ou clínica dos distratores com o ponto de confusão em **negrito**.
4. Take-Home Message: 1 a 2 frases densas com a pérola prática central em **negrito**.
5. Negrito obrigatório em TODOS os blocos. Períodos diretos com ponto final (PROIBIDO ponto e vírgula ';', tags HTML ou nomes de cursinhos).
6. Evolução de Diretrizes: preencha APENAS se houve mudança real desde o ano da prova até hoje; caso contrário retorne "".

Responda ESTRITAMENTE em JSON válido:
{
  "imageAnalysis": "Descrição técnica concisa dos achados reais vistos na imagem",
  "optionExplanations": {
${optionsSchemaExample}
  },
  "finalCommentary": "Texto corrido direto integrando achados visuais + diagnóstico + conduta (~600 a 650 carac)",
  "mainErrorReason": "Análise da pegadinha dos distratores com termo em **negrito**",
  "takeHomeMessage": "Pérola prática central com termo em **negrito**",
  "guidelineEvolution": "",
  "visualGabaritoDivergence": false,
  "suggestedVisualLetter": "${goldAnswer}"
}`;

  const contents = [{ parts: [{ text: prompt }, ...labeledParts] }];
  const shouldUsePaid = Boolean(PAID_KEY) && (forcePaid || process.argv.includes('--paid'));

  for (let attempt = 1; attempt <= 20; attempt++) {
    let activeKey, activeModel, pk;
    if (shouldUsePaid) {
      activeKey = PAID_KEY;
      activeModel = models[0];
      pk = `paid_${activeModel}`;
    } else {
      const pair = nextFreeVisionPair(models);
      if (!pair) {
        await new Promise(r => setTimeout(r, 8000));
        continue;
      }
      activeKey = pair.key;
      activeModel = pair.model;
      pk = pair.pk;
    }

    const generationConfig = {
      responseMimeType: 'application/json',
      temperature: 0.1,
      maxOutputTokens: 1800
    };
    if (thinkingLevel && /gemini-3|gemini-2\.5/i.test(activeModel)) {
      generationConfig.thinkingConfig = { thinkingLevel };
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${activeModel}:generateContent?key=${activeKey}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents, generationConfig }),
        signal: AbortSignal.timeout(35000)
      });

      if (res.status === 429 || res.status === 403 || res.status === 404 || res.status >= 500) {
        const waitMs = res.status === 429 ? 65000 : res.status >= 500 ? 30000 : 3600000;
        if (!shouldUsePaid) cooldownUntil.set(pk, Date.now() + waitMs);
        continue;
      }
      if (!res.ok) continue;

      const json = await res.json();
      const rawText = json.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
      if (!rawText) continue;

      let clean = rawText.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
      const fb = clean.indexOf('{');
      const lb = clean.lastIndexOf('}');
      if (fb !== -1 && lb > fb) clean = clean.slice(fb, lb + 1);

      let parsed;
      try {
        parsed = JSON.parse(clean);
      } catch {
        continue;
      }

      const imageAnalysis = sanitizePg(normalizeSemicolons(sanitizeText(parsed.imageAnalysis || ''))).trim();
      const finalCommentary = sanitizePg(normalizeSemicolons(sanitizeText(parsed.finalCommentary || ''))).trim();
      const mainErrorReason = sanitizePg(normalizeSemicolons(sanitizeText(parsed.mainErrorReason || ''))).trim();
      const takeHomeMessage = sanitizePg(normalizeSemicolons(sanitizeText(parsed.takeHomeMessage || ''))).trim();
      const guidelineEvolution = sanitizePg(normalizeSemicolons(sanitizeText(parsed.guidelineEvolution || ''))).trim();

      if (imageAnalysis.length < 30 || BLIND_REFUSAL_RX.test(imageAnalysis) || BLIND_REFUSAL_RX.test(finalCommentary)) {
        continue;
      }
      if (
        finalCommentary.length < 150 ||
        !mainErrorReason || !takeHomeMessage ||
        !hasMarkdownBold(finalCommentary) || !hasMarkdownBold(mainErrorReason) || !hasMarkdownBold(takeHomeMessage)
      ) {
        continue;
      }

      const optMap = {};
      if (parsed.optionExplanations && typeof parsed.optionExplanations === 'object') {
        for (const [k, v] of Object.entries(parsed.optionExplanations)) {
          optMap[k.toUpperCase()] = sanitizePg(normalizeSemicolons(sanitizeText(v || ''))).trim();
        }
      }

      const updatedOptions = options.map(opt => {
        const letter = String(opt.letter || '').toUpperCase();
        return {
          ...opt,
          text: sanitizePg(opt.text || ''),
          explanation: optMap[letter] || ''
        };
      });

      const allOptsOk = isDiscursiva || updatedOptions.every(o => o.explanation.length >= 20 && hasMarkdownBold(o.explanation));
      if (!allOptsOk) continue;

      const formattedCommentary = [
        `${finalCommentary}\n`,
        `Principal Motivo de Erro:\n${mainErrorReason}\n`,
        `Take-Home Message:\n${takeHomeMessage}\n`,
        guidelineEvolution ? `Evolução de Diretrizes:\n${guidelineEvolution}\n` : '',
        `Referências:\n• Em atualização`
      ].filter(Boolean).join('\n').trim();

      const suggested = String(parsed.suggestedVisualLetter || goldAnswer).toUpperCase().trim();
      const isTrueDivergence = Boolean(parsed.visualGabaritoDivergence) && suggested !== goldAnswer;
      return {
        commentary: sanitizePg(formattedCommentary),
        options: updatedOptions,
        imageAnalysis,
        imageCount: loadedImgCount,
        visualGabaritoDivergence: isTrueDivergence,
        suggestedVisualLetter: suggested,
        model: activeModel,
        usageMetadata: json.usageMetadata || null
      };
    } catch {
      await new Promise(r => setTimeout(r, 1000));
    }
  }

  throw new Error(`Falha ao gerar comentário visual após 20 tentativas para ${question.id}`);
}
