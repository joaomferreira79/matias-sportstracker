import type { Sport, SportEvent } from '../model/types';

// Modalidades dos eventos manuais: rótulo, duração por omissão e ícone de
// traço (24×24, SVG inline). O mesmo desenho serve o avatar (React) e o pin do
// mapa (HTML), por isso fica aqui como texto. "Outro" usa o troféu, que não é
// de nenhuma modalidade em particular.

export interface SportInfo {
  value: Sport;
  label: string;
  minutes: number;
  /** Conteúdo do <svg viewBox="0 0 24 24"> (o traço vem do elemento pai). */
  glyph: string;
  /** Palavras-chave, já normalizadas (minúsculas, sem acentos). */
  words: string[];
}

const BALL = '<circle cx="12" cy="12" r="9"/><path d="m12 7 4 3-1.5 4.5h-5L8 10z"/><path d="M12 7V3.5M16 10l3.3-1.3M14.5 14.5l2 3M9.5 14.5l-2 3M8 10 4.7 8.7"/>';
export const TROPHY_GLYPH =
  '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4.5v1.5A3.5 3.5 0 0 0 7.6 11M17 6h2.5v1.5a3.5 3.5 0 0 1-3.1 3.5M12 14v3.5M8.5 21h7M9.5 17.5h5l.5 3.5h-6z"/>';

// Ordem = prioridade na detecção (MotoGP antes de F1 por causa de "GP"; F1
// antes de corrida por causa de "Corrida · GP de …").
export const SPORTS: SportInfo[] = [
  { value: 'motogp', label: 'MotoGP', minutes: 120, words: ['motogp', 'moto gp', 'superbike', 'superbikes'], glyph: '<path d="M4 22V4s1.5-1 5-1 5 2 8 2 3-1 3-1v11s-1 1-3 1-5-2-8-2-5 1-5 1"/>' },
  { value: 'f1', label: 'Fórmula 1', minutes: 120, words: ['f1', 'formula 1', 'formula um', 'grand prix', 'grande premio', 'gp'], glyph: '<path d="M5 17h14M3 13l2-6h14l2 6v4h-2.5M5.5 17H3v-4"/><circle cx="7.5" cy="17" r="1.8"/><circle cx="16.5" cy="17" r="1.8"/>' },
  { value: 'golf', label: 'Golfe', minutes: 120, words: ['golf', 'golfe'], glyph: '<path d="M9 19.2V3.5l7.5 3.2L9 9.9"/><ellipse cx="9" cy="19.2" rx="6" ry="1.8"/><circle cx="17.5" cy="16.6" r="1.4"/>' },
  { value: 'padel', label: 'Padel', minutes: 90, words: ['padel'], glyph: '<circle cx="10" cy="9.5" r="6.5"/><path d="m14.6 14.1 5.4 5.4"/><path d="M8 7.5h.01M12 7.5h.01M10 9.8h.01M8 12h.01M12 12h.01"/>' },
  { value: 'tennis', label: 'Ténis', minutes: 150, words: ['tenis', 'tennis'], glyph: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>' },
  {
    value: 'running',
    label: 'Corrida',
    minutes: 120,
    words: ['corrida', 'corridas', 'maratona', 'meia maratona', 'marathon', 'trail', 'atletismo', 'sao silvestre', 'running', 'run', 'corta mato', '10k', '5k'],
    glyph: '<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 10.5 10.5 8h4l2.5 3.5 2.5.5M14.5 8l-3 5 3.5 2.5-1 5.5M11.5 13l-1.5 3.5H6"/>',
  },
  {
    value: 'swimming',
    label: 'Natação',
    minutes: 90,
    words: ['natacao', 'nadar', 'swim', 'swimming', 'piscina'],
    glyph: '<circle cx="16.5" cy="7" r="1.8"/><path d="M4 12.5 8.5 9l3.5 2.5 2.5-1.5"/><path d="M3 16.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1M3 20.5c1.5 0 1.5-1 3-1s1.5 1 3 1 1.5-1 3-1 1.5 1 3 1 1.5-1 3-1 1.5 1 3 1"/>',
  },
  {
    value: 'cycling',
    label: 'Ciclismo',
    minutes: 300,
    words: ['ciclismo', 'btt', 'bicicleta', 'bike', 'cycling', 'volta a portugal', 'tour de france', 'giro d italia'],
    glyph: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16 9.5 9h6L18 16M9.5 9 12 16h-6M8.5 6h2.5M15.5 9l-1-3h2"/>',
  },
  { value: 'basketball', label: 'Basquetebol', minutes: 120, words: ['basquetebol', 'basquete', 'basket', 'basketball', 'nba'], glyph: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6a9 9 0 0 1 2.6 6.4 9 9 0 0 1-2.6 6.4M18.4 5.6a9 9 0 0 0-2.6 6.4 9 9 0 0 0 2.6 6.4"/>' },
  { value: 'volleyball', label: 'Voleibol', minutes: 120, words: ['voleibol', 'volei', 'volley', 'volleyball'], glyph: '<circle cx="12" cy="12" r="9"/><path d="M12 12c0-4 1.5-7 4.5-8.3M12 12c3.4 2 5.3 4.6 6.2 7M12 12c-3.4 2-6.7 2.4-9 1.2"/>' },
  { value: 'handball', label: 'Andebol', minutes: 90, words: ['andebol', 'handball'], glyph: '<circle cx="8.5" cy="4.5" r="1.8"/><path d="M8.5 8v6.5L6 21M8.5 14.5l3 6.5M8.5 9.5 4.5 12M8.5 9.5l4-2.5 2-3"/><circle cx="17.5" cy="4" r="2.2"/>' },
  { value: 'rugby', label: 'Râguebi', minutes: 110, words: ['raguebi', 'rugby', 'rugbi'], glyph: '<ellipse cx="12" cy="12" rx="9.5" ry="5.5" transform="rotate(-45 12 12)"/><path d="m9.5 14.5 5-5M10.3 12.3l1.4 1.4M12.3 10.3l1.4 1.4"/>' },
  { value: 'hockey', label: 'Hóquei', minutes: 90, words: ['hoquei', 'hockey'], glyph: '<path d="M7 3l6.5 14.5c.6 1.3 1.5 2 3 2H21"/><ellipse cx="6.5" cy="19" rx="3" ry="1.4"/>' },
  { value: 'surf', label: 'Surf', minutes: 120, words: ['surf', 'surfing', 'bodyboard'], glyph: '<path d="M4.5 19.5C7 13 12.5 6 19.5 4.5 18 11.5 11 17 4.5 19.5z"/><path d="M7.5 16.5 17 7"/>' },
  { value: 'ski', label: 'Esqui', minutes: 240, words: ['ski', 'esqui', 'snowboard'], glyph: '<path d="M4 4.5 18.2 19.6a1.5 1.5 0 0 0 2.3-.3M20 4.5 5.8 19.6a1.5 1.5 0 0 1-2.3-.3M7.5 9.5 9 8M15 8l1.5 1.5"/>' },
  { value: 'football', label: 'Futebol', minutes: 105, words: ['futebol', 'futsal', 'football', 'soccer'], glyph: BALL },
  { value: 'other', label: 'Outro', minutes: 120, words: [], glyph: TROPHY_GLYPH },
];

const BY_VALUE = new Map(SPORTS.map((s) => [s.value, s]));

export function sportInfo(s: Sport | undefined): SportInfo {
  return BY_VALUE.get(s ?? 'other') ?? BY_VALUE.get('other')!;
}

function norm(s: string): string {
  return ` ${s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/** Modalidade pelas palavras do título (PT/EN, sem acentos nem maiúsculas). */
export function detectSport(title: string): Sport | null {
  const t = norm(title);
  for (const s of SPORTS) if (s.words.some((w) => t.includes(` ${w} `))) return s.value;
  return null;
}

/**
 * Desporto no formulário: se o utilizador já tocou num chip, a escolha dele
 * fica; senão segue o título e, sem palavra-chave, fica `fallback`.
 */
export function autoSport(title: string, chosen: boolean, current: Sport, fallback: Sport = 'other'): Sport {
  return chosen ? current : (detectSport(title) ?? fallback);
}

/**
 * Desporto a mostrar. Nos eventos manuais que não tenham uma escolha explícita
 * (todos os criados antes desta versão começavam em "Futebol"), uma
 * palavra-chave do título prevalece sobre o desporto guardado.
 */
export function displaySport(ev: Pick<SportEvent, 'source' | 'sport' | 'title' | 'sportChosen'>): Sport {
  if (ev.source !== 'manual' || ev.sportChosen) return ev.sport;
  return detectSport(ev.title) ?? ev.sport;
}
