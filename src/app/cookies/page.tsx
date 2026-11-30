import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Cookie, Settings, ShieldCheck, BarChart3 } from 'lucide-react';
import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_ENTITY } from '@/config/legal';

export const metadata: Metadata = {
  title: 'Política de Cookies | Hippocampus',
  description:
    'Como o Hippocampus utiliza cookies essenciais, de preferências, analíticos (Google Analytics) e de marketing (Google Ads e Meta Pixel).',
};

const cardClass =
  'bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 space-y-3.5';

export default function PoliticaCookiesPage() {
  return (
    <LegalPageShell
      currentPath="/cookies"
      eyebrow="Transparência de Navegação"
      title="Política de Cookies"
      icon={<Cookie className="w-6 h-6" />}
      subtitle={
        <p>
          Esta Política explica como a <strong>{LEGAL_ENTITY.companyName}</strong> (CNPJ{' '}
          <strong>{LEGAL_ENTITY.cnpj}</strong>), operadora do <strong>{LEGAL_ENTITY.brandName}</strong>, utiliza cookies
          e tecnologias de armazenamento local (<code>localStorage</code> e <code>sessionStorage</code>) durante sua
          navegação.
        </p>
      }
    >
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          1. O que são Cookies e Armazenamento Local
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Cookies são pequenos arquivos de texto salvos no seu navegador para manter sua sessão segura, lembrar
          preferências e medir o desempenho do site. Complementarmente, utilizamos <code>localStorage</code> e{' '}
          <code>sessionStorage</code> para preservar configurações visuais (como modo claro/escuro e cor de destaque) e
          rascunhos locais de estudo no seu dispositivo.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          2. Categorias de Cookies Utilizados
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100">
                <th className="py-2.5 pr-4 font-bold">Categoria</th>
                <th className="py-2.5 pr-4 font-bold">Exemplos</th>
                <th className="py-2.5 pr-4 font-bold">Finalidade</th>
                <th className="py-2.5 font-bold">Controle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-zinc-600 dark:text-zinc-400">
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Estritamente Necessários</td>
                <td className="py-3 pr-4">Sessão Supabase (<code>sb-*</code>), <code>br_guest_quota</code>, <code>br_gcal_oauth_state</code> e antifraude Mercado Pago.</td>
                <td className="py-3 pr-4">Autenticação, proteção CSRF em integrações, cota gratuita de visitantes e segurança no checkout.</td>
                <td className="py-3 font-medium">Sempre ativos</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Preferências e Funcionais</td>
                <td className="py-3 pr-4"><code>banco_theme_mode</code>, <code>banco_accent_color</code>, rascunhos locais e código de indicação.</td>
                <td className="py-3 pr-4">Lembrar tema, acessibilidade visual e evitar perda de anotações durante o estudo.</td>
                <td className="py-3 font-medium">Navegador</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Analíticos</td>
                <td className="py-3 pr-4"><strong>Google Analytics 4 (GA4)</strong>.</td>
                <td className="py-3 pr-4">Mensurar audiência, páginas mais úteis, desempenho técnico e melhoria da experiência.</td>
                <td className="py-3 font-medium text-[var(--primary-color)]">Opcional (consentimento)</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Marketing e Publicidade</td>
                <td className="py-3 pr-4"><strong>Google Ads</strong> e <strong>Meta / Facebook Pixel</strong>.</td>
                <td className="py-3 pr-4">Atribuir conversões de campanhas, evitar anúncios irrelevantes a quem já é aluno e criar públicos semelhantes.</td>
                <td className="py-3 font-medium text-[var(--primary-color)]">Opcional (consentimento)</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Settings className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          3. Como Gerenciar ou Revogar o Consentimento
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Cookies analíticos e de marketing só são ativados após o seu consentimento explícito no banner de cookies. Você
          pode alterar ou revogar sua escolha a qualquer momento clicando em <strong>&ldquo;Preferências de Cookies&rdquo;</strong>{' '}
          no rodapé do site ou ajustando as permissões diretamente no seu navegador.
        </p>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Para detalhes completos sobre o tratamento dos seus dados pessoais e compartilhamento com Google e Meta, consulte
          nossa{' '}
          <Link href="/privacidade" className="font-bold underline text-[var(--primary-color)]">
            Política de Privacidade
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
