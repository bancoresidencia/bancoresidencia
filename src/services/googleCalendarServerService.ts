import crypto from 'crypto';
import { DEFAULT_GOOGLE_CALENDAR_CLIENT_ID, PUBLIC_GOOGLE_CALENDAR_CLIENT_ID } from '@/config/googleCalendar';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import { deriveDomainSecret } from '@/utils/serverCrypto';
import { DailyScheduleSlot } from '@/components/dashboard/scheduleTypes';

// ── 1. Criptografia AES-256-GCM para Tokens em Repouso (HKDF-SHA256 com fallback legado) ──
function getRawCalendarMasterSecret(): string {
  const configuredSecret = process.env.CALENDAR_ENCRYPTION_KEY || process.env.GOOGLE_CLIENT_SECRET;
  if (!configuredSecret && process.env.NODE_ENV === 'production') {
    throw new Error('CALENDAR_ENCRYPTION_KEY ou GOOGLE_CLIENT_SECRET obrigatório em produção.');
  }
  return configuredSecret || 'bancoresidencia_secure_calendar_token_vault_2026';
}

function getEncryptionKey(): Buffer {
  return deriveDomainSecret(getRawCalendarMasterSecret(), 'google-calendar-aes256gcm-v1');
}

function getLegacyEncryptionKey(): Buffer {
  return crypto.createHash('sha256').update(getRawCalendarMasterSecret()).digest();
}

function getOAuthStateSecret(): Buffer {
  return deriveDomainSecret(getRawCalendarMasterSecret(), 'google-calendar-oauth-state-v1');
}

export function signCalendarOAuthState(userId: string, stateNonce: string): string {
  const mac = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(`${userId}:${stateNonce}`)
    .digest('base64url');
  return `${stateNonce}.${mac}`;
}

export function verifyCalendarOAuthStateCookie(
  userId: string,
  cookieValue: string | undefined,
  submittedState: string
): boolean {
  if (!cookieValue || !submittedState) return false;
  const dotIdx = cookieValue.lastIndexOf('.');
  if (dotIdx <= 0) return false;

  const cookieState = cookieValue.slice(0, dotIdx);
  const cookieMac = cookieValue.slice(dotIdx + 1);
  if (cookieState !== submittedState) return false;

  const expectedMac = crypto
    .createHmac('sha256', getOAuthStateSecret())
    .update(`${userId}:${cookieState}`)
    .digest('base64url');

  const bufA = Buffer.from(cookieMac, 'utf8');
  const bufB = Buffer.from(expectedMac, 'utf8');
  if (bufA.byteLength !== bufB.byteLength) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function encryptSecret(plainText: string): string {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptSecret(cipherText: string): string {
  if (!cipherText) return '';
  const parts = cipherText.split(':');
  if (parts.length !== 3) return ''; // Rejeita formatos não autenticados
  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  for (const key of [getEncryptionKey(), getLegacyEncryptionKey()]) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(authTag);
      let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch {
      // Tenta chave legada caso o token tenha sido gravado antes da rotação HKDF
    }
  }
  console.error('[GoogleCalendarServer] Falha de integridade AES-GCM ao descriptografar token.');
  return '';
}

// ── 2. Troca de Authorization Code por Tokens (OAuth 2.0 Backend Flow) ──
export async function exchangeGoogleCode(code: string, redirectUri: string) {
  const clientId =
    PUBLIC_GOOGLE_CALENDAR_CLIENT_ID ||
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    DEFAULT_GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    const missingKeys: string[] = [];
    if (!clientId) missingKeys.push('GOOGLE_CLIENT_ID');
    if (!clientSecret) missingKeys.push('GOOGLE_CLIENT_SECRET');
    throw new Error(`Credenciais ${missingKeys.join(' e ')} ausentes no servidor.`);
  }

  const tokenUrl = 'https://oauth2.googleapis.com/token';
  const bodyParams = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code'
  });

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: bodyParams.toString()
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(
      errorJson.error_description || errorJson.error || `Falha na troca de código Google: HTTP ${response.status}`
    );
  }

  const tokenData = await response.json();
  return {
    accessToken: tokenData.access_token as string,
    refreshToken: (tokenData.refresh_token as string) || null,
    expiresIn: (tokenData.expires_in as number) || 3600,
    scope: (tokenData.scope as string) || ''
  };
}

// ── 3. Renovação Silenciosa Server-Side (Garante token sempre válido — via service_role pois colunas de token foram revogadas de authenticated) ──
export async function getValidGoogleAccessToken(userId: string): Promise<string> {
  const supabase = getSupabaseAdmin();

  const { data: integration, error: fetchErr } = await supabase
    .from('user_calendar_integrations')
    .select('*')
    .eq('user_id', userId)
    .eq('provider', 'google')
    .maybeSingle();

  if (fetchErr || !integration) {
    throw new Error('Integração com Google Agenda não encontrada para este usuário.');
  }

  const now = new Date();
  const expiresAt = integration.token_expires_at ? new Date(integration.token_expires_at) : new Date(0);

  // Se o token ainda tem mais de 5 minutos de validade e íntegro, reutiliza
  if (expiresAt.getTime() - now.getTime() > 5 * 60 * 1000 && integration.access_token) {
    const decryptedAccess = decryptSecret(integration.access_token);
    if (decryptedAccess) return decryptedAccess;
  }

  // Se expirou ou está perto de expirar, usa o refresh_token para renovar nos bastidores
  const rawRefreshToken = integration.refresh_token ? decryptSecret(integration.refresh_token) : null;
  if (!rawRefreshToken) {
    throw new Error('Sessão expirada e nenhum Refresh Token disponível. Por favor, reconecte o Google Agenda.');
  }

  const clientId =
    PUBLIC_GOOGLE_CALENDAR_CLIENT_ID ||
    process.env.GOOGLE_CLIENT_ID?.trim() ||
    DEFAULT_GOOGLE_CALENDAR_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    const missingKeys: string[] = [];
    if (!clientId) missingKeys.push('GOOGLE_CLIENT_ID');
    if (!clientSecret) missingKeys.push('GOOGLE_CLIENT_SECRET');
    throw new Error(`Credenciais ${missingKeys.join(' e ')} ausentes no servidor.`);
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: rawRefreshToken,
      grant_type: 'refresh_token'
    }).toString()
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    if (errorJson.error === 'invalid_grant') {
      // O usuário revogou o acesso no Google; limpa a integração no banco
      await supabase.from('user_calendar_integrations').delete().eq('user_id', userId);
      throw new Error('Acesso revogado na Conta Google. Por favor, conecte novamente.');
    }
    throw new Error(errorJson.error_description || 'Falha ao renovar credenciais do Google.');
  }

  const newTokens = await response.json();
  const newAccessToken = newTokens.access_token as string;
  const newExpiresIn = (newTokens.expires_in as number) || 3600;
  const newExpiresAt = new Date(Date.now() + newExpiresIn * 1000).toISOString();

  // Atualiza banco com novo access_token criptografado
  await supabase
    .from('user_calendar_integrations')
    .update({
      access_token: encryptSecret(newAccessToken),
      token_expires_at: newExpiresAt,
      updated_at: new Date().toISOString()
    })
    .eq('user_id', userId);

  return newAccessToken;
}

// ── 4. Busca o Email da Conta Principal do Google Agenda ──
export async function fetchGoogleAccountEmail(accessToken: string): Promise<string | null> {
  try {
    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json'
      },
      signal: AbortSignal.timeout(6000)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.id && typeof data.id === 'string' && data.id.includes('@')) return data.id;
      if (data.summary && typeof data.summary === 'string' && data.summary.includes('@')) return data.summary;
    }
  } catch (err) {
    console.warn('[GoogleCalendarServer] Falha ao obter email primário:', err);
  }
  return null;
}

// ── 5. Busca Eventos de Hoje no Google Calendar ──
// ── 5. Busca Eventos do Google Calendar (Abrangência Completa de Calendário) ──
export async function fetchGoogleCalendarEvents(
  accessToken: string,
  timeMinParam?: string,
  timeMaxParam?: string
): Promise<DailyScheduleSlot[]> {
  const now = new Date();
  // Janela padrão ampla: 30 dias atrás até 120 dias à frente (cobre múltiplos meses e visão anual/semanal)
  const defaultMin = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const defaultMax = new Date(now.getTime() + 120 * 24 * 60 * 60 * 1000).toISOString();

  const timeMin = timeMinParam || defaultMin;
  const timeMax = timeMaxParam || defaultMax;

  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(
    timeMin
  )}&timeMax=${encodeURIComponent(timeMax)}&singleEvents=true&orderBy=startTime&maxResults=2500`;

  const response = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json'
    },
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `Erro ${response.status} ao consultar API do Google Calendar.`);
  }

  const data = await response.json();
  interface GoogleCalendarRawEvent {
    id?: string;
    summary?: string;
    description?: string;
    location?: string;
    start?: { dateTime?: string; date?: string };
    end?: { dateTime?: string; date?: string };
  }
  const items: GoogleCalendarRawEvent[] = Array.isArray(data.items) ? data.items : [];

  return items.map((item: GoogleCalendarRawEvent, idx: number): DailyScheduleSlot => {
    const startStr = item.start?.dateTime || item.start?.date || '';
    const endStr = item.end?.dateTime || item.end?.date || '';

    const startDate = startStr ? new Date(startStr) : new Date();
    const endDate = endStr ? new Date(endStr) : new Date(startDate.getTime() + 3600000);

    const year = startDate.getFullYear();
    const month = String(startDate.getMonth() + 1).padStart(2, '0');
    const day = String(startDate.getDate()).padStart(2, '0');
    const date = `${year}-${month}-${day}`;

    const startMinutes = startDate.getHours() * 60 + startDate.getMinutes();
    const endMinutes = endDate.getHours() * 60 + endDate.getMinutes();

    const startTime = `${String(startDate.getHours()).padStart(2, '0')}:${String(startDate.getMinutes()).padStart(2, '0')}`;
    const endTime = `${String(endDate.getHours()).padStart(2, '0')}:${String(endDate.getMinutes()).padStart(2, '0')}`;

    const summary = item.summary || 'Compromisso';
    const lower = `${summary} ${item.description || ''}`.toLowerCase();
    let category: DailyScheduleSlot['category'] = 'hospital';
    if (lower.includes('almoço') || lower.includes('jantar') || lower.includes('descanso') || lower.includes('pausa')) {
      category = 'pausa';
    } else if (lower.includes('estudo') || lower.includes('questõ') || lower.includes('simulado') || lower.includes('revis')) {
      category = 'estudo';
    }

    return {
      id: item.id || `google_api_${idx}`,
      title: summary,
      category,
      date,
      startTime,
      endTime,
      startMinutes,
      endMinutes: Math.max(endMinutes, startMinutes + 15),
      source: 'google',
      description: item.description || '',
      location: item.location || undefined
    };
  });
}

// Alias para compatibilidade
export const fetchTodayGoogleEvents = fetchGoogleCalendarEvents;

// ── 6. Cria um Evento no Google Calendar Server-Side (com suporte à data) ──
export async function createGoogleCalendarEvent(
  accessToken: string,
  event: { title: string; startTime: string; endTime: string; description: string; location?: string; date?: string }
) {
  const [startH, startM] = event.startTime.split(':').map(Number);
  const [endH, endM] = event.endTime.split(':').map(Number);

  let baseYear: number;
  let baseMonth: number;
  let baseDay: number;

  if (event.date && event.date.includes('-')) {
    const [y, m, d] = event.date.split('-').map(Number);
    baseYear = y;
    baseMonth = m - 1;
    baseDay = d;
  } else {
    const now = new Date();
    baseYear = now.getFullYear();
    baseMonth = now.getMonth();
    baseDay = now.getDate();
  }

  const startDateTime = new Date(baseYear, baseMonth, baseDay, startH || 0, startM || 0, 0);
  const endDateTime = new Date(baseYear, baseMonth, baseDay, endH || 0, endM || 0, 0);

  const payload = {
    summary: event.title,
    description: event.description,
    location: event.location || 'Plataforma Banco Residência',
    start: { dateTime: startDateTime.toISOString() },
    end: { dateTime: endDateTime.toISOString() }
  };

  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `Erro ${response.status} ao criar evento no Google Calendar.`);
  }

  return await response.json();
}

// ── 7. Exclui um Evento no Google Calendar Server-Side ──
export async function deleteGoogleCalendarEvent(accessToken: string, eventId: string) {
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`;
  const response = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok && response.status !== 404 && response.status !== 410) {
    const errorJson = await response.json().catch(() => ({}));
    throw new Error(errorJson.error?.message || `Erro ${response.status} ao excluir evento no Google Calendar.`);
  }

  return { success: true };
}
