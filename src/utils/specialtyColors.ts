// Mapa canônico de cores por especialidade médica (módulo leve sem dependências pesadas)
export const SPECIALTY_COLORS: Record<string, string> = {
  'Clínica Médica': '#3b82f6',
  'Cirurgia': '#10b981',
  'Cirurgia Geral': '#10b981',
  'Pediatria': '#f59e0b',
  'Ginecologia': '#ec4899',
  'Obstetrícia': '#8b5cf6',
  'Ginecologia e Obstetrícia': '#8b5cf6',
  'Medicina Preventiva e Social': '#06b6d4',
  'Medicina Preventiva': '#06b6d4'
};

export function getSpecialtyColor(especialidade: string): string {
  return SPECIALTY_COLORS[especialidade] || '#8b5cf6';
}
