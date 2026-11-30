import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import {
  Shield,
  Lock,
  Calendar,
  CheckCircle2,
  Mail,
  ExternalLink,
  Database,
  Trash2,
  Share2,
  FileCheck2,
  Download,
} from 'lucide-react';
import { LegalPageShell } from '@/components/legal/LegalPageShell';
import { LEGAL_ENTITY, LEGAL_VERSIONS, buildWhatsAppUrl } from '@/config/legal';

export const metadata: Metadata = {
  title: 'Política de Privacidade (LGPD) | Hippocampus',
  description:
    'Como a RDG SOLUÇÕES (Hippocampus) coleta, utiliza, protege, exporta e exclui seus dados pessoais conforme a LGPD e as políticas das APIs do Google.',
};

const cardClass =
  'bg-white dark:bg-[#121215] border border-zinc-200/80 dark:border-zinc-800/80 rounded-2xl p-6 sm:p-8 space-y-3.5';

export default function PoliticaPrivacidadePage() {
  const whatsappPremiumUrl = buildWhatsAppUrl(
    LEGAL_ENTITY.whatsappSupportNumber,
    'Olá! Excluí minha conta anteriormente, mas ainda possuo período Premium vigente e gostaria de validar meu acesso.'
  );

  return (
    <LegalPageShell
      currentPath="/privacidade"
      eyebrow="Segurança e Transparência • LGPD"
      title="Política de Privacidade"
      icon={<Shield className="w-6 h-6" />}
      subtitle={
        <p>
          Esta Política descreve como a <strong>{LEGAL_ENTITY.companyName}</strong> (CNPJ{' '}
          <strong>{LEGAL_ENTITY.cnpj}</strong>, com sede em {LEGAL_ENTITY.headquarters}), operadora da plataforma{' '}
          <strong>{LEGAL_ENTITY.brandName}</strong>, coleta, utiliza, armazena, compartilha e exclui seus dados
          pessoais em estrita conformidade com a Lei Geral de Proteção de Dados (<strong>LGPD — Lei nº 13.709/2018</strong>),
          o Marco Civil da Internet (<strong>Lei nº 12.965/2014</strong>) e a Política de Dados do Usuário dos Serviços
          de API do Google.
        </p>
      }
    >
      {/* 1. Dados Coletados e Bases Legais */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Database className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          1. Quais Dados Coletamos e Para Quê
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Coletamos apenas os dados necessários para entregar a experiência educacional, processar pagamentos com
          segurança e cumprir obrigações legais:
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100">
                <th className="py-2.5 pr-4 font-bold">Categoria</th>
                <th className="py-2.5 pr-4 font-bold">Dados Tratados</th>
                <th className="py-2.5 font-bold">Finalidade e Base Legal (LGPD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 text-zinc-600 dark:text-zinc-400">
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Cadastro e Perfil</td>
                <td className="py-3 pr-4">Nome, e-mail, foto de perfil, telefone/WhatsApp, exame-alvo, @username e privacidade na Liga TRI.</td>
                <td className="py-3">Criar e manter sua conta, sincronizar preferências e controlar sua visibilidade (<em>Execução de contrato — Art. 7º, V</em>).</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Fiscais e Financeiros</td>
                <td className="py-3 pr-4">CPF (obrigatório no PIX e Cartão), CNPJ (quando aplicável), nome do pagador, histórico de cobranças e chave Pix (Embaixadores).</td>
                <td className="py-3">Processar pagamentos/estornos, prevenir fraudes, emitir notas fiscais e realizar repasses (<em>Execução de contrato, Obrigação legal — Art. 7º, II e Exercício regular de direitos — Art. 7º, VI</em>).</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Desempenho e Estudo</td>
                <td className="py-3 pr-4">Respostas, simulados, tempo, métricas TRI, flashcards FSRS, anotações, grifos, listas, cronogramas, comentários e reportes.</td>
                <td className="py-3">Personalizar estudos, repetição espaçada e estatísticas individuais (<em>Execução de contrato — Art. 7º, V</em>).</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Arquivos Enviados</td>
                <td className="py-3 pr-4">Foto de avatar, imagens em flashcards e pacotes Anki (<code>.apkg</code>/<code>.colpkg</code>) enviados pelo aluno.</td>
                <td className="py-3">Armazenar e exibir o material criado/importado pelo usuário (<em>Execução de contrato — Art. 7º, V</em>).</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Agenda (Opcional)</td>
                <td className="py-3 pr-4">Eventos do Google Calendar ou links iCal fornecidos voluntariamente.</td>
                <td className="py-3">Conciliar blocos de estudo com plantões e internato (<em>Consentimento — Art. 7º, I</em>).</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-semibold text-zinc-900 dark:text-zinc-200">Segurança e Navegação</td>
                <td className="py-3 pr-4">IP, data/hora de acesso, navegador, logs de segurança, aceite dos Termos e cookies.</td>
                <td className="py-3">Guarda legal (Marco Civil), prevenção a abusos/fraudes e melhoria contínua (<em>Obrigação legal, Legítimo interesse e Consentimento</em>).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 2. Por que pedimos CPF/CNPJ */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <FileCheck2 className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          2. Por Que Solicitamos o Seu CPF (ou CNPJ)
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          O fornecimento do CPF (ou CNPJ, quando aplicável no cartão) é solicitado no checkout e no Programa de Embaixadores por motivos estritamente legais e de segurança:
        </p>
        <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <li>
            <strong>Processamento seguro e antifraude no Mercado Pago:</strong> requisito obrigatório do Banco Central e do gateway para geração de cobranças via <strong>PIX</strong> e validação de titularidade contra fraudes em cartões de crédito.
          </li>
          <li>
            <strong>Emissão de nota fiscal e obrigações tributárias:</strong> cumprimento das exigências fiscais perante a Receita Federal.
          </li>
          <li>
            <strong>Repasses do Programa de Embaixadores:</strong> validação de titularidade e pagamento seguro de comissões via chave Pix.
          </li>
        </ul>
      </section>

      {/* 3. Compartilhamento com Terceiros (Google, Meta, Mercado Pago, Resend, Supabase) */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Share2 className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          3. Compartilhamento com Terceiros (Google, Facebook/Meta e Parceiros)
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Nós <strong>nunca vendemos</strong> seus dados pessoais. Compartilhamos apenas informações estritamente necessárias com operadores essenciais à plataforma e à mensuração de campanhas:
        </p>
        <ul className="list-disc pl-5 space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <li>
            <strong>Google (OAuth, Calendar, Gemini IA, Analytics e Ads):</strong> utilizamos serviços do Google para login seguro (OAuth), integração opcional com Google Calendar, recursos pedagógicos de Inteligência Artificial (Google Gemini — recebendo apenas métricas de estudo, sem uso para publicidade) e, mediante seu consentimento na{' '}
            <Link href="/cookies" className="font-bold underline text-[var(--primary-color)]">
              Política de Cookies
            </Link>
            , Google Analytics (GA4) e Google Ads para medição de tráfego, atribuição de matrículas e campanhas relevantes.
          </li>
          <li>
            <strong>Facebook / Meta (Meta Pixel e API de Conversões):</strong> mediante seu consentimento de cookies, compartilhamos eventos técnicos de navegação e conversão com a Meta Platforms (Facebook e Instagram) exclusivamente para <strong>mensurar a eficácia de anúncios, atribuir conversões de matrícula, evitar anúncios irrelevantes a quem já é aluno e criar públicos semelhantes</strong>. Você pode revogar esse consentimento a qualquer momento nas preferências de cookies.
          </li>
          <li>
            <strong>Mercado Pago:</strong> processamento criptografado de pagamentos (PIX e Cartão), cobranças recorrentes, antifraude e estornos.
          </li>
          <li>
            <strong>Supabase:</strong> autenticação, banco de dados PostgreSQL com Row Level Security (RLS) e armazenamento seguro de arquivos.
          </li>
          <li>
            <strong>Resend:</strong> envio de e-mails transacionais (confirmação de cadastro, avisos de segurança e link de cancelamento de exclusão de conta).
          </li>
          <li>
            <strong>WhatsApp (Meta):</strong> utilizado apenas quando o aluno inicia contato pelos nossos canais oficiais de suporte ou consultoria.
          </li>
        </ul>
        <p className="text-[11px] sm:text-xs text-zinc-500 dark:text-zinc-400 pt-1">
          Alguns parceiros (Supabase, Google, Meta e Resend) podem operar servidores fora do Brasil. Nessas hipóteses, a transferência internacional observa o Art. 33 da LGPD, com criptografia em trânsito (TLS/HTTPS) e em repouso.
        </p>
      </section>

      {/* 4. Google Calendar Limited Use */}
      <section className="bg-white dark:bg-[#121215] border border-[var(--accent-border)] rounded-2xl p-6 sm:p-8 space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          4. Integração com a Google Calendar API (Limited Use Disclosure)
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Ao conectar voluntariamente sua conta do <strong>Google Calendar</strong>, lemos apenas os horários necessários para identificar janelas livres entre plantões/internato e gravamos blocos de estudo somente quando você solicita.
        </p>
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-zinc-800 dark:text-zinc-200 text-xs space-y-1.5">
          <p className="font-bold text-amber-900 dark:text-amber-200">
            Declaração de Uso Limitado da Google API (Limited Use Disclosure)
          </p>
          <p className="leading-relaxed text-[11px] sm:text-xs">
            O uso e a transferência para qualquer outro aplicativo das informações recebidas das APIs do Google pelo <strong>Hippocampus</strong> obedecerão integralmente à{' '}
            <a
              href="https://developers.google.com/terms/api-services-user-data-policy"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline text-[var(--primary-color)] inline-flex items-center gap-0.5"
            >
              Política de Dados do Usuário dos Serviços de API do Google
              <ExternalLink className="w-3 h-3" />
            </a>
            , incluindo os requisitos de <strong>Uso Limitado (Limited Use)</strong>. Os dados de sua agenda não são usados para anúncios nem para treino de IA pública. Você pode desconectar na aba <em>Agenda</em> ou em{' '}
            <a
              href="https://myaccount.google.com/permissions"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold underline text-[var(--primary-color)]"
            >
              myaccount.google.com/permissions
            </a>
            .
          </p>
        </div>
      </section>

      {/* 5. Direitos do Titular e Portabilidade */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Download className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          5. Seus Direitos (LGPD Art. 18) e Exportação de Todos os Seus Dados
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Você tem direito a confirmar a existência de tratamento, acessar, corrigir, revogar consentimentos e <strong>solicitar uma cópia completa de todos os dados pessoais</strong> que mantemos sobre você.
        </p>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Você pode baixar seus dados diretamente em <strong>Configurações → Privacidade e Dados (LGPD)</strong> ou solicitá-los pelo e-mail{' '}
          <a href={`mailto:${LEGAL_ENTITY.supportEmail}`} className="font-bold underline text-[var(--primary-color)]">
            {LEGAL_ENTITY.supportEmail}
          </a>
          .
        </p>
      </section>

      {/* 6. Exclusão de Conta (Soft Delete 30 dias + Hard Delete + 3 Cenários LGPD) */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Trash2 className="w-5 h-5 text-rose-500 shrink-0" />
          6. Exclusão de Conta, Período de Carência ({LEGAL_VERSIONS.deletionGraceDays} Dias) e Retenção Legal
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Você pode solicitar a exclusão da sua conta a qualquer momento em <strong>Configurações → Privacidade e Dados</strong>. Para proteger você contra exclusões acidentais e cumprir a LGPD, adotamos o padrão de <strong>período de carência (soft delete)</strong>:
        </p>
        <ol className="list-decimal pl-5 space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          <li>
            <strong>Bloqueio imediato:</strong> ao confirmar a exclusão, a conta é marcada como pendente de exclusão (<code>deleted_at</code>), todas as sessões ativas são encerradas e o acesso é bloqueado imediatamente. Nenhum dado permanece ativo na plataforma.
          </li>
          <li>
            <strong>Janela de reversão de {LEGAL_VERSIONS.deletionGraceDays} dias:</strong> durante esse prazo, seu histórico permanece intacto apenas para eventual reversão. Para cancelar a exclusão e reativar sua conta, basta:
            <ul className="list-disc pl-5 mt-1 space-y-1">
              <li>Fazer login novamente e confirmar no aviso <em>&ldquo;Deseja cancelar a exclusão e reativar sua conta?&rdquo;</em>; ou</li>
              <li>Clicar no link de cancelamento enviado no e-mail de confirmação da solicitação de exclusão.</li>
            </ul>
          </li>
          <li>
            <strong>Exclusão definitiva (hard delete):</strong> passados os {LEGAL_VERSIONS.deletionGraceDays} dias sem reativação, uma rotina automatizada apaga de forma definitiva e irreversível seu perfil, histórico de atividades, progresso, flashcards, anotações, listas e arquivos enviados. Após esse ponto, a ação não pode mais ser revertida.
          </li>
        </ol>

        <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200/80 dark:border-zinc-800 space-y-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
          <p className="font-bold text-zinc-900 dark:text-zinc-100">
            O que é mantido após a exclusão definitiva (estritamente nos 3 cenários previstos na LGPD):
          </p>
          <ul className="list-disc pl-5 space-y-1.5 leading-relaxed">
            <li>
              <strong>Obrigação legal ou regulatória:</strong> dados fiscais e de pagamento (notas fiscais e histórico de cobranças) e registros de acesso/IP pelo prazo mínimo de 6 meses (Art. 15 do Marco Civil da Internet).
            </li>
            <li>
              <strong>Defesa em processos (exercício regular de direitos):</strong> comprovantes de aceite dos Termos de Uso, histórico de transações/estornos e logs de segurança para prevenção a fraudes ou chargebacks.
            </li>
            <li>
              <strong>Dados anonimizados:</strong> estatísticas agregadas de uso e calibragem psicométrica (TRI), desvinculadas de forma irreversível do titular.
            </li>
          </ul>
        </div>

        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
          <strong>Período Premium remanescente após exclusão:</strong> se você excluir sua conta mas, dada a data do pagamento, ainda restar período Premium vigente quando voltar à plataforma, deverá entrar em contato pelo nosso{' '}
          <a
            href={whatsappPremiumUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold underline text-[var(--primary-color)]"
          >
            WhatsApp oficial de suporte ({LEGAL_ENTITY.whatsappSupportDisplay})
          </a>{' '}
          apresentando o <strong>comprovante de pagamento e seus dados pessoais</strong> para validação.
        </div>
      </section>

      {/* 7. Segurança e DPO */}
      <section className={cardClass}>
        <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white flex items-center gap-2">
          <Lock className="w-5 h-5 text-[var(--primary-color)] shrink-0" />
          7. Segurança e Encarregado de Dados (DPO)
        </h2>
        <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
          Protegemos seus dados com criptografia TLS/HTTPS, políticas de isolamento Row Level Security (RLS), proteção anti-scraping e auditoria de acessos. Para exercer direitos da LGPD ou falar com o Encarregado de Dados (DPO):
        </p>
        <div className="flex flex-wrap gap-3 pt-1 text-xs">
          <a
            href={`mailto:${LEGAL_ENTITY.dpoEmail}?subject=LGPD%20-%20Privacidade%20Hippocampus`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-semibold text-zinc-900 dark:text-zinc-100 transition-colors"
          >
            <Mail className="w-4 h-4 text-[var(--primary-color)]" />
            <span>{LEGAL_ENTITY.dpoEmail}</span>
          </a>
          <Link
            href="/atendimento"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--accent-subtle)] border border-[var(--accent-border)] font-semibold text-[var(--primary-color)] transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Ver todos os canais de atendimento</span>
          </Link>
        </div>
      </section>
    </LegalPageShell>
  );
}
