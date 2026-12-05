// Tokens do design system — a mesma linguagem do Matias Foot: tokens como
// variáveis CSS (valores em `themeCss.ts`), cartões arredondados, sombras
// suaves, etiquetas em maiúsculas estreitas e nenhum emoji como vocabulário.
//
// Armadilhas do react-native-web (herdadas e verificadas no Matias Foot):
// - uma cor só passa se for hex/rgb conhecido ou se COMEÇAR por `var(` — por
//   isso `tint()` embrulha o `color-mix()` num `var(--inexistente, …)`;
// - nunca passar um token `var(--…)` por `hexToRgb`/`mix`/`darken`: exigem hex
//   e a propriedade é descartada em silêncio.

export const BG = 'var(--ms-bg)';
export const SURFACE = 'var(--ms-surface)';
export const SURFACE_2 = 'var(--ms-surface-2)';
export const INK = 'var(--ms-ink)';
export const TEXT = 'var(--ms-text)';
export const MUTED = 'var(--ms-muted)';
export const LABEL = 'var(--ms-label)';
export const HAIRLINE = 'var(--ms-hairline)';
export const ACCENT = 'var(--ms-accent)';
export const ACCENT_INK = 'var(--ms-accent-ink)';
export const TABBAR = 'var(--ms-tabbar)';
export const BACKDROP = 'var(--ms-backdrop)';
export const WIN = 'var(--ms-win)';
export const DRAW = 'var(--ms-draw)';
export const LOSS = 'var(--ms-loss)';

export const WARN_BG = 'var(--ms-warn-bg)';
export const WARN_BORDER = 'var(--ms-warn-border)';
export const WARN_INK = 'var(--ms-warn-ink)';
export const ALERT = 'var(--ms-alert)';
export const ALERT_INK = '#2B1D00';

export const RADIUS = { sm: 8, md: 14, lg: 20, pill: 999 };
export const SPACE = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const LABEL_TEXT = {
  fontSize: 11,
  fontWeight: '800' as const,
  letterSpacing: 1.1,
  textTransform: 'uppercase' as const,
};

export function tint(color: string, pct: number): string {
  return `var(--ms-none, color-mix(in srgb, ${color} ${pct}%, transparent))`;
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${c(r1, r2)}, ${c(g1, g2)}, ${c(b1, b2)})`;
}

// Devolve SEMPRE hex: o resultado volta a passar por hexToRgb no GradientBand.
export function darken(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  const h = (x: number) => Math.max(0, Math.min(255, Math.round(x * factor))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

// Sombra via boxShadow com variável: no react-native-web, shadowColor em var()
// ignora shadowOpacity e a sombra sai opaca.
export const CARD_SHADOW = { boxShadow: 'var(--ms-card-shadow)' } as const;
