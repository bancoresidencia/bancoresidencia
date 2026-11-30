/**
 * Fonte única de verdade (SSOT) para dados jurídicos, canais de atendimento
 * e versionamento de termos da plataforma Hippocampus (RDG SOLUÇÕES).
 */

export const LEGAL_ENTITY = {
  brandName: 'Hippocampus',
  companyName: 'RDG SOLUÇÕES',
  cnpj: '59.494.975/0001-66',
  headquarters: 'São Paulo — SP',
  operationalAddress: 'Av. Gerardo Rangel',
  foundedAt: '17/02/2025',
  siteUrl: 'https://hippocampusresidencia.com.br',
  supportEmail: 'suporte@hippocampusresidencia.com.br',
  dpoEmail: 'suporte@hippocampusresidencia.com.br',
  whatsappSupportDisplay: '(88) 99908-2917',
  whatsappSupportNumber: '5588999082917',
  whatsappSalesDisplay: '(88) 99990-3641',
  whatsappSalesNumber: '5588999903641',
} as const;

export const LEGAL_VERSIONS = {
  terms: '2026-11',
  privacy: '2026-11',
  cookies: '2026-11',
  refund: '2026-11',
  lastUpdatedLabel: 'Novembro de 2026',
  deletionGraceDays: 30,
  refundGuaranteeDays: 7,
} as const;

export function buildWhatsAppUrl(phoneNumber: string, text: string): string {
  return `https://wa.me/${phoneNumber}?text=${encodeURIComponent(text)}`;
}

export const LEGAL_NAV_LINKS = [
  { href: '/privacidade', label: 'Privacidade (LGPD)' },
  { href: '/cookies', label: 'Cookies' },
  { href: '/termos', label: 'Termos de Uso' },
  { href: '/reembolso', label: 'Pagamento e Reembolso' },
  { href: '/atendimento', label: 'Atendimento' },
] as const;
