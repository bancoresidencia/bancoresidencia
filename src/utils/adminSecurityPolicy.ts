/**
 * Políticas puras de autorização administrativa, escopo M2M e exigência de MFA (AAL2).
 * Compartilhadas entre proxy.ts (Edge), adminAuth.ts, studentAuth.ts e testes de segurança.
 */

export const M2M_ALLOWED_ADMIN_API_ROUTES: ReadonlySet<string> = new Set([
  '/api/admin/curadoria/generate-commentary',
]);

export function normalizeRoutePathname(pathname: string): string {
  if (!pathname) return '/';
  return pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
}

/**
 * Apenas rotas explicitamente autorizadas na allowlist aceitam token M2M na borda.
 */
export function isM2mAllowedForAdminRoute(pathname: string): boolean {
  return M2M_ALLOWED_ADMIN_API_ROUTES.has(normalizeRoutePathname(pathname));
}

/**
 * M2M só pode ser usado quando a rota declara explicitamente allowM2M: true
 * e NUNCA em operações restritas a superadministradores (requireStrictAdmin: true).
 */
export function canAuthorizeAdminM2m(options?: {
  allowM2M?: boolean;
  requireStrictAdmin?: boolean;
}): boolean {
  return Boolean(options?.allowM2M === true && !options?.requireStrictAdmin);
}

/**
 * Em produção, ADMIN_M2M_TOKEN nunca pode ser usado para impersonar estudantes em studentAuth.
 */
export function canUseStudentM2mToken(nodeEnv: string | undefined = process.env.NODE_ENV): boolean {
  return nodeEnv !== 'production';
}

/**
 * Extrai o claim `aal` de um JWT JÁ verificado criptograficamente pelo Supabase Auth.
 */
export function extractJwtAssuranceLevel(jwt: string | null | undefined): 'aal1' | 'aal2' | null {
  if (!jwt || typeof jwt !== 'string') return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const parsed = JSON.parse(payloadJson) as { aal?: unknown };
    if (parsed.aal === 'aal2') return 'aal2';
    if (parsed.aal === 'aal1') return 'aal1';
    return null;
  } catch {
    return null;
  }
}

/**
 * Verifica se a exigência de 2FA/MFA (AAL2) para acesso administrativo foi atendida.
 * Em produção, AAL2 é estritamente obrigatório para todas as sessões humanas (sem bypass por env).
 */
export function isAdminMfaSatisfied(
  currentLevel: string | null | undefined,
  options?: {
    isM2M?: boolean;
    envOverride?: string;
    nodeEnv?: string;
  }
): boolean {
  if (options?.isM2M === true) return true;
  if (currentLevel === 'aal2') return true;
  const env = options?.nodeEnv ?? process.env.NODE_ENV;
  const override = options?.envOverride ?? process.env.ADMIN_MFA_REQUIRED;
  if (env !== 'production' && override === 'false') {
    return true;
  }
  return false;
}
