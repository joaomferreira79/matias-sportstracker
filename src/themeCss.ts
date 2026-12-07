import { Platform } from 'react-native';

// Valores concretos dos tokens de `theme.ts`. A família visual vem do Matias
// Foot (mesma neutralidade, mesmos estados), com prefixo próprio `--ms-*` e um
// acento azul-índigo que dá ao Matias Sports identidade própria. Vivem em CSS
// porque os `StyleSheet.create` correm no import do módulo: trocar de tema é
// só mudar `data-theme` no <html>.

const LIGHT: Record<string, string> = {
  '--ms-bg': '#F2F4F7',
  '--ms-surface': '#FFFFFF',
  '--ms-surface-2': '#F7F8FA',
  '--ms-ink': '#0B0D10',
  '--ms-text': '#344054',
  '--ms-muted': '#667085',
  '--ms-label': '#98A2B3',
  '--ms-hairline': '#EAECF0',
  '--ms-accent': '#3451D1',
  '--ms-accent-ink': '#FFFFFF',
  '--ms-win': '#12B76A',
  '--ms-draw': '#F5A524',
  '--ms-loss': '#F04438',
  '--ms-warn-bg': '#FFF8E1',
  '--ms-warn-border': '#FFE082',
  '--ms-warn-ink': '#7D5A00',
  '--ms-alert': '#D92D20',
  '--ms-shadow': '#101828',
  '--ms-card-shadow': '0 1px 2px rgba(16,24,40,0.05), 0 6px 18px rgba(16,24,40,0.06)',
  '--ms-tabbar': 'rgba(255,255,255,0.94)',
  '--ms-backdrop': 'rgba(11,13,16,0.45)',
  // Categorias: cor de clube/marca, ajustada para contraste em cada tema.
  '--ms-cat-tomas': '#CC0000',
  '--ms-cat-vasco': '#008A4A',
  '--ms-cat-benfica': '#8E0F1C',
  '--ms-cat-selecao': '#1C5296',
  '--ms-hero-bg': 'linear-gradient(160deg, #0B1A2E 0%, #1556D6 62%, #12B5A8 120%)',
  '--ms-cat-f1': '#E8410C',
  '--ms-cat-other': '#5B6B8C',
};

// O escuro não é o claro invertido: as superfícies sobem de luminosidade com a
// elevação e as cores saturadas são aclaradas (mesma regra do Matias Foot).
const DARK: Record<string, string> = {
  '--ms-bg': '#12151A',
  '--ms-surface': '#1B1F26',
  '--ms-surface-2': '#232831',
  '--ms-ink': '#F5F7FA',
  '--ms-text': '#C7CDD6',
  '--ms-muted': '#8D96A3',
  '--ms-label': '#6E7784',
  '--ms-hairline': '#2A2F38',
  '--ms-accent': '#8EA2FF',
  '--ms-accent-ink': '#0B0D10',
  '--ms-win': '#3DDC97',
  '--ms-draw': '#F0B429',
  '--ms-loss': '#FF6B5E',
  '--ms-warn-bg': '#2B2410',
  '--ms-warn-border': '#5C4A12',
  '--ms-warn-ink': '#F5C77E',
  '--ms-alert': '#FF6B5E',
  '--ms-shadow': '#000000',
  '--ms-card-shadow': '0 1px 2px rgba(0,0,0,0.3)',
  '--ms-tabbar': 'rgba(27,31,38,0.94)',
  '--ms-backdrop': 'rgba(0,0,0,0.6)',
  '--ms-cat-tomas': '#FF5A5F',
  '--ms-cat-vasco': '#2FD08A',
  '--ms-cat-benfica': '#E0606C',
  '--ms-cat-selecao': '#7FB2F0',
  '--ms-hero-bg': 'linear-gradient(160deg, #0B1A2E 0%, #0F2A5C 60%, #1556D6 125%)',
  '--ms-cat-f1': '#FF7A45',
  '--ms-cat-other': '#9AA8C7',
};

export type ThemeMode = 'light' | 'dark' | 'auto';

const STORAGE_KEY = 'ms_theme_mode_v1';
const STYLE_ID = 'ms-theme-vars';

function block(selector: string, vars: Record<string, string>) {
  return `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')}}`;
}

export function installThemeCss() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  el.textContent = [
    block(':root', LIGHT),
    `@media (prefers-color-scheme: dark){${block(':root:not([data-theme="light"])', DARK)}}`,
    block('[data-theme="dark"]', DARK),
    block('[data-theme="light"]', LIGHT),
    'html,body,#root{background-color:var(--ms-bg);}',
    'html{-webkit-tap-highlight-color:transparent;-webkit-text-size-adjust:100%;}',
    'body{overscroll-behavior-y:none;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;}',
    // Marcadores do mapa (DOM puro, fora do react-native-web).
    '.ms-marker{display:flex;align-items:center;justify-content:center;border-radius:999px;border:2px solid var(--ms-surface);box-shadow:0 2px 8px rgba(0,0,0,.25);color:#fff;font:800 10px/1 -apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:0;padding:0;margin:0;overflow:hidden;white-space:nowrap;box-sizing:border-box;cursor:pointer;}',
    // Marcador individual: avatar/emblema num círculo com anel da cor da fonte e ponteiro.
    '.ms-pin{width:40px;height:48px;cursor:pointer;padding:0;margin:0;border:0;background:none;filter:drop-shadow(0 3px 6px rgba(0,0,0,.35));}',
    '.ms-pin .ms-pin-c{position:absolute;left:0;top:0;width:40px;height:40px;border-radius:999px;border:3px solid var(--pin);background:var(--pin-bg,#fff) center/cover no-repeat;box-sizing:border-box;display:flex;align-items:center;justify-content:center;color:#fff;font:900 italic 13px/1 -apple-system,BlinkMacSystemFont,sans-serif;}',
    '.ms-pin .ms-pin-c.crest{background-size:72%;}',
    '.ms-pin::after{content:"";position:absolute;left:14px;top:36px;border:6px solid transparent;border-top:9px solid var(--pin);}',
    '.ms-pin.sel .ms-pin-c{box-shadow:0 0 0 3px var(--ms-surface),0 0 0 5px var(--pin);}',
    '.ms-pin .ms-pin-n{position:absolute;right:-6px;top:-4px;min-width:18px;height:18px;padding:0 4px;border-radius:999px;background:var(--ms-ink);color:var(--ms-bg);font:800 10px/18px -apple-system,BlinkMacSystemFont,sans-serif;text-align:center;box-sizing:border-box;}',
    '.maplibregl-ctrl-attrib{font-size:10px;}',
    '.ms-pin.sm{width:30px;height:36px;}',
    '.ms-pin.sm .ms-pin-c{width:30px;height:30px;border-width:2px;font-size:10px;}',
    '.ms-pin.sm::after{left:10px;top:27px;border-width:5px;border-top-width:7px;}',
    '.ms-home{width:28px;height:28px;border-radius:999px;background:var(--ms-ink);border:3px solid var(--ms-surface);box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.35);}',
    '.ms-home svg{width:14px;height:14px;}',
  ].join('\n');
}

export function applyThemeMode(mode: ThemeMode) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (mode === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isDarkActive(mode) ? DARK['--ms-bg'] : LIGHT['--ms-bg']);
}

/** Leitura síncrona: o tema fica aplicado antes da primeira pintura. */
export function readThemeMode(): ThemeMode {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return 'auto';
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'light' || v === 'dark' || v === 'auto') return v;
  } catch {
    // Sem armazenamento (modo privado): "auto" é o default correcto.
  }
  return 'auto';
}

export function saveThemeMode(mode: ThemeMode) {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // O tema já está aplicado; só não persiste.
  }
}

export function isDarkActive(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
