import { NextRequest } from 'next/server';
import { User } from '@supabase/supabase-js';
import { verifyStudentSession } from '@/lib/supabase/studentAuth';
import { createClient } from '@/lib/supabase/server';

import { isPrivilegedRole, isStrictAdminRole } from '@/utils/security';
import { timingSafeEqualStrings } from '@/utils/serverCrypto';
import { getSupabaseAdmin } from '@/lib/supabase/adminClient';
import {
  canAuthorizeAdminM2m,
  extractJwtAssuranceLevel,
  isAdminMfaSatisfied,
} from '@/utils/adminSecurityPolicy';

export interface AdminAuthResult {
  authorized: boolean;
  user?: User;
  role?: string;
  error?: string;
  code?: 'MFA_REQUIRED' | 'FORBIDDEN' | 'UNAUTHORIZED';
  status: number;
  isM2M?: boolean;
}

export interface VerifyAdminOptions {
  requireStrictAdmin?: boolean;
  allowM2M?: boolean;
}

/**
 * Validador rigoroso de autenticação, RBAC e 2FA/MFA (AAL2) para rotas administrativas.
 *
 * Regras:
 * 1. M2M via Authorization: Bearer <ADMIN_M2M_TOKEN> é permitido APENAS quando
 *    options.allowM2M === true e options.requireStrictAdmin !== true.
 * 2. Nunca permite impersonação arbitrária via x-test-user-id em produção.
 * 3. Fonte única da verdade para role: tabela public.profiles (revogação imediata;
 *    nunca confia isoladamente em app_metadata cacheado no JWT nem em user_metadata).
 * 4. Sessões humanas exigem verificação em duas etapas (AAL2 / TOTP) via Supabase Auth MFA.
 */
export async function verifyAdminSession(
  req?: NextRequest,
  options?: VerifyAdminOptions
): Promise<AdminAuthResult> {
  try {
    const checkRole = options?.requireStrictAdmin ? isStrictAdminRole : isPrivilegedRole;
    const m2mPermitted = canAuthorizeAdminM2m(options);
    const forbiddenMessage = options?.requireStrictAdmin
      ? 'Acesso negado: esta operação é restrita exclusivamente a superadministradores.'
      : 'Acesso negado: sua conta não possui privilégios de administrador ou curador.';
    const mfaRequiredMessage =
      'Verificação em duas etapas (2FA) obrigatória para executar operações administrativas.';

    // 1. Verificação via Cabeçalho Authorization
    if (req) {
      const authHeader = req.headers.get('authorization');
      if (authHeader) {
        const token = authHeader.replace(/^Bearer\s+/i, '').trim();
        const adminToken = process.env.ADMIN_M2M_TOKEN;

        // 1.1 Machine-to-Machine restrito a rotas explicitamente opt-in (allowM2M: true e !requireStrictAdmin)
        if (adminToken && timingSafeEqualStrings(token, adminToken)) {
          if (!m2mPermitted) {
            return {
              authorized: false,
              code: 'FORBIDDEN',
              error: 'Acesso negado: esta rota administrativa não aceita autenticação M2M.',
              status: 403
            };
          }

          const actorId =
            process.env.NODE_ENV !== 'production'
              ? req.headers.get('x-test-user-id') || 'admin_m2m_service'
              : 'admin_m2m_service';

          return {
            authorized: true,
            user: {
              id: actorId,
              email: 'admin@bancoresidencia.com.br',
              app_metadata: { role: 'curator' },
              user_metadata: { name: 'Admin M2M' },
              aud: 'authenticated',
              created_at: new Date().toISOString()
            } as User,
            role: 'm2m_curator',
            status: 200,
            isM2M: true
          };
        }

        // 1.2 Usuário autenticado enviando token JWT Bearer (valida assinatura, profiles.role e AAL2)
        if (token && token.length > 20 && token.split('.').length === 3) {
          try {
            const supabaseAdmin = getSupabaseAdmin();
            const { data: { user: tokenUser }, error: tokenErr } = await supabaseAdmin.auth.getUser(token);
            if (!tokenErr && tokenUser) {
              const { data: profile, error: profileErr } = await supabaseAdmin
                .from('profiles')
                .select('role, deleted_at')
                .eq('id', tokenUser.id)
                .maybeSingle();

              if (profileErr) throw profileErr;

              if (profile?.deleted_at) {
                return {
                  authorized: false,
                  code: 'FORBIDDEN',
                  error: 'Conta administrativa pendente de exclusão LGPD.',
                  status: 403
                };
              }

              if (!profile || !checkRole(profile.role)) {
                return {
                  authorized: false,
                  code: 'FORBIDDEN',
                  error: forbiddenMessage,
                  status: 403
                };
              }

              const tokenAal = extractJwtAssuranceLevel(token);
              if (!isAdminMfaSatisfied(tokenAal)) {
                return {
                  authorized: false,
                  code: 'MFA_REQUIRED',
                  error: mfaRequiredMessage,
                  status: 403
                };
              }

              return {
                authorized: true,
                user: tokenUser,
                role: profile.role,
                status: 200
              };
            }
          } catch {
            // Continua para validação por cookies
          }
        }
      }
    }

    const session = await verifyStudentSession(req);
    if (!session.authorized || !session.user) {
      return {
        authorized: false,
        code: 'UNAUTHORIZED',
        status: session.status,
        error: session.error
      };
    }

    const { user } = session;
    const { data: profile, error } = await getSupabaseAdmin()
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();
    if (error) throw error;

    if (!profile || !checkRole(profile.role)) {
      return {
        authorized: false,
        code: 'FORBIDDEN',
        status: 403,
        error: forbiddenMessage
      };
    }

    // 2. Exigência obrigatória de 2FA/MFA (AAL2) para sessões humanas por cookie SSR
    const supabaseServer = await createClient();
    const { data: aalData } = await supabaseServer.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!isAdminMfaSatisfied(aalData?.currentLevel)) {
      return {
        authorized: false,
        code: 'MFA_REQUIRED',
        status: 403,
        error: mfaRequiredMessage
      };
    }

    return { authorized: true, user, role: profile.role, status: 200 };
  } catch {
    return {
      authorized: false,
      error: 'Erro interno ao validar autorização de acesso.',
      status: 500
    };
  }
}
