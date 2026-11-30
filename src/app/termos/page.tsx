import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  FileText,
  UserCheck,
  CheckCircle2,
  Lock,
  Trophy,
  CreditCard,
  Scale,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_ENTITY, LEGAL_VERSIONS } from '@/config/legal';

export const metadata: Metadata = {
  title: 'Termos de Uso | Hippocampus',
  description:
    'Termos e condições de uso da plataforma educacional Hippocampus (RDG SOLUÇÕES) — maioridade, licença de uso, renovação recorrente, reembolso e LGPD.',
};

const cardClass =
  'bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 space-y-3';

export default function TermosDeUsoPage() {
  return (
    <LegalPageShell
      currentPath="/termos"
      eyebrow="Contrato e Transparência Acadêmica"
      title="Termos de Uso"
      icon={<FileText className="w-6 h-6" />}
      subtitle={
        <p>
          Estes Termos regulam o acesso e a utilização da plataforma educacional <strong>{LEGAL_ENTITY.brandName}</strong>{' '}
          (<code>{LEGAL_ENTITY.siteUrl}</code>), operada por <strong>{LEGAL_ENTITY.companyName}</strong> (CNPJ{' '}
          <strong>{LEGAL_ENTITY.cnpj}</strong>, sede em {LEGAL_ENTITY.headquarters}), em conformidade com o Código Civil,
          o Marco Civil da Internet (Lei nº 12.965/2014), o Código de Defesa do Consumidor (Lei nº 8.078/1990) e a LGPD
          (Lei nº 13.709/2018).
        </p>
      }
    >
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <UserCheck className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          1. Aceite, Maioridade e Menores de Idade
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Ao criar uma conta ou contratar qualquer plano na plataforma, você declara ter lido e aceito integralmente estes
          Termos de Uso, a{' '}
          <Link href="/privacidade" className="font-bold underline text-[var(--primary-color)]">
            Política de Privacidade
          </Link>
          , a{' '}
          <Link href="/cookies" className="font-bold underline text-[var(--primary-color)]">
            Política de Cookies
          </Link>{' '}
          e a{' '}
          <Link href="/reembolso" className="font-bold underline text-[var(--primary-color)]">
            Política de Pagamento, Cancelamento e Reembolso
          </Link>
          .
        </p>
        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <strong>Declaração de Capacidade Civil:</strong> O usuário declara ser <strong>maior de idade</strong> (18 anos
          ou mais) e plenamente capaz. <strong>Caso seja menor de idade</strong>, declara expressamente que o cadastro e a
          aquisição do plano foram realizados <strong>mediante autorização e supervisão de seus pais ou responsáveis legais</strong>,
          que responderão integralmente pelos atos praticados na plataforma e pelas obrigações assumidas.
        </div>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          2. Finalidade Educacional e Escopo Médico
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          O conteúdo disponibilizado no Hippocampus destina-se exclusivamente à preparação científica e treinamento
          acadêmico para provas de Residência Médica, Revalida e Título de Especialista (R+). As resoluções comentadas,
          flashcards e resumos refletem diretrizes médicas vigentes à época das provas e <strong>não substituem o julgamento
          clínico individualizado</strong> nem protocolos assistenciais no atendimento direto a pacientes.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Lock className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          3. Licença de Acesso Individual e Condutas Proibidas
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          A conta do aluno é pessoal, individual e intransferível, permitindo sincronização em seus dispositivos pessoais.
          É vedado o compartilhamento de credenciais com terceiros, a extração automatizada de dados (<em>scraping</em>),
          a engenharia reversa ou a reprodução comercial não autorizada de comentários, flashcards, resumos e códigos
          autorais da plataforma.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Trophy className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          4. Comunidade, Liga TRI e Integridade
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          O aluno pode interagir em comentários de questões e participar da Liga TRI (com opção de ativar o modo privado a
          qualquer momento nas Configurações). Para garantir isonomia, contas com indícios objetivos de automação ou
          manipulação artificial de desempenho podem passar por auditoria de integridade, quarentena ou suspensão no
          ranking.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          5. Ferramentas de Inteligência Artificial e Programa de Embaixadores
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Recursos assistidos por IA (como mentoria de desempenho, filtro inteligente e otimização de cronograma) atuam
          como apoio pedagógico complementar. No Programa de Embaixadores, comissões são validadas somente após a
          confirmação do pagamento do indicado e o término do prazo legal de garantia de {LEGAL_VERSIONS.refundGuaranteeDays} dias,
          sendo vedada autoindicação ou fraude.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <CreditCard className="w-5 h-5 text-emerald-500 shrink-0" />
          6. Planos, Renovação Recorrente e Direito de Estorno em 7 Dias
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Os planos são processados via Mercado Pago com <strong>renovação recorrente</strong>. O aluno tem direito ao{' '}
          <strong>estorno integral em até {LEGAL_VERSIONS.refundGuaranteeDays} (sete) dias corridos</strong> tanto na
          contratação inicial (Art. 49 do CDC) quanto em eventual renovação caso tenha esquecido de cancelar previamente.
          Consulte todas as regras na{' '}
          <Link href="/reembolso" className="font-bold underline text-[var(--primary-color)]">
            Política de Pagamento, Cancelamento e Reembolso
          </Link>
          .
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Scale className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          7. Propriedade Intelectual, Privacidade e Foro
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          A marca, interface, algoritmos psicométricos (TRI) e materiais autorais do Hippocampus pertencem à{' '}
          <strong>{LEGAL_ENTITY.companyName}</strong>. O tratamento de dados pessoais e o fluxo de exclusão de conta (com
          janela de reversão de {LEGAL_VERSIONS.deletionGraceDays} dias) obedecem à nossa{' '}
          <Link href="/privacidade" className="font-bold underline text-[var(--primary-color)]">
            Política de Privacidade
          </Link>
          . Fica eleito o foro da Comarca de <strong>São Paulo/SP</strong>, ressalvado o foro do domicílio do consumidor
          quando aplicável nos termos do CDC.
        </p>
      </section>

      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-500 shrink-0" />
          8. Canais Oficiais de Atendimento
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Em caso de dúvidas técnicas, financeiras ou jurídicas, entre em contato pelo e-mail{' '}
          <a href={`mailto:${LEGAL_ENTITY.supportEmail}`} className="font-bold underline text-[var(--primary-color)]">
            {LEGAL_ENTITY.supportEmail}
          </a>{' '}
          ou consulte nossa página de{' '}
          <Link href="/atendimento" className="font-bold underline text-[var(--primary-color)]">
            Canais de Atendimento
          </Link>
          .
        </p>
      </section>
    </LegalPageShell>
  );
}
