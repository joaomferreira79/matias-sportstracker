import type { SportEvent } from '../../model/types';
import { zonedToUtc } from '../../utils/time';
import { normName, resolveLocation } from '../venues';
import { displayTeam } from '../teamNames';

// Benfica sénior via feed iCalendar público do fixtur.es (Liga, Taça de
// Portugal, Taça da Liga, Supertaça e UEFA). O feed não tem CORS, por isso
// passa pela função serverless `api/benfica.js` (mesma origem, cache 6h).
// Jogos ainda sem hora marcada vêm só com data → PROVISÓRIO.

const TZ = 'Europe/Lisbon';
const MATCH_MINUTES = 110;
const TEAM = 'Benfica';

export const BENFICA_FEED_PATH = '/api/benfica';

export interface IcsEvent {
  uid: string;
  summary: string;
  dtstart: string;
  dtstartIsDate: boolean;
  dtend?: string;
  location?: string;
  status?: string;
  lastModified?: string;
  /** Anotação do nosso proxy (`api/selecao.js`): nome da competição. */
  competition?: string;
}

function unescapeText(s: string): string {
  return s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim();
}

/** Parser mínimo de iCalendar (RFC 5545): desdobra linhas e lê os VEVENT. */
export function parseIcs(text: string): IcsEvent[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  const out: IcsEvent[] = [];
  let cur: Partial<IcsEvent> | null = null;
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      cur = {};
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur?.uid && cur.dtstart && cur.summary != null) out.push(cur as IcsEvent);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const [name, ...params] = line.slice(0, idx).split(';');
    const value = line.slice(idx + 1);
    switch (name.toUpperCase()) {
      case 'UID':
        cur.uid = value.trim();
        break;
      case 'SUMMARY':
        cur.summary = unescapeText(value);
        break;
      case 'DTSTART':
        cur.dtstart = value.trim();
        cur.dtstartIsDate = params.some((p) => /VALUE=DATE$/i.test(p)) || /^\d{8}$/.test(value.trim());
        break;
      case 'DTEND':
        cur.dtend = value.trim();
        break;
      case 'LOCATION':
        cur.location = unescapeText(value) || undefined;
        break;
      case 'STATUS':
        cur.status = value.trim().toUpperCase();
        break;
      case 'LAST-MODIFIED':
        cur.lastModified = value.trim();
        break;
      case 'X-MS-COMPETITION':
        cur.competition = unescapeText(value) || undefined;
        break;
    }
  }
  return out;
}

/** "20261205T153000Z" → ISO; "20261205" → "2026-12-05". */
export function icsDateTimeToIso(v: string): string | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, z] = m;
  if (z) return `${y}-${mo}-${d}T${h}:${mi}:${s}.000Z`;
  // Hora "flutuante" — interpretada em Lisboa.
  return zonedToUtc(`${y}-${mo}-${d}`, `${h}:${mi}`, TZ).toISOString();
}

export const BENFICA_COMPETITIONS: Record<string, { name: string; code: string }> = {
  '': { name: 'Liga Portugal', code: 'LIGA' },
  TdP: { name: 'Taça de Portugal', code: 'TDP' },
  TdL: { name: 'Taça da Liga', code: 'TDL' },
  SC: { name: 'Supertaça', code: 'SUPERTACA' },
  CL: { name: 'Liga dos Campeões', code: 'UEFA' },
  EL: { name: 'Liga Europa', code: 'UEFA' },
  ECL: { name: 'Liga Conferência', code: 'UEFA' },
};

export interface ParsedSummary {
  home: string;
  away: string;
  tag: string;
  score?: string;
  postponed: boolean;
  cancelled: boolean;
}

export function parseSummary(summary: string): ParsedSummary | null {
  let s = summary.replace(/^[^\p{L}\p{N}]+/u, '').trim();
  let postponed = false;
  let cancelled = false;
  const flag = s.match(/^(postponed|adiado|cancell?ed|cancelado)\s*:\s*/i);
  if (flag) {
    if (/^(postponed|adiado)/i.test(flag[1])) postponed = true;
    else cancelled = true;
    s = s.slice(flag[0].length);
  }
  const scoreM = s.match(/\s*\((\d+\s*-\s*\d+)[^)]*\)\s*$/);
  const score = scoreM ? scoreM[1].replace(/\s/g, '') : undefined;
  if (scoreM) s = s.slice(0, scoreM.index).trim();
  const tagM = s.match(/\s*\[([A-Za-z]+)\]\s*$/);
  const tag = tagM ? tagM[1] : '';
  if (tagM) s = s.slice(0, tagM.index).trim();
  const parts = s.split(' - ');
  if (parts.length < 2) return null;
  return { home: parts[0].trim(), away: parts.slice(1).join(' - ').trim(), tag, score, postponed, cancelled };
}

export function icsToEvents(items: IcsEvent[], syncedAt: string, now: Date = new Date()): SportEvent[] {
  // O feed traz épocas desde 2019; guardamos a época corrente e o futuro.
  const since = now.getTime() - 200 * 86400000;
  const out: SportEvent[] = [];
  for (const it of items) {
    const p = parseSummary(it.summary);
    if (!p) continue;
    let startIso: string;
    let localDate: string;
    let timed = !it.dtstartIsDate;
    if (timed) {
      const iso = icsDateTimeToIso(it.dtstart);
      if (!iso) continue;
      startIso = iso;
      localDate = '';
    } else {
      const d = it.dtstart.slice(0, 8);
      localDate = `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
      startIso = zonedToUtc(localDate, '00:00', TZ).toISOString();
    }
    const startMs = Date.parse(startIso);
    if (startMs < since) continue;
    const endIso = timed
      ? (it.dtend && icsDateTimeToIso(it.dtend)) || new Date(startMs + MATCH_MINUTES * 60000).toISOString()
      : undefined;
    const comp = BENFICA_COMPETITIONS[p.tag] ?? { name: p.tag, code: p.tag.toUpperCase() };
    const home = normName(p.home) === normName(TEAM) || normName(p.home).startsWith('benfica');
    const loc = resolveLocation({ venueName: it.location, homeTeam: p.home, level: 'senior' });
    // Nome de apresentação (acentos, nomes em português); o local usa o nome do feed.
    const homeName = displayTeam(p.home);
    const awayName = displayTeam(p.away);
    const cancelled = p.cancelled || it.status === 'CANCELLED';
    const status = cancelled
      ? 'cancelled'
      : p.postponed
        ? 'postponed'
        : p.score
          ? 'finished'
          : timed
            ? 'scheduled'
            : 'provisional';
    out.push({
      id: `benfica:${it.uid}`,
      source: 'benfica',
      externalId: it.uid,
      sport: 'football',
      category: 'benfica',
      kind: 'match',
      competition: comp.name,
      competitionCode: comp.code,
      title: `${homeName} – ${awayName}`,
      start: startIso,
      end: endIso,
      timezone: TZ,
      timeTbc: !timed || undefined,
      localDate: localDate || undefined,
      ...loc,
      participants: [
        { name: homeName, role: 'home' },
        { name: awayName, role: 'away' },
      ],
      homeAway: home ? 'home' : 'away',
      team: 'Benfica',
      opponent: home ? awayName : homeName,
      status,
      result: p.score,
      sourceName: 'fixtur.es (iCalendar)',
      sourceUrl: 'https://fixtur.es',
      lastSync: syncedAt,
    });
  }
  return out;
}

export async function fetchBenfica(signal?: AbortSignal): Promise<{ events: SportEvent[] }> {
  const res = await fetch(BENFICA_FEED_PATH, { signal });
  if (!res.ok) throw new Error(`Feed do Benfica indisponível (HTTP ${res.status})`);
  const text = await res.text();
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('Resposta do feed do Benfica inválida');
  return { events: icsToEvents(parseIcs(text), new Date().toISOString()) };
}
