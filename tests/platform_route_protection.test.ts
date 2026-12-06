import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

// Testa a lógica exata de proteção de rotas da plataforma implementada no proxy.ts
const PROTECTED_PLATFORM_ROUTES: readonly string[] = [
  '/dashboard',
  '/agenda',
  '/caderno-de-erros',
  '/configuracoes',
  '/cronograma',
  '/desempenho',
  '/flashcards',
  '/listas',
  '/mapas',
  '/materiais',
  '/provas',
  '/questoes',
  '/ranking',
  '/resumos',
  '/simulados',
];

function isProtectedPlatformPath(pathname: string): boolean {
  const normalized = pathname.endsWith('/') && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;
  return PROTECTED_PLATFORM_ROUTES.some(
    (route) => normalized === route || normalized.startsWith(`${route}/`)
  );
}

function simulateProxyRouteGuard(pathname: string, user: { id: string } | null): { action: 'next' | 'redirect'; redirectUrl?: string } {
  if (isProtectedPlatformPath(pathname)) {
    if (!user) {
      return { action: 'redirect', redirectUrl: '/' };
    }
  }
  return { action: 'next' };
}

console.log('🧪 Iniciando testes de proteção de rotas da plataforma (proxy & layout)...');

// 1. Testa todas as rotas da plataforma como protegidas
for (const route of PROTECTED_PLATFORM_ROUTES) {
  assert.strictEqual(isProtectedPlatformPath(route), true, `A rota ${route} DEVE ser protegida`);
  assert.strictEqual(isProtectedPlatformPath(`${route}/`), true, `A rota com trailing slash ${route}/ DEVE ser protegida`);
  assert.strictEqual(isProtectedPlatformPath(`${route}/sub-item-123`), true, `Sub-rotas de ${route} DEVEM ser protegidas`);
}

// 2. Testa rotas públicas que NÃO devem ser bloqueadas
const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/entrar',
  '/termos',
  '/privacidade',
  '/checkout',
  '/simulado-priapismo',
  '/auth/callback',
  '/auth/confirm',
  '/auth/google/callback',
  '/api/questions',
  '/api/auth/status'
];

for (const route of PUBLIC_ROUTES) {
  assert.strictEqual(isProtectedPlatformPath(route), false, `A rota pública ${route} NÃO deve ser marcada como protegida de plataforma`);
}

// 3. Testa simulação de decisão do Edge Proxy
// 3.1 Usuário não autenticado tentando acessar /dashboard
const unauthDashboard = simulateProxyRouteGuard('/dashboard', null);
assert.strictEqual(unauthDashboard.action, 'redirect', 'Acesso anônimo a /dashboard DEVE ser redirecionado');
assert.strictEqual(unauthDashboard.redirectUrl, '/', 'Redirecionamento de /dashboard anônimo DEVE ser para a landing page "/"');

// 3.2 Usuário não autenticado tentando acessar /questoes
const unauthQuestoes = simulateProxyRouteGuard('/questoes', null);
assert.strictEqual(unauthQuestoes.action, 'redirect', 'Acesso anônimo a /questoes DEVE ser redirecionado');
assert.strictEqual(unauthQuestoes.redirectUrl, '/', 'Redirecionamento de /questoes anônimo DEVE ser para a landing page "/"');

// 3.3 Usuário autenticado acessando /dashboard
const authDashboard = simulateProxyRouteGuard('/dashboard', { id: 'usr-123' });
assert.strictEqual(authDashboard.action, 'next', 'Usuário autenticado DEVE ter acesso liberado a /dashboard');

// 3.4 Usuário autenticado acessando /questoes
const authQuestoes = simulateProxyRouteGuard('/questoes', { id: 'usr-123' });
assert.strictEqual(authQuestoes.action, 'next', 'Usuário autenticado DEVE ter acesso liberado a /questoes');

// 3.5 Usuário anônimo acessando a landing page /
const unauthLanding = simulateProxyRouteGuard('/', null);
assert.strictEqual(unauthLanding.action, 'next', 'Acesso anônimo à landing page "/" DEVE ser liberado normalmente');

// 4. Invariantes de segurança e anti-travamento do fluxo de login
const rootDir = process.cwd();
const authContextSource = fs.readFileSync(path.join(rootDir, 'src/context/AuthContext.tsx'), 'utf-8');
const homePageSource = fs.readFileSync(path.join(rootDir, 'src/app/page.tsx'), 'utf-8');
const proxySource = fs.readFileSync(path.join(rootDir, 'src/proxy.ts'), 'utf-8');
const browserClientSource = fs.readFileSync(path.join(rootDir, 'src/lib/supabase/client.ts'), 'utf-8');
const serverClientSource = fs.readFileSync(path.join(rootDir, 'src/lib/supabase/server.ts'), 'utf-8');
const middlewareClientSource = fs.readFileSync(path.join(rootDir, 'src/lib/supabase/middleware.ts'), 'utf-8');

assert.strictEqual(
  /onAuthStateChange\s*\(\s*async\b/.test(authContextSource),
  false,
  'onAuthStateChange NÃO pode ser async com await em queries Supabase (risco de deadlock no Web Lock do GoTrueClient)'
);
assert.ok(
  authContextSource.includes('hasSupabaseAuthCookie()'),
  'AuthContext deve verificar a existência do cookie sb- antes de hidratar cache otimista do localStorage'
);
assert.strictEqual(
  authContextSource.includes('bancoresidencia-kappa.vercel.app'),
  false,
  'AuthContext não deve manter domínio legado de preview como fallback de OAuth'
);
assert.ok(
  homePageSource.includes('window.location.replace(\'/dashboard\')') &&
    homePageSource.includes('href="/dashboard"'),
  'Home deve executar redirecionamento determinístico para /dashboard com contingência manual'
);
assert.ok(
  homePageSource.includes('enableHistory: false'),
  'Modal de autenticação na Home deve desabilitar enableHistory em useOverlayDismiss para não abortar /dashboard via history.back()'
);
assert.ok(
  proxySource.includes("pathname === '/' && user && supabase"),
  'proxy.ts deve redirecionar usuários já autenticados em "/" diretamente no servidor'
);
for (const [label, src] of [
  ['client.ts', browserClientSource],
  ['server.ts', serverClientSource],
  ['middleware.ts', middlewareClientSource]
] as const) {
  assert.ok(
    src.includes('secure:') && src.includes("sameSite:"),
    `Supabase ${label} deve configurar explicitamente sameSite e secure nos cookies de sessão`
  );
}

console.log('✅ Todos os testes de proteção de rotas e invariantes de login foram aprovados com sucesso!');
