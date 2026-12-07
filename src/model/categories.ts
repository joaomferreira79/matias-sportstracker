import type { Category, F1SessionType, SourceId } from './types';

export interface CategoryMeta {
  id: Category;
  label: string;
  /** Etiqueta curta (pílulas, marcadores do mapa). */
  short: string;
  /** Cor de UI — token que se adapta ao tema. */
  color: string;
  /** Cor de marca em hex (marcadores, pontos, faixas). */
  hex: string;
  /** Cor de fundo sólida dos cartões/cabeçalhos de identidade (igual nos dois temas). */
  solid: string;
}

// Cor + avatar/emblema + texto, sempre: a cor sozinha não chega (o Tomás e o
// Benfica sénior partilham o vermelho do clube — o Benfica usa um carmim mais
// escuro e o emblema, o Tomás a foto). A F1 é carbono com acento laranja.
export const CATEGORIES: Record<Category, CategoryMeta> = {
  tomas: { id: 'tomas', label: 'Tomás', short: 'TOM', color: 'var(--ms-cat-tomas)', hex: '#CC0000', solid: '#CC0000' },
  vasco: { id: 'vasco', label: 'Vasco', short: 'VAS', color: 'var(--ms-cat-vasco)', hex: '#00A859', solid: '#00A859' },
  benfica: { id: 'benfica', label: 'Benfica', short: 'SLB', color: 'var(--ms-cat-benfica)', hex: '#8E0F1C', solid: '#7A0C18' },
  selecao: { id: 'selecao', label: 'Seleção', short: 'POR', color: 'var(--ms-cat-selecao)', hex: '#1C5296', solid: '#0F2F57' },
  f1: { id: 'f1', label: 'Fórmula 1', short: 'F1', color: 'var(--ms-cat-f1)', hex: '#FF4F1F', solid: '#17171F' },
  other: { id: 'other', label: 'Outros', short: 'OUT', color: 'var(--ms-cat-other)', hex: '#5B6B8C', solid: '#3E4A66' },
};

/**
 * Faixa de identidade dos cartões/cabeçalhos (fundo CSS), para as fontes que a
 * têm: F1 (laranja) e Seleção (verde e vermelho da bandeira, 40/60).
 * `vertical` para faixas laterais.
 */
export function categoryStripe(category: Category, vertical = false): string | undefined {
  if (category === 'f1') return CATEGORIES.f1.hex;
  if (category === 'selecao') return `linear-gradient(${vertical ? '180deg' : '90deg'}, #046A38 0 40%, #DA291C 40% 100%)`;
  return undefined;
}

export const CATEGORY_ORDER: Category[] = ['tomas', 'vasco', 'benfica', 'selecao', 'f1', 'other'];

export const F1_SESSIONS: Record<F1SessionType, { label: string; short: string; minutes: number }> = {
  FP1: { label: 'Treino livre 1', short: 'TL1', minutes: 60 },
  FP2: { label: 'Treino livre 2', short: 'TL2', minutes: 60 },
  FP3: { label: 'Treino livre 3', short: 'TL3', minutes: 60 },
  SQ: { label: 'Qualificação sprint', short: 'Q. sprint', minutes: 45 },
  SPRINT: { label: 'Sprint', short: 'Sprint', minutes: 60 },
  QUALI: { label: 'Qualificação', short: 'Qualif.', minutes: 60 },
  RACE: { label: 'Corrida', short: 'Corrida', minutes: 120 },
};

export const F1_SESSION_ORDER: F1SessionType[] = ['FP1', 'FP2', 'FP3', 'SQ', 'SPRINT', 'QUALI', 'RACE'];

export const SOURCE_LABEL: Record<SourceId, string> = {
  tomas: 'Tomás',
  vasco: 'Vasco',
  benfica: 'Benfica',
  selecao: 'Seleção Nacional',
  f1: 'Fórmula 1',
  manual: 'Eventos manuais',
};

export const STATUS_LABEL = {
  scheduled: 'Confirmado',
  provisional: 'Provisório',
  postponed: 'Adiado',
  cancelled: 'Cancelado',
  finished: 'Terminado',
} as const;
