import type { Category, F1SessionType, SourceId } from './types';

export interface CategoryMeta {
  id: Category;
  label: string;
  /** Etiqueta curta (pílulas, marcadores do mapa). */
  short: string;
  /** Cor de UI — token que se adapta ao tema. */
  color: string;
  /** Cor de marca em hex, para o GradientBand (precisa de hex). */
  hex: string;
}

// Cor + texto, sempre: a cor sozinha não chega (acessibilidade e o Tomás e o
// Benfica sénior partilham o vermelho do clube).
export const CATEGORIES: Record<Category, CategoryMeta> = {
  tomas: { id: 'tomas', label: 'Tomás', short: 'TOM', color: 'var(--ms-cat-tomas)', hex: '#D0021B' },
  vasco: { id: 'vasco', label: 'Vasco', short: 'VAS', color: 'var(--ms-cat-vasco)', hex: '#00995A' },
  benfica: { id: 'benfica', label: 'Benfica', short: 'SLB', color: 'var(--ms-cat-benfica)', hex: '#8E0F1C' },
  f1: { id: 'f1', label: 'Fórmula 1', short: 'F1', color: 'var(--ms-cat-f1)', hex: '#E8410C' },
  other: { id: 'other', label: 'Outros', short: 'OUT', color: 'var(--ms-cat-other)', hex: '#5B6B8C' },
};

export const CATEGORY_ORDER: Category[] = ['tomas', 'vasco', 'benfica', 'f1', 'other'];

export const F1_SESSIONS: Record<F1SessionType, { label: string; short: string; minutes: number }> = {
  FP1: { label: 'Treino Livre 1', short: 'TL1', minutes: 60 },
  FP2: { label: 'Treino Livre 2', short: 'TL2', minutes: 60 },
  FP3: { label: 'Treino Livre 3', short: 'TL3', minutes: 60 },
  SQ: { label: 'Qualificação Sprint', short: 'QS', minutes: 45 },
  SPRINT: { label: 'Corrida Sprint', short: 'SPR', minutes: 60 },
  QUALI: { label: 'Qualificação', short: 'QUA', minutes: 60 },
  RACE: { label: 'Grande Prémio', short: 'GP', minutes: 120 },
};

export const F1_SESSION_ORDER: F1SessionType[] = ['FP1', 'FP2', 'FP3', 'SQ', 'SPRINT', 'QUALI', 'RACE'];

export const SOURCE_LABEL: Record<SourceId, string> = {
  tomas: 'Tomás',
  vasco: 'Vasco',
  benfica: 'Benfica',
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
