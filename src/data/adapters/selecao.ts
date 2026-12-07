import type { SportEvent } from '../../model/types';
import { dateKeyInTz, zonedToUtc } from '../../utils/time';
import { icsDateTimeToIso, parseIcs, parseSummary, type IcsEvent } from './benfica';
import { canonicalVenueName, resolveLocation } from '../venues';
import { countryPt } from '../nations';

// Seleção Nacional (equipa A masculina) via feed iCalendar público do fixtur.es
// (`pt.ics`), através da função `api/selecao.js` (sem CORS na origem; anota a
// competição de cada jogo). Os recintos só vêm no feed nas fases finais; sem
// recinto conhecido em venues.json, o jogo fica sem coordenadas.

const TZ = 'Europe/Lisbon';
const MATCH_MINUTES = 110;
const TEAM = 'Portugal';

export const SELECAO_FEED_PATH = '/api/selecao';

export { countryPt };

const COMP_CODE: Record<string, string> = {
  'Liga das Nações': 'NATIONS',
  'Qualificação Mundial': 'WCQ',
  'Mundial 2026': 'WC',
  Particular: 'FRIENDLY',
};

/** O feed repete alguns jogos (UID diferentes); fica o que tem resultado, ou o mais recente. */
export function dedupeMatches(items: IcsEvent[]): IcsEvent[] {
  const best = new Map<string, IcsEvent>();
  for (const it of items) {
    const p = parseSummary(it.summary);
    if (!p) continue;
    const iso = it.dtstartIsDate ? it.dtstart.slice(0, 8) : icsDateTimeToIso(it.dtstart);
    if (!iso) continue;
    const day = it.dtstartIsDate ? iso : dateKeyInTz(new Date(iso), TZ);
    const key = `${p.home}|${p.away}|${day}`;
    const cur = best.get(key);
    if (!cur) {
      best.set(key, it);
      continue;
    }
    const cp = parseSummary(cur.summary)!;
    const better = !!p.score !== !!cp.score ? !!p.score : (it.lastModified ?? '') > (cur.lastModified ?? '');
    if (better) best.set(key, { ...it, competition: it.competition ?? cur.competition });
    else if (!cur.competition && it.competition) best.set(key, { ...cur, competition: it.competition });
  }
  return [...best.values()];
}

export function selecaoToEvents(items: IcsEvent[], syncedAt: string, now: Date = new Date()): SportEvent[] {
  const since = now.getTime() - 200 * 86400000;
  const out: SportEvent[] = [];
  for (const it of dedupeMatches(items)) {
    const p = parseSummary(it.summary);
    if (!p) continue;
    const timed = !it.dtstartIsDate;
    let startIso: string;
    let localDate: string | undefined;
    if (timed) {
      const iso = icsDateTimeToIso(it.dtstart);
      if (!iso) continue;
      startIso = iso;
    } else {
      const d = it.dtstart.slice(0, 8);
      localDate = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      startIso = zonedToUtc(localDate, '00:00', TZ).toISOString();
    }
    const startMs = Date.parse(startIso);
    if (startMs < since) continue;
    const isHome = p.home === TEAM;
    if (!isHome && p.away !== TEAM) continue;
    const home = countryPt(p.home);
    const away = countryPt(p.away);
    const competition = it.competition ?? (/friendl/i.test(p.tag) ? 'Particular' : 'Jogo oficial');
    const cancelled = p.cancelled || it.status === 'CANCELLED';
    const status = cancelled ? 'cancelled' : p.postponed ? 'postponed' : p.score ? 'finished' : timed ? 'scheduled' : 'provisional';
    const loc = resolveLocation({ venueName: it.location, level: 'senior' });
    // O feed só dá o nome curto ("NRG"): mostra-se o nome curado do recinto.
    if (loc.locationPrecision === 'venue') loc.venue = canonicalVenueName(it.location) ?? loc.venue;
    out.push({
      id: `selecao:${it.uid}`,
      source: 'selecao',
      externalId: it.uid,
      sport: 'football',
      category: 'selecao',
      kind: 'match',
      competition,
      competitionCode: COMP_CODE[competition] ?? 'OFICIAL',
      title: `${home} – ${away}`,
      start: startIso,
      end: timed ? (it.dtend && icsDateTimeToIso(it.dtend)) || new Date(startMs + MATCH_MINUTES * 60000).toISOString() : undefined,
      timezone: TZ,
      timeTbc: !timed || undefined,
      localDate,
      ...loc,
      participants: [
        { name: home, role: 'home' },
        { name: away, role: 'away' },
      ],
      homeAway: isHome ? 'home' : 'away',
      team: 'Portugal',
      opponent: isHome ? away : home,
      status,
      result: p.score,
      sourceName: 'fixtur.es (iCalendar)',
      sourceUrl: 'https://fixtur.es/pt/team/pt',
      lastSync: syncedAt,
    });
  }
  return out;
}

export async function fetchSelecao(signal?: AbortSignal): Promise<{ events: SportEvent[] }> {
  const res = await fetch(SELECAO_FEED_PATH, { signal });
  if (!res.ok) throw new Error(`Feed da Seleção indisponível (HTTP ${res.status})`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Resposta do feed da Seleção inválida');
  return { events: selecaoToEvents(parseIcs(text), new Date().toISOString()) };
}
