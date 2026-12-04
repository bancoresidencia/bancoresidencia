import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { Headphones, Mail, MessageCircle, Building2, Shield } from 'lucide-react';
import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_ENTITY, buildWhatsAppUrl } from '@/config/legal';

export const metadata: Metadata = {
  title: 'Canais de Atendimento e Transparência | Hippocampus',
  description:
    'Canais oficiais de suporte ao aluno, consultoria de planos, solicitações LGPD/DPO e identificação empresarial da RDG SOLUÇÕES (Hippocampus).',
};

const cardClass =
  'bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 space-y-3.5';

export default function AtendimentoPage() {
  const whatsappSupportUrl = buildWhatsAppUrl(
    LEGAL_ENTITY.whatsappSupportNumber,
    'Olá! Preciso de suporte na plataforma Hippocampus.'
  );
  const whatsappSalesUrl = buildWhatsAppUrl(
    LEGAL_ENTITY.whatsappSalesNumber,
    'Olá! Gostaria de tirar uma dúvida sobre os planos do Hippocampus.'
  );

  return (
    <LegalPageShell
      currentPath="/atendimento"
      title="Canais de Atendimento"
      icon={<Headphones className="w-6 h-6" />}
      subtitle={
        <p>
          Precisa de ajuda com sua conta, reembolso, privacidade (LGPD) ou escolha de planos? Fale diretamente com a
          equipe do <strong>{LEGAL_ENTITY.brandName}</strong> pelos canais abaixo.
        </p>
      }
    >
      <section className="bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl divide-y divide-zinc-200/80 dark:divide-zinc-800/80 overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">WhatsApp — Suporte ao Aluno</h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Atendimento rápido, cancelamentos, estornos e validação de <strong>período Premium remanescente</strong>{' '}
                após exclusão de conta.
              </p>
            </div>
          </div>
          <a
            href={whatsappSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-xs font-bold text-white transition-colors shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{LEGAL_ENTITY.whatsappSupportDisplay}</span>
          </a>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-subtle)] text-[var(--primary-color)] flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">E-mail Oficial &amp; DPO (LGPD)</h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Suporte técnico, notas fiscais, reembolsos, exportação de dados, privacidade e contato com o Encarregado
                de Dados.
              </p>
            </div>
          </div>
          <a
            href={`mailto:${LEGAL_ENTITY.supportEmail}`}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-900 dark:text-zinc-100 transition-colors break-all shrink-0"
          >
            <Mail className="w-3.5 h-3.5 shrink-0" />
            <span>{LEGAL_ENTITY.supportEmail}</span>
          </a>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">WhatsApp — Consultor de Planos</h2>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                Dúvidas sobre planos, recursos da plataforma, condições comerciais e Programa de Embaixadores.
              </p>
            </div>
          </div>
          <a
            href={whatsappSalesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-bold text-zinc-900 dark:text-zinc-100 transition-colors shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{LEGAL_ENTITY.whatsappSalesDisplay}</span>
          </a>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Building2 className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          Identificação Empresarial (Decreto nº 7.962/2013)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
          <p>
            <strong>Razão Social:</strong> {LEGAL_ENTITY.companyName}
          </p>
          <p>
            <strong>CNPJ:</strong> {LEGAL_ENTITY.cnpj}
          </p>
          <p>
            <strong>Sede:</strong> {LEGAL_ENTITY.headquarters}
          </p>
          <p>
            <strong>Endereço Operacional:</strong> {LEGAL_ENTITY.operationalAddress}
          </p>
          <p>
            <strong>E-mail Oficial:</strong> {LEGAL_ENTITY.supportEmail}
          </p>
          <p>
            <strong>Situação Cadastral:</strong> Ativa (fundada em {LEGAL_ENTITY.foundedAt})
          </p>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          Documentos Legais Relacionados
        </h2>
        <div className="flex flex-wrap gap-2.5 text-xs font-semibold">
          <Link href="/privacidade" className="underline text-[var(--primary-color)]">
            Política de Privacidade (LGPD)
          </Link>
          <span>•</span>
          <Link href="/cookies" className="underline text-[var(--primary-color)]">
            Política de Cookies
          </Link>
          <span>•</span>
          <Link href="/termos" className="underline text-[var(--primary-color)]">
            Termos de Uso
          </Link>
          <span>•</span>
          <Link href="/reembolso" className="underline text-[var(--primary-color)]">
            Política de Pagamento, Cancelamento e Reembolso
          </Link>
        </div>
      </section>
    </LegalPageShell>
  );
}
