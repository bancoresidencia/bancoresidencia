/**
 * Utilitário centralizado e resiliente para chamadas à Google Gemini API
 * Suporta pool completo de chaves (incluindo as 8 chaves configuradas),
 * rotação inteligente, fallback automático entre chaves ao atingir quota (429/403)
 * e priorização de modelos com alta disponibilidade.
 */

export function getAllGeminiKeys(): string[] {
  const keys: string[] = [];

  const addKey = (val?: string) => {
    if (!val) return;
    const trimmed = val.trim().replace(/["']/g, '');
    // Nunca aceita chaves PEM/RSA, valores com quebras de linha ou blobs gigantes como API key Gemini
    if (
      trimmed.length > 10 &&
      trimmed.length <= 200 &&
      !/[\r\n\s]/.test(trimmed) &&
      !trimmed.includes('BEGIN') &&
      !keys.includes(trimmed)
    ) {
      keys.push(trimmed);
    }
  };

  // 1. Chave raiz explícita do Gemini (nunca varre GOOGLE_PRIVATE_KEY ou chaves genéricas do GCP)
  addKey(process.env.GEMINI_API_KEY);
  addKey(process.env.GOOGLE_GEMINI_API_KEY);

  // 2. Chave composta por delimitador (vírgula, ponto-e-vírgula ou quebra de linha)
  if (process.env.GEMINI_API_KEYS) {
    process.env.GEMINI_API_KEYS.split(/[,;\n\r]+/).forEach((k) => addKey(k));
  }

  // 3. Chaves numeradas de 1 a 20 (cobrindo as 8 chaves do pool e expansões)
  for (let i = 1; i <= 20; i++) {
    addKey(process.env[`GEMINI_API_KEY_${i}`]);
    addKey(process.env[`GEMINI_KEY_${i}`]);
    addKey(process.env[`GEMINI_API_KEY_${String(i).padStart(2, '0')}`]);
  }

  // 4. Varredura estrita apenas para variáveis nomeadas GEMINI*_KEY* (nunca GOOGLE.*KEY)
  if (typeof process !== 'undefined' && process.env) {
    Object.keys(process.env).forEach((keyName) => {
      if (/^GEMINI(?:_API)?_KEY(?:_\d+|S)?$/i.test(keyName)) {
        const val = process.env[keyName];
        if (val && val.includes(',')) {
          val.split(',').forEach((k) => addKey(k));
        } else {
          addKey(val);
        }
      }
    });
  }

  return Array.from(new Set(keys));
}

export function getAvailableGeminiKey(): string | null {
  const keys = getAllGeminiKeys();
  if (keys.length > 0) {
    const randomIdx = Math.floor(Math.random() * keys.length);
    return keys[randomIdx];
  }
  return null;
}

// Ordem estrita de modelos testados e com alta disponibilidade na API Google
export const CANDIDATE_GEMINI_MODELS = [
  'gemini-3.5-flash',        // Padrão ouro flash (alta qualidade e estabilidade)
  'gemini-3.5-flash-lite',   // Ultra-rápido, menor latência e alta tolerância a RPM
  'gemini-3.1-flash-lite',   // Fallback resiliente com excelente disponibilidade (HTTP 200)
  'gemini-3-flash-preview'   // Fallback secundário
];

interface CallGeminiOptions {
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  maxAttempts?: number;
  responseMimeType?: 'application/json' | 'text/plain';
  systemInstruction?: string;
  inlineImages?: Array<{ mimeType: string; dataBase64: string }>;
}

/**
 * Parser resiliente para extração de JSON gerado por IA,
 * removendo cercas markdown (```json ... ```) e caracteres excedentes.
 */
export function parseCleanJson<T = Record<string, unknown>>(raw: string): T {
  let cleaned = (raw || '').trim();

  // Remove blocos de código markdown
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/\s*```$/i, '').trim();
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/i, '').replace(/\s*```$/i, '').trim();
  }

  // 1. Tentativa direta de parse
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // 2. Extração isolada do primeiro objeto JSON válido { ... }
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      const candidate = cleaned.slice(firstBrace, lastBrace + 1);
      try {
        return JSON.parse(candidate) as T;
      } catch {
        // 3. Sanitização de quebras de linha em strings ou escapes
        const sanitized = candidate
          .replace(/[\u0000-\u001F]+/g, ' ')
          .replace(/\\'/g, "'");
        return JSON.parse(sanitized) as T;
      }
    }
    throw new Error('Falha ao processar estrutura JSON retornada pela IA.');
  }
}

/**
 * Executa chamada à API Gemini com rotação de chaves e fallback entre modelos.
 * Se uma chave retornar 429 (Quota Exceeded) ou 403 (Proibido/Expirado),
 * alterna imediatamente para a próxima chave válida no pool.
 */
export async function callGeminiAi(prompt: string, options: CallGeminiOptions = {}): Promise<string> {
  const allKeys = getAllGeminiKeys();
  if (allKeys.length === 0) {
    throw new Error('Nenhuma chave de API Gemini (GEMINI_API_KEY) configurada no ambiente.');
  }

  const {
    temperature = 0.2,
    responseMimeType = 'application/json',
    maxOutputTokens = 2048,
    timeoutMs = 20000,
    maxAttempts = 6
  } = options;
  const boundedMaxOutputTokens = Math.min(8192, Math.max(64, Math.floor(maxOutputTokens)));
  const boundedTimeoutMs = Math.min(45000, Math.max(3000, Math.floor(timeoutMs)));
  const boundedMaxAttempts = Math.min(12, Math.max(1, Math.floor(maxAttempts)));

  let lastError: Error | null = null;
  let attempts = 0;

  // Embaralha levemente o pool para distribuir requisições, preservando fallback limitado (anti-amplificação)
  const keysToTry = [...allKeys].sort(() => Math.random() - 0.5);

  for (let keyIdx = 0; keyIdx < keysToTry.length && attempts < boundedMaxAttempts; keyIdx++) {
    const geminiKey = keysToTry[keyIdx];

    for (const model of CANDIDATE_GEMINI_MODELS) {
      if (attempts >= boundedMaxAttempts) break;
      attempts += 1;
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const res = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(boundedTimeoutMs),
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey
          },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  ...(options.inlineImages || []).map((img) => ({
                    inlineData: {
                      mimeType: img.mimeType,
                      data: img.dataBase64
                    }
                  }))
                ]
              }
            ],
            ...(options.systemInstruction
              ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } }
              : {}),
            generationConfig: {
              responseMimeType,
              temperature,
              maxOutputTokens: boundedMaxOutputTokens
            }
          })
        });

        if (res.ok) {
          const json = await res.json();
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text && typeof text === 'string') {
            return text.trim();
          }
          // Se o modelo retornou 200 sem texto (ex.: filtro de segurança), não multiplica em todas as chaves
          lastError = new Error('Resposta vazia ou bloqueada pelo filtro de segurança do modelo.');
          break;
        } else {
          const errText = await res.text();
          console.warn(
            `[Gemini API] Falha no modelo ${model} com chave [${keyIdx + 1}/${keysToTry.length}] (HTTP ${res.status}):`,
            errText.slice(0, 160)
          );

          // Erro de requisição inválida (400) não se resolve trocando de chave
          if (res.status === 400) {
            throw new Error(`Requisição rejeitada pela API Gemini (HTTP 400).`);
          }

          // Se for 429 (quota excedida) ou 403 (não autorizada), pula imediatamente para a PRÓXIMA chave!
          if (res.status === 429 || res.status === 403) {
            lastError = new Error(`Quota ou permissão Gemini excedida na chave ${keyIdx + 1}.`);
            break; // Sai do loop de modelos desta chave e tenta a próxima chave do pool
          }
        }
      } catch (err: unknown) {
        const error = err instanceof Error ? err : new Error(String(err));
        lastError = error;
        console.warn(`[Gemini API] Erro de rede/timeout no modelo ${model}:`, error.message);
      }
    }
  }

  throw lastError || new Error('Não foi possível obter resposta de nenhum dos modelos Gemini disponíveis.');
}

const CANDIDATE_GEMINI_IMAGE_MODELS = [
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image-preview',
  'gemini-3.1-flash-image',
  'gemini-3-pro-image'
];

export async function generateGeminiMedicalImage(
  prompt: string
): Promise<{ mimeType: string; dataBase64: string } | null> {
  const allKeys = getAllGeminiKeys();
  if (allKeys.length === 0) return null;

  const keysToTry = [...allKeys].sort(() => Math.random() - 0.5);
  let attempts = 0;
  const maxAttempts = 4;
  for (const geminiKey of keysToTry) {
    if (attempts >= maxAttempts) break;
    for (const model of CANDIDATE_GEMINI_IMAGE_MODELS) {
      if (attempts >= maxAttempts) break;
      attempts += 1;
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        const res = await fetch(url, {
          method: 'POST',
          signal: AbortSignal.timeout(25000),
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseModalities: ['IMAGE', 'TEXT']
            }
          })
        });

        if (!res.ok) {
          if (res.status === 429 || res.status === 403) break;
          continue;
        }
        const json = await res.json();
        const parts = (json.candidates?.[0]?.content?.parts || []) as Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
        const imgPart = parts.find((p) => p.inlineData?.data);
        if (imgPart?.inlineData?.data) {
          return {
            mimeType: imgPart.inlineData.mimeType || 'image/png',
            dataBase64: imgPart.inlineData.data
          };
        }
      } catch {
        // Continua para o próximo modelo/chave
      }
    }
  }
  return null;
}
