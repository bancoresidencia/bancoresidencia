import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { LEGAL_ENTITY, LEGAL_NAV_LINKS, LEGAL_VERSIONS } from '@/config/legal';

interface LegalPageShellProps {
  currentPath: string;
  eyebrow: string;
  title: string;
  subtitle: React.ReactNode;
  icon: React.ReactNode;
  children: React.ReactNode;
}

export function LegalPageShell({
  currentPath,
  eyebrow,
  title,
  subtitle,
  icon,
  children,
}: LegalPageShellProps) {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#09090b] text-zinc-800 dark:text-zinc-200 py-10 sm:py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-[var(--accent-subtle)]">
      <div className="max-w-4xl mx-auto space-y-6 sm:space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Voltar para o início"
            title="Voltar para o início"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121215] hover:bg-zinc-100 dark:hover:bg-zinc-800/80 border border-zinc-200/80 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200 shadow-2xs transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Voltar ao início</span>
          </Link>

          <nav aria-label="Documentos legais" className="flex flex-wrap items-center gap-1.5">
            {LEGAL_NAV_LINKS.map((item) => {
              const isActive = item.href === currentPath;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors border ${
                    isActive
                      ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--primary-color)]'
                      : 'bg-white dark:bg-[#121215] border-zinc-200/80 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <header className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-10 shadow-xs space-y-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--primary-color)] shrink-0">
              {icon}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary-color)]">
                {eyebrow}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
                {title}
              </h1>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed space-y-2">
            {subtitle}
          </div>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-500 pt-1">
            Última atualização: <strong>{LEGAL_VERSIONS.lastUpdatedLabel}</strong> • Controladora:{' '}
            <strong>{LEGAL_ENTITY.companyName}</strong> (CNPJ {LEGAL_ENTITY.cnpj} — {LEGAL_ENTITY.headquarters})
          </p>
        </header>

        <main className="space-y-5">{children}</main>

        <footer className="pt-6 border-t border-zinc-200/80 dark:border-zinc-800/80 text-center text-xs text-zinc-500 dark:text-zinc-400 space-y-1.5">
          <p>
            © {new Date().getFullYear()} {LEGAL_ENTITY.brandName} — {LEGAL_ENTITY.companyName} (CNPJ{' '}
            {LEGAL_ENTITY.cnpj}). Todos os direitos reservados.
          </p>
          <p className="text-[11px]">
            Dúvidas ou solicitações LGPD:{' '}
            <a
              href={`mailto:${LEGAL_ENTITY.supportEmail}`}
              className="font-semibold underline text-[var(--primary-color)]"
            >
              {LEGAL_ENTITY.supportEmail}
            </a>{' '}
            • WhatsApp Suporte: <strong>{LEGAL_ENTITY.whatsappSupportDisplay}</strong>
          </p>
        </footer>
      </div>
    </div>
  );
}
