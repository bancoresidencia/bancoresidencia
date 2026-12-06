import type { ErrorEvent } from '@sentry/nextjs';

const SENSITIVE_KEY_PATTERN =
  /(password|senha|token|secret|authorization|cookie|cpf|cnpj|pix[_-]?key|card|cvv|security[_-]?code|email|phone|telefone|x-signature|x-admin-key)/i;

const SENSITIVE_QUERY_PARAM_PATTERN =
  /([?&](?:token|code|access_token|refresh_token|state|password|key|secret|email)=)[^&#\s]*/gi;

const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}/gi;
const CPF_FORMATTED_PATTERN = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g;
const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

function scrubString(input: string): string {
  return input
    .replace(SENSITIVE_QUERY_PARAM_PATTERN, '$1[REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
    .replace(BEARER_PATTERN, 'Bearer [REDACTED]')
    .replace(CPF_FORMATTED_PATTERN, '[REDACTED_CPF]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]');
}

function scrubUnknown(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubString(value);
  if (typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => scrubUnknown(item, depth + 1));
  }

  const record = value as Record<string, unknown>;
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = '[REDACTED]';
    } else {
      cleaned[key] = scrubUnknown(val, depth + 1);
    }
  }
  return cleaned;
}

/**
 * Strips PII and sensitive auth/payment fields before sending events to Sentry.
 */
export function sanitizeSentryEvent(event: ErrorEvent): ErrorEvent {
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  if (typeof event.message === 'string') {
    event.message = scrubString(event.message);
  }

  if (event.request) {
    delete event.request.cookies;
    if (typeof event.request.url === 'string') {
      event.request.url = scrubString(event.request.url);
    }
    if (typeof event.request.query_string === 'string') {
      event.request.query_string = scrubString(event.request.query_string);
    } else if (event.request.query_string && typeof event.request.query_string === 'object') {
      event.request.query_string = scrubUnknown(event.request.query_string) as typeof event.request.query_string;
    }
    if (event.request.data !== undefined) {
      event.request.data = scrubUnknown(event.request.data);
    }
    if (event.request.headers) {
      const headers = { ...event.request.headers };
      for (const headerName of Object.keys(headers)) {
        if (SENSITIVE_KEY_PATTERN.test(headerName)) {
          delete headers[headerName];
        }
      }
      event.request.headers = headers;
    }
  }

  if (event.extra) {
    event.extra = scrubUnknown(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = scrubUnknown(event.contexts) as typeof event.contexts;
  }

  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message: typeof crumb.message === 'string' ? scrubString(crumb.message) : crumb.message,
      data: crumb.data ? (scrubUnknown(crumb.data) as Record<string, unknown>) : crumb.data,
    }));
  }

  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((ex) => ({
      ...ex,
      value: typeof ex.value === 'string' ? scrubString(ex.value) : ex.value,
    }));
  }

  return event;
}
