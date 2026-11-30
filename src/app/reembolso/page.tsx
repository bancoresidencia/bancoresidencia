import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { CreditCard, RotateCcw, RefreshCw, Clock, AlertCircle, MessageCircle } from 'lucide-react';
import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_ENTITY, LEGAL_VERSIONS, buildWhatsAppUrl } from '@/config/legal';

export const metadata: Metadata = {
  title: 'Política de Pagamento, Cancelamento e Reembolso | Hippocampus',
  description:
    'Regras de pagamento via Mercado Pago, renovação recorrente, direito de estorno em até 7 dias (inicial e renovação) e período premium remanescente.',
};

const cardClass =
  'bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 space-y-3';

export default function PoliticaReembolsoPage() {
  const whatsappSupportUrl = buildWhatsAppUrl(
    LEGAL_ENTITY.whatsappSupportNumber,
    'Olá! Preciso de ajuda com pagamento, cancelamento ou validação de período Premium no Hippocampus.'
  );

  return (
    <LegalPageShell
      currentPath="/reembolso"
      eyebrow="Transparência Financeira • CDC"
      title="Política de Pagamento, Cancelamento e Reembolso"
      icon={<CreditCard className="w-6 h-6" />}
      subtitle={
        <p>
          Esta Política detalha as condições de pagamento, renovação recorrente, cancelamento e reembolso dos planos da
          plataforma <strong>{LEGAL_ENTITY.brandName}</strong> ({LEGAL_ENTITY.companyName} — CNPJ {LEGAL_ENTITY.cnpj}),
          em conformidade com o Código de Defesa do Consumidor (Lei nº 8.078/1990).
        </p>
      }
    >
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          1. Planos e Meios de Pagamento
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Oferecemos planos Mensal, Semestral, Anual e Bienal com valores exibidos transparentemente antes da confirmação.
          Os pagamentos são processados em ambiente criptografado via <strong>Mercado Pago</strong>, por meio de{' '}
          <strong>PIX</strong> ou <strong>Cartão de Crédito</strong> (com opções de parcelamento conforme o plano), com
          liberação imediata do acesso após a aprovação.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <RefreshCw className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          2. Renovação Recorrente
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Os planos possuem <strong>renovação recorrente automática</strong> ao fim de cada ciclo contratado para evitar
          interrupções nos seus estudos. Você pode cancelar a renovação a qualquer momento antes da data da próxima
          cobrança, pelo painel da sua conta ou por nossos canais oficiais de atendimento.
        </p>
      </section>

      <section className="bg-white dark:bg-[#121215] border border-emerald-500/30 rounded-2xl p-6 sm:p-8 space-y-3">
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <RotateCcw className="w-5 h-5 text-emerald-500 shrink-0" />
          3. Garantia e Estorno Integral em até {LEGAL_VERSIONS.refundGuaranteeDays} Dias (Inicial e Renovação)
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <li>
            <strong>Contratação inicial (Art. 49 do CDC):</strong> você tem direito incondicional de solicitar o
            cancelamento e <strong>estorno integral de 100% do valor pago em até {LEGAL_VERSIONS.refundGuaranteeDays} (sete) dias corridos</strong>{' '}
            a partir da compra, sem burocracia.
          </li>
          <li>
            <strong>Renovação recorrente esquecida:</strong> caso ocorra uma renovação automática e você tenha esquecido
            de cancelar antes da cobrança, <strong>você também pode pedir o estorno integral nos {LEGAL_VERSIONS.refundGuaranteeDays} primeiros dias</strong>{' '}
            contados da data da cobrança renovada.
          </li>
          <li>
            <strong>Como solicitar:</strong> diretamente em <strong>Configurações → Plano &amp; Privilégios</strong> (botão de
            reembolso), pelo e-mail{' '}
            <a href={`mailto:${LEGAL_ENTITY.supportEmail}`} className="font-bold underline text-[var(--primary-color)]">
              {LEGAL_ENTITY.supportEmail}
            </a>{' '}
            ou pelo WhatsApp de suporte <strong>{LEGAL_ENTITY.whatsappSupportDisplay}</strong>.
          </li>
        </ul>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Clock className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          4. Prazos de Devolução e Cancelamento Após 7 Dias
        </h2>
        <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <li>
            <strong>PIX:</strong> após confirmação do estorno no Mercado Pago, o valor retorna à conta de origem geralmente
            em poucos minutos (até 1 dia útil).
          </li>
          <li>
            <strong>Cartão de Crédito:</strong> o estorno é enviado imediatamente à administradora do cartão, podendo
            aparecer na fatura atual ou na subsequente conforme a data de fechamento do banco emissor.
          </li>
          <li>
            <strong>Cancelamento após 7 dias:</strong> interrompe a próxima renovação recorrente, mantendo o seu acesso
            ativo até o término do período já pago, sem devolução proporcional do ciclo em andamento.
          </li>
        </ul>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <AlertCircle className="w-5 h-5 text-amber-500 shrink-0" />
          5. Exclusão de Conta com Período Premium Remanescente
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Se você excluir sua conta (observando a janela de reversão de {LEGAL_VERSIONS.deletionGraceDays} dias descrita na{' '}
          <Link href="/privacidade" className="font-bold underline text-[var(--primary-color)]">
            Política de Privacidade
          </Link>
          ) mas, considerada a data do pagamento, <strong>ainda sobrar período Premium</strong> no momento em que entrar
          novamente na plataforma, será necessário entrar em contato pelo nosso <strong>WhatsApp de suporte</strong>{' '}
          enviando o <strong>comprovante de pagamento e seus dados pessoais</strong> para validação.
        </p>
        <div className="pt-1">
          <a
            href={whatsappSupportUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Falar com o Suporte no WhatsApp ({LEGAL_ENTITY.whatsappSupportDisplay})</span>
          </a>
        </div>
      </section>
    </LegalPageShell>
  );
}
