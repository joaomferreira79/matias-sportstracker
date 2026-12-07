import type { SportEvent } from '../model/types';
import { F1_SESSION_ORDER } from '../model/categories';

// País de cada GP (pela cidade do Jolpica, "Melbourne, Australia"): bandeira
// (public/brand/flags, flag-icons, MIT) e nome do GP em português para o destaque.

const COUNTRIES: Record<string, { code: string; gp: string }> = {
  australia: { code: 'au', gp: 'GP da Austrália' },
  china: { code: 'cn', gp: 'GP da China' },
  japan: { code: 'jp', gp: 'GP do Japão' },
  usa: { code: 'us', gp: 'GP dos Estados Unidos' },
  'united states': { code: 'us', gp: 'GP dos Estados Unidos' },
  canada: { code: 'ca', gp: 'GP do Canadá' },
  monaco: { code: 'mc', gp: 'GP do Mónaco' },
  spain: { code: 'es', gp: 'GP de Espanha' },
  austria: { code: 'at', gp: 'GP da Áustria' },
  uk: { code: 'gb', gp: 'GP da Grã-Bretanha' },
  belgium: { code: 'be', gp: 'GP da Bélgica' },
  hungary: { code: 'hu', gp: 'GP da Hungria' },
  netherlands: { code: 'nl', gp: 'GP dos Países Baixos' },
  italy: { code: 'it', gp: 'GP de Itália' },
  azerbaijan: { code: 'az', gp: 'GP do Azerbaijão' },
  malaysia: { code: 'my', gp: 'GP da Malásia' },
  singapore: { code: 'sg', gp: 'GP de Singapura' },
  mexico: { code: 'mx', gp: 'GP do México' },
  brazil: { code: 'br', gp: 'GP do Brasil' },
  qatar: { code: 'qa', gp: 'GP do Catar' },
  uae: { code: 'ae', gp: 'GP de Abu Dhabi' },
  bahrain: { code: 'bh', gp: 'GP do Bahrein' },
  'saudi arabia': { code: 'sa', gp: 'GP da Arábia Saudita' },
};

// GPs com nome de cidade (vários no mesmo país): o nome não vem do país.
const CITY_GP: Record<string, string> = {
  'Miami GP': 'GP de Miami',
  'Las Vegas GP': 'GP de Las Vegas',
  'Mexico City GP': 'GP da Cidade do México',
  'Barcelona GP': 'GP de Barcelona',
  'Spanish GP': 'GP de Espanha',
  'Emilia Romagna GP': 'GP da Emília-Romanha',
  'Abu Dhabi GP': 'GP de Abu Dhabi',
};

function countryOf(ev: SportEvent) {
  const c = ev.city?.split(',').pop()?.trim().toLowerCase();
  return c ? COUNTRIES[c] : undefined;
}

/** Bandeira redonda do país do GP, se conhecida. */
export function f1FlagOf(ev: SportEvent): string | undefined {
  const c = countryOf(ev);
  return c ? `/brand/flags/${c.code}.svg` : undefined;
}

/** "GP da Austrália" a partir de "Australian GP"; sem correspondência, o nome original. */
export function f1GpNamePt(gp: string, ev: SportEvent): string {
  if (/^GP\s/.test(gp)) return gp;
  if (CITY_GP[gp]) return CITY_GP[gp];
  const c = countryOf(ev);
  // Só pelo país quando o nome é o do país (evita "Bahrain GP in Malaysia" → Malásia).
  return c && !/ in /.test(gp) ? c.gp : gp;
}

/** Nome do GP em português, a partir de uma sessão ("Qualificação · Australian GP") ou do GP-pai. */
export function gpNamePt(ev: SportEvent): string | null {
  const raw = ev.kind === 'session' ? ev.title.split(' · ').slice(1).join(' · ') : ev.kind === 'gp' ? ev.title : '';
  return raw ? f1GpNamePt(raw, ev) : null;
}

export type TvItem = { type: 'event'; event: SportEvent } | { type: 'gp'; parentId: string; title: string; sessions: SportEvent[] };

/**
 * Lista "Na TV": as sessões do mesmo GP juntam-se numa só linha, na posição
 * da primeira (a próxima). Eventos já ordenados por data.
 */
export function groupTv(events: SportEvent[]): TvItem[] {
  const out: TvItem[] = [];
  const at = new Map<string, number>();
  for (const e of events) {
    if (e.kind === 'session' && e.parentId) {
      const i = at.get(e.parentId);
      if (i !== undefined) {
        (out[i] as Extract<TvItem, { type: 'gp' }>).sessions.push(e);
        continue;
      }
      at.set(e.parentId, out.length);
      out.push({ type: 'gp', parentId: e.parentId, title: gpNamePt(e) ?? e.title, sessions: [e] });
    } else out.push({ type: 'event', event: e });
  }
  // Um GP com uma só sessão na janela fica como linha normal.
  return out.map((it) => (it.type === 'gp' && it.sessions.length === 1 ? { type: 'event', event: it.sessions[0] } : it));
}

/** Sessões do mesmo fim-de-semana do GP, por ordem. */
export function gpSessions(events: SportEvent[], ev: SportEvent): SportEvent[] {
  if (!ev.parentId) return [];
  return events
    .filter((e) => e.parentId === ev.parentId && e.kind === 'session' && e.status !== 'cancelled')
    .sort((a, b) => a.start.localeCompare(b.start) || F1_SESSION_ORDER.indexOf(a.sessionType!) - F1_SESSION_ORDER.indexOf(b.sessionType!));
}
