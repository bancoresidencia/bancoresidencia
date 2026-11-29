/**
 * Utilitários de validação antifraude e integridade de documentos no Checkout.
 * Compartilhados entre frontend (feedback imediato), API de pagamento e testes de segurança.
 */

export const CHECKOUT_RATE_LIMIT_USER_MAX = 6;
export const CHECKOUT_RATE_LIMIT_IP_MAX = 12;
export const CHECKOUT_RATE_LIMIT_WINDOW_S = 600; // 10 minutos
export const COUPON_RATE_LIMIT_USER_MAX = 15;
export const COUPON_RATE_LIMIT_WINDOW_S = 60; // 1 minuto

/**
 * Valida CPF brasileiro conforme algoritmo oficial dos dígitos verificadores (Receita Federal),
 * bloqueando sequências repetidas (000.000.000-00, 111.111.111-11, etc.).
 */
export function isValidBrazilianCpf(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(digits[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(digits[10]);
}

/**
 * Valida CNPJ brasileiro conforme algoritmo oficial dos dígitos verificadores.
 */
export function isValidBrazilianCnpj(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 14) return false;
  if (/^(\d)\1{13}$/.test(digits)) return false;

  const calcDigit = (slice: string, weights: readonly number[]): number => {
    let sum = 0;
    for (let i = 0; i < weights.length; i++) {
      sum += Number(slice[i]) * weights[i];
    }
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const;

  const d1 = calcDigit(digits.slice(0, 12), w1);
  if (d1 !== Number(digits[12])) return false;
  const d2 = calcDigit(digits.slice(0, 13), w2);
  return d2 === Number(digits[13]);
}

export interface IdentificationValidationResult {
  valid: boolean;
  type?: 'CPF' | 'CNPJ';
  number?: string;
  error?: string;
}

/**
 * Valida o documento de identificação do pagador (CPF obrigatório no PIX; CPF ou CNPJ válido no Cartão).
 */
export function validateCheckoutIdentification(
  identification: { type?: unknown; number?: unknown } | null | undefined,
  options: { isPix: boolean }
): IdentificationValidationResult {
  const rawType = typeof identification?.type === 'string'
    ? identification.type.trim().toUpperCase()
    : 'CPF';
  const rawNumber = typeof identification?.number === 'string'
    ? identification.number.replace(/\D/g, '')
    : '';

  if (options.isPix) {
    if (!isValidBrazilianCpf(rawNumber)) {
      return {
        valid: false,
        error: 'Informe um CPF válido (com dígitos verificadores reais) para gerar o PIX.'
      };
    }
    return { valid: true, type: 'CPF', number: rawNumber };
  }

  if (rawType === 'CNPJ') {
    if (!isValidBrazilianCnpj(rawNumber)) {
      return {
        valid: false,
        error: 'Informe um CNPJ válido do titular para autorizar o pagamento.'
      };
    }
    return { valid: true, type: 'CNPJ', number: rawNumber };
  }

  if (rawType !== 'CPF') {
    return {
      valid: false,
      error: 'Tipo de documento inválido. Utilize CPF ou CNPJ.'
    };
  }

  if (!isValidBrazilianCpf(rawNumber)) {
    return {
      valid: false,
      error: 'Informe um CPF válido do titular do cartão.'
    };
  }

  return { valid: true, type: 'CPF', number: rawNumber };
}

/**
 * Sanitiza o identificador de dispositivo antifraude do Mercado Pago (X-Meli-Session-Id).
 */
export function sanitizeMeliSessionId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (trimmed.length < 8 || trimmed.length > 256) return undefined;
  if (!/^[a-zA-Z0-9._:=+/-]+$/.test(trimmed)) return undefined;
  return trimmed;
}
