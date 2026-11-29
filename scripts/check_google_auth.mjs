#!/usr/bin/env node

/**
 * Script de verificação de status do Google OAuth no Supabase
 * Executar com: node scripts/check_google_auth.mjs
 */

const SUPABASE_URL = 'https://ezluharxlmlqhdkqrjbz.supabase.co';
const ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '');

async function check() {
  console.log('🔍 Checando status do provedor Google no Supabase...');
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { 'apikey': ANON_KEY }
    });
    const settings = await res.json();
    const isGoogleEnabled = Boolean(settings?.external?.google);

    if (isGoogleEnabled) {
      console.log('✅ PROVEDOR GOOGLE ATIVO NO SUPABASE!');
      console.log('O fluxo de login social está 100% pronto para uso.');
    } else {
      console.log('⚠️ PROVEDOR GOOGLE AINDA NÃO ATIVADO NO SUPABASE.');
      console.log('Acesse https://supabase.com/dashboard/project/ezluharxlmlqhdkqrjbz/auth/providers');
      console.log('Ative o Google e cole o Client ID e Secret.');
    }
  } catch (err) {
    console.error('Erro ao verificar:', err.message);
  }
}

check();
