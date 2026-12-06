export interface PlatformPageMeta {
  title: string;
  description: string;
}

const ROUTE_META_ENTRIES: Array<[string, PlatformPageMeta]> = [
  ['/dashboard', { title: 'Início | Hippocampus', description: 'Painel inicial de metas, sequência e retomada de estudo.' }],
  ['/cronograma', { title: 'Cronograma | Hippocampus', description: 'Planejamento diário e checklist de focos por incidência.' }],
  ['/agenda', { title: 'Agenda & Plantões | Hippocampus', description: 'Organização de blocos de estudo, revisões e plantões.' }],
  ['/questoes', { title: 'Banco de Questões | Hippocampus', description: 'Filtros inteligentes e resolução comentada alternativa por alternativa.' }],
  ['/caderno-de-erros', { title: 'Caderno de Erros | Hippocampus', description: 'Revisão estruturada de questões erradas e pontos vulneráveis.' }],
  ['/flashcards', { title: 'Flashcards | Hippocampus', description: 'Repetição espaçada FSRS com baralhos clínicos e remediação de erros.' }],
  ['/materiais', { title: 'Materiais | Hippocampus', description: 'Materiais teóricos organizados por especialidade, tema e foco.' }],
  ['/mapas', { title: 'Mapas de Recorrência | Hippocampus', description: 'Raio-X tático de incidência por banca, tema e período.' }],
  ['/listas', { title: 'Listas & Pastas | Hippocampus', description: 'Cadernos personalizados e pastas organizadas de questões.' }],
  ['/provas', { title: 'Provas na Íntegra | Hippocampus', description: 'Catálogo completo de provas oficiais de residência médica.' }],
  ['/simulados', { title: 'Simulados Oficiais | Hippocampus', description: 'Simulados cronometrados no formato oficial das bancas.' }],
  ['/desempenho', { title: 'Meu Desempenho | Hippocampus', description: 'Métricas de acertos, especialidades, raio-X e tempo de estudo.' }],
  ['/ranking', { title: 'Ranking Oficial | Hippocampus', description: 'Liga nacional e classificação de desempenho entre candidatos.' }],
  ['/configuracoes', { title: 'Perfil & Ajustes | Hippocampus', description: 'Preferências da conta, meta diária, aparência e assinatura.' }],
  ['/admin/usuarios', { title: 'Usuários & Membros | Hippocampus', description: 'Gestão de membros e permissões da plataforma.' }],
  ['/admin/planos', { title: 'Preços dos Planos | Hippocampus', description: 'Configuração de planos e valores da plataforma.' }],
  ['/admin/pagamentos', { title: 'Histórico de Pagamentos | Hippocampus', description: 'Auditoria de transações e assinaturas.' }],
  ['/admin/embaixadores', { title: 'Embaixadores & Saques | Hippocampus', description: 'Gestão de indicações e solicitações de saque.' }],
  ['/admin/curadoria', { title: 'Curadoria de Gabaritos | Hippocampus', description: 'Revisão e validação editorial de questões.' }],
  ['/admin/reportes', { title: 'Questões Reportadas | Hippocampus', description: 'Triagem de sinalizações enviadas pelos alunos.' }],
  ['/admin/medevo', { title: 'Higienização MedEvo | Hippocampus', description: 'Auditoria técnica e saneamento do banco.' }],
  ['/admin/integridade', { title: 'Integridade da Liga | Hippocampus', description: 'Monitoramento antifraude e consistência do ranking.' }]
];

export const DEFAULT_PLATFORM_TITLE = 'Hippocampus — Questões & Residência Médica';

export function getPlatformPageTitle(pathname: string | null | undefined): string {
  if (!pathname) return DEFAULT_PLATFORM_TITLE;

  for (const [prefix, meta] of ROUTE_META_ENTRIES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return meta.title;
    }
  }

  return DEFAULT_PLATFORM_TITLE;
}

const ROUTE_GROUP_ENTRIES: Array<[string, string]> = [
  ['/dashboard', 'Estudo'],
  ['/questoes', 'Estudo'],
  ['/caderno-de-erros', 'Estudo'],
  ['/flashcards', 'Estudo'],
  ['/materiais', 'Estudo'],
  ['/mapas', 'Estudo'],
  ['/cronograma', 'Planejamento'],
  ['/agenda', 'Planejamento'],
  ['/listas', 'Planejamento'],
  ['/provas', 'Planejamento'],
  ['/simulados', 'Planejamento'],
  ['/desempenho', 'Evolução'],
  ['/ranking', 'Evolução'],
  ['/configuracoes', 'Evolução'],
  ['/admin', 'Administração']
];

export function getPlatformPageGroup(pathname: string | null | undefined): string | null {
  if (!pathname) return null;

  for (const [prefix, group] of ROUTE_GROUP_ENTRIES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return group;
    }
  }

  return null;
}
