import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, dateKeyInTz, formatDayDetail, startOfWeek, timeInTz, weekendRange, zonedToUtc } from '../src/utils/time';
import { fetchF1, raceToEvents, SPORTSTIMES_NAME, type JRace, type STRace } from '../src/data/adapters/f1';
import { f1CityPt, f1FlagOf, gpNamePt } from '../src/utils/f1';
import { icsToEvents, parseIcs, parseSummary } from '../src/data/adapters/benfica';
import { dropExcludedCompetitions, isExcludedCompetition, mfGameToEvent, MF_FALLBACK_PLAYERS } from '../src/data/adapters/matiasFoot';
import { countryPt, selecaoToEvents } from '../src/data/adapters/selecao';
import { createRequire } from 'node:module';
import { displayTeam } from '../src/data/teamNames';
import { nationFlag } from '../src/data/nations';
import { findConflicts } from '../src/utils/conflicts';
import { findDuplicates, mergeSourceEvents } from '../src/utils/sync';
import { groupByDay, selectEvents } from '../src/utils/select';
import { CATEGORY_ORDER, F1_SESSION_ORDER } from '../src/model/categories';
import type { SportEvent } from '../src/model/types';
import { competitionShort, isHiddenEvent } from '../src/utils/events';
import { autoSport, detectSport, displaySport } from '../src/utils/sports';
import { __crests, crestKeys, crestSrc, teamInitials } from '../src/data/crests';

const LIS = 'Europe/Lisbon';

describe('fusos horários', () => {
  it('converte hora de Lisboa para UTC no Inverno e no Verão', () => {
    expect(zonedToUtc('2026-01-15', '20:00', LIS).toISOString()).toBe('2026-01-15T20:00:00.000Z');
    expect(zonedToUtc('2026-07-15', '20:00', LIS).toISOString()).toBe('2026-07-15T19:00:00.000Z');
  });

  it('trata os dias de mudança de hora', () => {
    expect(zonedToUtc('2026-03-29', '03:00', LIS).toISOString()).toBe('2026-03-29T02:00:00.000Z');
    expect(zonedToUtc('2026-03-28', '23:00', LIS).toISOString()).toBe('2026-03-28T23:00:00.000Z');
    expect(zonedToUtc('2026-10-25', '12:00', LIS).toISOString()).toBe('2026-10-25T12:00:00.000Z');
  });

  it('mostra em hora de Lisboa corridas de Melbourne e Las Vegas (muda de dia)', () => {
    const mel = new Date('2026-03-08T04:00:00Z');
    expect(dateKeyInTz(mel, LIS)).toBe('2026-03-08');
    expect(timeInTz(mel, LIS)).toBe('04:00');
    expect(timeInTz(mel, 'Australia/Melbourne')).toBe('15:00');
    const vegas = new Date('2026-11-22T04:00:00Z');
    expect(dateKeyInTz(vegas, 'America/Los_Angeles')).toBe('2026-11-21');
    expect(dateKeyInTz(vegas, LIS)).toBe('2026-11-22');
  });

  it('calcula semana (seg-dom) e fim-de-semana', () => {
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30');
    expect(weekendRange('2026-12-02')).toEqual({ start: '2026-12-05', end: '2026-12-06' });
    expect(weekendRange('2026-12-06')).toEqual({ start: '2026-12-05', end: '2026-12-06' });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('subtítulo da data no detalhe não repete o título', () => {
    expect(formatDayDetail('2026-12-09', '2026-12-07')).toBeUndefined();
    expect(formatDayDetail('2027-03-27', '2026-12-07')).toBe('2027');
    expect(formatDayDetail('2026-06-17', '2026-06-01', '2026-06-16')).toBe('Terça, 16 de Junho no local do evento');
  });
});

const SPRINT_RACE: JRace = {
  season: '2026',
  round: '2',
  raceName: 'Chinese Grand Prix',
  Circuit: { circuitId: 'shanghai', circuitName: 'Shanghai International Circuit', Location: { lat: '31.3389', long: '121.22', locality: 'Shanghai', country: 'China' } },
  date: '2026-03-15',
  time: '07:00:00Z',
  FirstPractice: { date: '2026-03-13', time: '03:30:00Z' },
  SprintQualifying: { date: '2026-03-13', time: '07:30:00Z' },
  Sprint: { date: '2026-03-14', time: '03:00:00Z' },
  Qualifying: { date: '2026-03-14', time: '07:00:00Z' },
};

const STANDARD_RACE: JRace = {
  season: '2026',
  round: '23',
  raceName: 'Abu Dhabi Grand Prix',
  Circuit: { circuitId: 'yas_marina', circuitName: 'Yas Marina Circuit', Location: { lat: '24.4672', long: '54.6031', locality: 'Abu Dhabi', country: 'UAE' } },
  date: '2026-12-06',
  time: '13:00:00Z',
  FirstPractice: { date: '2026-12-04', time: '09:30:00Z' },
  SecondPractice: { date: '2026-12-04', time: '13:00:00Z' },
  ThirdPractice: { date: '2026-12-05', time: '10:30:00Z' },
  Qualifying: { date: '2026-12-05', time: '14:00:00Z' },
};

const ALL_FILTERS = { categories: CATEGORY_ORDER, hiddenCompetitions: [], sessionTypes: F1_SESSION_ORDER };

describe('Fórmula 1', () => {
  const now = new Date('2026-01-01T00:00:00Z');

  it('fim-de-semana sprint: GP-pai + 5 sessões, sem TL2/TL3', () => {
    const evs = raceToEvents(SPRINT_RACE, now.toISOString(), now);
    const gp = evs.find((e) => e.kind === 'gp')!;
    expect(gp.id).toBe('f1:2026-2');
    expect(gp.sprintWeekend).toBe(true);
    expect(evs.filter((e) => e.kind === 'session').map((e) => e.sessionType)).toEqual(['FP1', 'SQ', 'SPRINT', 'QUALI', 'RACE']);
    expect(evs.every((e) => e.lat === 31.3389 && e.lon === 121.22)).toBe(true);
    expect(evs.filter((e) => e.kind === 'session').every((e) => e.parentId === 'f1:2026-2')).toBe(true);
  });

  it('fim-de-semana normal: TL1-3, qualificação e corrida; ids estáveis', () => {
    const evs = raceToEvents(STANDARD_RACE, now.toISOString(), now);
    expect(evs.filter((e) => e.kind === 'session').map((e) => e.sessionType)).toEqual(['FP1', 'FP2', 'FP3', 'QUALI', 'RACE']);
    expect(evs.find((e) => e.kind === 'gp')!.sprintWeekend).toBe(false);
    expect(evs.map((e) => e.id)).toEqual(raceToEvents(STANDARD_RACE, now.toISOString(), now).map((e) => e.id));
    const race = evs.find((e) => e.sessionType === 'RACE')!;
    expect(timeInTz(new Date(race.start), LIS)).toBe('13:00');
    expect(timeInTz(new Date(race.start), race.timezone)).toBe('17:00');
  });

  it('agrupa as sessões do mesmo GP por dia', () => {
    const evs = raceToEvents(STANDARD_RACE, now.toISOString(), now);
    const groups = groupByDay(selectEvents(evs, ALL_FILTERS, null, LIS), LIS);
    expect(groups.map((g) => g.day)).toEqual(['2026-12-04', '2026-12-05', '2026-12-06']);
    const fri = groups[0].items[0];
    expect(fri.type).toBe('gp');
    if (fri.type === 'gp') expect(fri.sessions.map((s) => s.sessionType)).toEqual(['FP1', 'FP2']);
  });

  it('filtra por tipo de sessão', () => {
    const evs = raceToEvents(STANDARD_RACE, now.toISOString(), now);
    const sel = selectEvents(evs, { ...ALL_FILTERS, sessionTypes: ['QUALI', 'RACE'] }, null, LIS);
    expect(sel.map((e) => e.sessionType)).toEqual(['QUALI', 'RACE']);
  });
});

describe('Fórmula 1 — época seguinte pela sportstimes', () => {
  const dec = new Date('2026-12-07T12:00:00Z');
  const PORTUGAL: STRace = {
    name: 'Portuguese', location: 'Portimao', latitude: 37.227, longitude: -8.6267, round: 9, slug: 'portuguese-grand-prix', tbc: true,
    sessions: { fp1: '2027-06-18T10:30:00Z', fp2: '2027-06-18T14:00:00Z', fp3: '2027-06-19T11:00:00Z', qualifying: '2027-06-19T14:00:00Z', gp: '2027-06-20T14:00:00Z' },
  };
  const json = (body: unknown) => ({ ok: true, status: 200, json: async () => body }) as Response;
  const stub = (jolpica2027: JRace[]) => {
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      urls.push(url);
      if (url.includes('/2026/races')) return json({ MRData: { RaceTable: { Races: [STANDARD_RACE] } } });
      if (url.includes('/2027/races')) return json({ MRData: { RaceTable: { Races: jolpica2027 } } });
      if (url.endsWith('/2027.json')) return json({ races: [PORTUGAL] });
      return { ok: false, status: 404 } as Response;
    });
    return urls;
  };
  afterEach(() => vi.unstubAllGlobals());

  it('sem 2027 na Jolpica: mesmos ids/tipos, país e horas provisórias', async () => {
    const urls = stub([]);
    const { events } = await fetchF1(undefined, dec);
    expect(urls.some((u) => u.endsWith('/2027.json'))).toBe(true);
    const pt = events.filter((e) => e.id.startsWith('f1:2027-9'));
    expect(pt.map((e) => e.externalId)).toEqual(['2027-9', '2027-9-FP1', '2027-9-FP2', '2027-9-FP3', '2027-9-QUALI', '2027-9-RACE']);
    const race = pt.find((e) => e.sessionType === 'RACE')!;
    expect(race.id).toBe('f1:2027-9:RACE');
    expect(race.start).toBe('2027-06-20T14:00:00.000Z');
    expect(race.status).toBe('provisional');
    expect(race.timeTbc).toBeUndefined();
    expect(race.sourceName).toBe(SPORTSTIMES_NAME);
    expect(gpNamePt(race)).toBe('GP de Portugal');
    expect(f1FlagOf(race)).toBe('/brand/flags/pt.svg');
    expect(f1CityPt(race)).toBe('Portimão, Portugal');
    expect(pt[0].kind).toBe('gp');
    expect(pt[0].status).toBe('provisional');
  });

  it('a Jolpica tem prioridade quando já tem a época', async () => {
    const urls = stub([{ ...STANDARD_RACE, season: '2027', round: '9' }]);
    const { events } = await fetchF1(undefined, dec);
    expect(urls.some((u) => u.includes('sportstimes'))).toBe(false);
    expect(events.find((e) => e.id === 'f1:2027-9:RACE')!.sourceName).toBe('Jolpica-F1');
  });
});

describe('competição nas linhas', () => {
  it('forma curta por fonte; nada na F1, sem competição ou genérica', () => {
    expect(competitionShort({ source: 'benfica', category: 'benfica', competition: 'Liga Portugal', competitionCode: 'LIGA' })).toBe('Liga');
    expect(competitionShort({ source: 'benfica', category: 'benfica', competition: 'Taça da Liga', competitionCode: 'TDL' })).toBe('Taça da Liga');
    expect(competitionShort({ source: 'selecao', category: 'selecao', competition: 'Mundial 2026', competitionCode: 'WC' })).toBe('Mundial');
    expect(competitionShort({ source: 'selecao', category: 'selecao', competition: 'Jogo oficial', competitionCode: 'OFICIAL' })).toBeNull();
    expect(competitionShort({ source: 'tomas', category: 'tomas', competition: 'UEFA Youth League', competitionCode: 'Youth League' })).toBe('Youth League');
    expect(competitionShort({ source: 'vasco', category: 'vasco', competition: 'II Div. Sub17 - I Fase Série C' })).toBe('II Div. Sub17');
    expect(competitionShort({ source: 'f1', category: 'f1', competition: 'Fórmula 1 2027', competitionCode: 'F1' })).toBeNull();
    expect(competitionShort({ source: 'manual', category: 'other' })).toBeNull();
  });
});

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:abc@x',
  'SUMMARY:CD Nacional - Benfica',
  'DTSTART:20261205T153000Z',
  'DTEND:20261205T171500Z',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:def@x',
  'SUMMARY:Benfica - CD Tondela [TdP]',
  'DTSTART;VALUE=DATE:20270124',
  'LOCATION:Estádio da Luz',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:ghi@x',
  'SUMMARY:N.E.C. - Benfica [EL]',
  'DTSTART:20270121T174500Z',
  'LOCATION:Goffertstadion\\, Stadionplein 1\\, Nij',
  ' megen',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:jkl@x',
  'SUMMARY:⚠️ Postponed: Benfica - FC Porto [TdP]',
  'DTSTART:20261220T150000Z',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('Benfica (iCalendar)', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const evs = icsToEvents(parseIcs(ICS), now.toISOString(), now);
  const by = (uid: string) => evs.find((e) => e.id === `benfica:${uid}`)!;

  it('lê jogo com hora e resolve o estádio do visitado (aproximado)', () => {
    const e = by('abc@x');
    expect(e.status).toBe('scheduled');
    expect(e.homeAway).toBe('away');
    expect(e.competitionCode).toBe('LIGA');
    expect(e.venue).toBe('Estádio da Madeira');
    expect(e.locationPrecision).toBe('club');
  });

  it('jogo só com data fica PROVISÓRIO e no dia certo', () => {
    const e = by('def@x');
    expect(e.status).toBe('provisional');
    expect(e.timeTbc).toBe(true);
    expect(e.localDate).toBe('2027-01-24');
    expect(e.competitionCode).toBe('TDP');
    expect(e.locationPrecision).toBe('venue');
  });

  it('desdobra linhas e lê LOCATION com vírgulas escapadas', () => {
    const e = by('ghi@x');
    expect(e.venue).toBe('Goffertstadion, Stadionplein 1, Nijmegen');
    expect(e.lat).toBeCloseTo(51.8, 0);
    expect(e.competitionCode).toBe('UEFA');
  });

  it('marca adiados e lê resultados', () => {
    expect(by('jkl@x').status).toBe('postponed');
    expect(parseSummary('Benfica - Celtic [EL] (4-1)')).toMatchObject({ home: 'Benfica', away: 'Celtic', tag: 'EL', score: '4-1' });
  });
});

describe('Matias Foot', () => {
  const tomas = MF_FALLBACK_PLAYERS[0];
  const comp = tomas.competitions[0];

  it('dá ids estáveis e distintos a jogos futuros sem id e mantém-nos escondidos quando chega o id real', () => {
    const base = { time: '11:00', isTeamGame: true, isFuture: true, score: null, venue: null };
    const g1 = { ...base, id: null, date: '2026-09-12', homeTeam: 'Benfica', awayTeam: 'Sporting' };
    const g2 = { ...base, id: null, date: '2026-09-19', homeTeam: 'Porto', awayTeam: 'Benfica' };
    const a = mfGameToEvent(g1, tomas, comp, 'x');
    const b = mfGameToEvent(g2, tomas, comp, 'x');
    expect(a.id).not.toContain('null');
    expect(a.id).not.toBe(b.id);
    expect(a.id).toBe('mf:tomas:2026-09-12:benfica-v-sporting');
    // Estável entre sincronizações e independente da competição em que aparece.
    expect(mfGameToEvent({ ...g1 }, tomas, tomas.competitions[1], 'y').id).toBe(a.id);
    expect(a.externalId).toBeUndefined();

    // A MF passa a dar o id do zerozero: usa-o e guarda a chave antiga como alias.
    const real = mfGameToEvent({ ...g1, id: '9876543' }, tomas, comp, 'z');
    expect(real.id).toBe('mf:tomas:9876543');
    expect(real.externalId).toBe('9876543');
    expect(real.aliasIds).toEqual([a.id]);
    expect(isHiddenEvent(real, [a.id])).toBe(true);
    expect(isHiddenEvent(b, [a.id])).toBe(false);
    // O "ALTERADO" acompanha a mudança de id.
    const merged = mergeSourceEvents([a], [{ ...real, start: '2026-09-12T15:00:00.000Z' }]);
    expect(merged[0].changed?.fields).toContain('data/hora');
  });

  it('converte hora de Lisboa e usa o recinto do clube da casa como aproximado', () => {
    const e = mfGameToEvent({ id: '1', date: '2026-07-15', time: '11:00', homeTeam: 'Sporting', awayTeam: 'Benfica', isTeamGame: true, venue: '' }, tomas, comp, 'x');
    expect(e.id).toBe('mf:tomas:1');
    expect(e.start).toBe('2026-07-15T10:00:00.000Z');
    expect(e.homeAway).toBe('away');
    expect(e.opponent).toBe('Sporting');
    expect(e.venue).toBe('Estádio Aurélio Pereira');
    expect(e.locationPrecision).toBe('club');
  });

  it('não inventa coordenadas para um recinto desconhecido', () => {
    const e = mfGameToEvent(
      { id: '2', date: '2026-07-15', time: '', homeTeam: 'Clube Inexistente', awayTeam: 'Benfica', isTeamGame: true, venue: 'Campo Municipal X' },
      tomas,
      comp,
      'x'
    );
    expect(e.timeTbc).toBe(true);
    expect(e.status).toBe('provisional');
    expect(e.venue).toBe('Campo Municipal X');
    expect(e.lat).toBeUndefined();
    expect(e.locationPrecision).toBe('unknown');
  });
});

function ev(id: string, cat: SportEvent['category'], start: string, minutes: number, extra: Partial<SportEvent> = {}): SportEvent {
  return {
    id,
    source: 'manual',
    sport: 'football',
    category: cat,
    kind: 'match',
    title: id,
    start,
    end: new Date(Date.parse(start) + minutes * 60000).toISOString(),
    timezone: LIS,
    locationPrecision: 'unknown',
    participants: [],
    status: 'scheduled',
    sourceName: 't',
    lastSync: start,
    ...extra,
  };
}

describe('conflitos', () => {
  it('sobreposição directa (Tomás e Vasco à mesma hora)', () => {
    const c = findConflicts([ev('t', 'tomas', '2026-12-12T10:00:00Z', 105), ev('v', 'vasco', '2026-12-12T11:00:00Z', 105)]);
    expect(c).toHaveLength(1);
    expect(c[0].kind).toBe('overlap');
  });

  it('próximos sem localização → "close", nunca "travel"', () => {
    const c = findConflicts([ev('a', 'tomas', '2026-12-12T10:00:00Z', 105), ev('b', 'vasco', '2026-12-12T12:30:00Z', 105)]);
    expect(c[0].kind).toBe('close');
  });

  it('deslocação apertada só com coordenadas dos dois', () => {
    const seixal = { lat: 38.6408, lon: -9.09066, locationPrecision: 'club' as const };
    const funchal = { lat: 32.64557, lon: -16.92839, locationPrecision: 'club' as const };
    const c = findConflicts([ev('a', 'tomas', '2026-12-12T10:00:00Z', 105, seixal), ev('b', 'vasco', '2026-12-12T12:30:00Z', 105, funchal)]);
    expect(c[0].kind).toBe('travel');
    expect(c[0].distanceKm).toBeGreaterThan(900);
  });

  it('ignora sem hora, adiados e sessões do mesmo GP', () => {
    const c = findConflicts([
      ev('a', 'tomas', '2026-12-12T00:00:00Z', 105, { timeTbc: true }),
      ev('b', 'vasco', '2026-12-12T00:30:00Z', 105, { status: 'postponed' }),
      ev('s1', 'f1', '2026-12-13T09:00:00Z', 60, { kind: 'session', parentId: 'gp' }),
      ev('s2', 'f1', '2026-12-13T10:00:00Z', 60, { kind: 'session', parentId: 'gp' }),
    ]);
    expect(c).toHaveLength(0);
  });

  it('F1 é para ver na TV: não gera conflitos com eventos presenciais', () => {
    const c = findConflicts([
      ev('race', 'f1', '2026-12-06T13:00:00Z', 120, { kind: 'session', parentId: 'gp' }),
      ev('slb', 'benfica', '2026-12-06T14:30:00Z', 110),
      ev('manualF1', 'other', '2026-12-06T14:00:00Z', 60, { sport: 'f1' }),
    ]);
    expect(c).toHaveLength(0);
  });
});

describe('sincronização e duplicados', () => {
  it('upsert por id marca alterações de hora e não duplica', () => {
    const a = ev('x', 'benfica', '2026-12-12T10:00:00Z', 110);
    const b = { ...a, start: '2026-12-12T18:00:00Z' };
    const merged = mergeSourceEvents([a], [b], new Date('2026-12-01T00:00:00Z'));
    expect(merged).toHaveLength(1);
    expect(merged[0].changed).toBeDefined();
    expect(mergeSourceEvents(merged, [b], new Date('2026-12-02T00:00:00Z'))[0].changed).toBeDefined();
    expect(mergeSourceEvents(merged, [b], new Date('2026-12-20T00:00:00Z'))[0].changed).toBeUndefined();
  });

  it('detecta duplicado de evento manual', () => {
    const imported = ev('Benfica – FC Porto', 'benfica', '2027-02-28T20:30:00Z', 110);
    const manual = ev('Benfica vs Porto', 'other', '2027-02-28T20:00:00Z', 120);
    expect(findDuplicates(manual, [imported], LIS)).toHaveLength(1);
    expect(findDuplicates({ ...manual, start: '2027-02-28T10:00:00Z' }, [imported], LIS)).toHaveLength(0);
  });
});

describe('Vasco: competições excluídas', () => {
  const vasco = MF_FALLBACK_PLAYERS[1];
  const [ii, i] = vasco.competitions;
  const game = { id: '9', date: '2026-12-13', time: '11:00', homeTeam: 'Sporting', awayTeam: 'Nacional', isTeamGame: true, venue: '' };

  it('exclui a I Divisão Sub17 só para o Vasco, por id ou nome', () => {
    expect(isExcludedCompetition('vasco', i)).toBe(true);
    expect(isExcludedCompetition('vasco', { name: 'Campeonato Nacional Sub17 - I Divisão' })).toBe(true);
    expect(isExcludedCompetition('vasco', ii)).toBe(false);
    expect(isExcludedCompetition('tomas', i)).toBe(false);
  });

  it('remove os jogos dessa competição (também de caches antigas)', () => {
    const out = dropExcludedCompetitions([mfGameToEvent(game, vasco, i, 'x'), mfGameToEvent({ ...game, id: '10' }, vasco, ii, 'x')]);
    expect(out.map((e) => e.id)).toEqual(['mf:vasco:10']);
  });
});

describe('Seleção (iCalendar)', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT', 'UID:a1', 'DTSTART:20270327T194500Z', 'SUMMARY:Netherlands - Portugal', 'END:VEVENT',
    // Duplicado do mesmo jogo (outro UID, sem resultado vs com resultado)
    'BEGIN:VEVENT', 'UID:d1', 'DTSTART:20270604T170000Z', 'SUMMARY:Portugal - Germany', 'LAST-MODIFIED:20270601T000000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:d2', 'DTSTART:20270604T171000Z', 'SUMMARY:Portugal - Germany (2 - 1)', 'LAST-MODIFIED:20270602T000000Z', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:w1', 'DTSTART:20270617T170000Z', 'SUMMARY:Portugal - Spain', 'LOCATION:NRG', 'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const req = createRequire(import.meta.url);
  const { annotate, uidMap } = req('../api/selecao.js');
  const comps = uidMap([
    ['UID:a1\nUID:d1', 'Liga das Nações'],
    ['UID:w1', 'Mundial 2026'],
  ]);
  const events = selecaoToEvents(parseIcs(annotate(ics, comps)), 'x', new Date('2027-01-01T00:00:00Z'));

  it('anota a competição, traduz o adversário e elimina duplicados', () => {
    expect(events).toHaveLength(3);
    const nl = events.find((e) => e.id === 'selecao:a1')!;
    expect(nl.competition).toBe('Liga das Nações');
    expect(nl.opponent).toBe(countryPt('Netherlands'));
    expect(nl.homeAway).toBe('away');
    const de = events.find((e) => e.opponent === countryPt('Germany'))!;
    expect(de.result).toBe('2-1');
    expect(de.competition).toBe('Liga das Nações');
  });

  it('só usa coordenadas de recintos curados', () => {
    expect(events.find((e) => e.id === 'selecao:a1')!.lat).toBeUndefined();
    const wc = events.find((e) => e.id === 'selecao:w1')!;
    expect(wc.competition).toBe('Mundial 2026');
    expect(wc.lat).toBeCloseTo(29.68, 1);
    expect(wc.venue).toBe('NRG Stadium');
  });
});
describe('nomes de apresentação dos feeds iCalendar', () => {
  it('repõe acentos e nomes em português nos jogos do Benfica, sem mexer no local', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT', 'UID:a1', 'SUMMARY:Vitoria Guimaraes - Benfica', 'DTSTART:20270307T200000Z', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:a2', 'SUMMARY:Benfica - Standard Luik [EL]', 'DTSTART:20270311T200000Z', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:a3', 'SUMMARY:Benfica - Rio Ave', 'DTSTART:20270315T200000Z', 'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const evs = icsToEvents(parseIcs(ics), '2027-03-01T00:00:00Z', new Date('2027-03-01T00:00:00Z'));
    const [vit, std, rio] = evs;
    expect(vit.title).toBe('Vitória Guimarães – Benfica');
    expect(vit.opponent).toBe('Vitória Guimarães');
    expect(vit.homeAway).toBe('away');
    expect(vit.participants?.[0].name).toBe('Vitória Guimarães');
    expect(std.opponent).toBe('Standard Liège');
    expect(rio.opponent).toBe('Rio Ave');
    expect(displayTeam('Maritimo')).toBe('Marítimo');
    expect(displayTeam('Clube Desconhecido')).toBe('Clube Desconhecido');
  });

  it('dá a bandeira das selecções pelo nome em português ou inglês', () => {
    expect(nationFlag('Países Baixos')).toBe('/brand/flags/nl.svg');
    expect(nationFlag('Netherlands')).toBe('/brand/flags/nl.svg');
    expect(nationFlag('Inglaterra')).toBe('/brand/flags/gb-eng.svg');
    expect(nationFlag('Benfica')).toBeUndefined();
    expect(countryPt('Türkiye')).toBe('Turquia');
  });
});

describe('desporto dos eventos manuais', () => {
  it('detecta a modalidade pelo título, sem acentos nem maiúsculas', () => {
    expect(detectSport('Aula de golf')).toBe('golf');
    expect(detectSport('AULA DE GOLFE')).toBe('golf');
    expect(detectSport('Torneio de TÉNIS do Tomás')).toBe('tennis');
    expect(detectSport('Natação — provas regionais')).toBe('swimming');
    expect(detectSport('São Silvestre de Lisboa')).toBe('running');
    expect(detectSport('Râguebi: Portugal x Geórgia')).toBe('rugby');
    expect(detectSport('Padel com amigos')).toBe('padel');
    expect(detectSport('Hóquei em patins')).toBe('hockey');
  });
  it('MotoGP ganha a GP, palavras dentro de outras não contam', () => {
    expect(detectSport('MotoGP de Portimão')).toBe('motogp');
    expect(detectSport('GP do Mónaco')).toBe('f1');
    expect(detectSport('Jantar de aniversário')).toBeNull();
    expect(detectSport('Gpsx reunião')).toBeNull();
  });
  it('a escolha manual de um chip prevalece', () => {
    expect(autoSport('Aula de golfe', false, 'other')).toBe('golf');
    expect(autoSport('Aula de golfe', true, 'tennis')).toBe('tennis');
    expect(autoSport('Jantar', false, 'golf')).toBe('other');
  });
  it('eventos manuais antigos sem escolha seguem o título; os outros não', () => {
    const base = { source: 'manual' as const, sport: 'football' as const, title: 'Aula de golf' };
    expect(displaySport(base)).toBe('golf');
    expect(displaySport({ ...base, sportChosen: true })).toBe('football');
    expect(displaySport({ ...base, title: 'Treino' })).toBe('football');
    expect(displaySport({ ...base, source: 'benfica' })).toBe('football');
  });
});

describe('emblemas dos adversários', () => {
  it('iniciais: siglas completas, senão 2 letras', () => {
    expect(teamInitials('OFI')).toBe('OFI');
    expect(teamInitials('PSV Eindhoven')).toBe('PSV');
    expect(teamInitials('CD Mafra')).toBe('MA');
    expect(teamInitials('Dinamo Zagreb')).toBe('DZ');
    expect(teamInitials('Vitória Guimarães')).toBe('VG');
    expect(teamInitials('Académico de Viseu')).toBe('AV');
    expect(teamInitials('Sporting CP Sub-19')).toBe('SP');
    expect(teamInitials('')).toBe('?');
  });

  it('correspondência por nome normalizado, aliases e sem CD/FC/Sub-19', () => {
    __crests.reset();
    __crests.put('CD Mafra', 'https://x/mafra.png');
    expect(__crests.lookup('Mafra')?.s).toBe('https://x/mafra.png');
    expect(__crests.lookup('C.D. Mafra Sub-19')?.s).toBe('https://x/mafra.png');
    __crests.put('Vitória Guimarães', 'https://x/vsc.png');
    expect(__crests.lookup('Vitoria Guimaraes')?.s).toBe('https://x/vsc.png');
    __crests.put('Bayern München', 'https://x/fcb.png');
    expect(__crests.lookup('Bayern Munique')?.s).toBe('https://x/fcb.png');
    expect(crestKeys('Bayern Munique')).toContain('bayern munchen');
    expect(__crests.lookup('Porto')).toBeUndefined();
  });

  it('emblemas do zerozero passam pelo proxy; os outros ficam directos', () => {
    const zz = 'https://www.zerozero.pt/img_icon/50x50/logos/equipas/3696_imgbank_1.png';
    expect(crestSrc(zz)).toBe(`/api/crest?img=${encodeURIComponent(zz)}`);
    expect(crestSrc('https://r2.thesportsdb.com/images/media/team/badge/x.png/small')).toBe('https://r2.thesportsdb.com/images/media/team/badge/x.png/small');
    expect(crestSrc(null)).toBeUndefined();
  });

  it('um "não encontrado" não apaga um emblema já conhecido', () => {
    __crests.reset();
    __crests.put('Mafra', 'https://x/mafra.png');
    __crests.put('CD Mafra', null);
    expect(__crests.lookup('CD Mafra')?.s).toBe('https://x/mafra.png');
  });

  it('api/crest escolhe a equipa de futebol certa (TheSportsDB)', () => {
    const require = createRequire(import.meta.url);
    const { pick } = require('../api/crest.js');
    const teams = [
      { strTeam: 'OFI Crete Women', strSport: 'Soccer', strGender: 'Female', strBadge: 'w' },
      { strTeam: 'OFI Crete', strTeamShort: 'OFI', strTeamAlternate: 'OFI', strSport: 'Soccer', strGender: 'Male', strBadge: 'm' },
      { strTeam: 'OFI Crete BC', strSport: 'Basketball', strBadge: 'b' },
    ];
    expect(pick(teams, ['OFI']).strBadge).toBe('m');
    expect(pick([{ strTeam: 'Vitória de Guimarães', strTeamAlternate: 'Vitória Sport Clube, Vitória Guimarães', strSport: 'Soccer', strBadge: 'v' }], ['Vitoria Guimaraes']).strBadge).toBe('v');
    expect(pick([{ strTeam: 'Dinamo Zagreb', strSport: 'Soccer', strBadge: 'd' }], ['Dinamo Zagreb Sub-19']).strBadge).toBe('d');
    expect(pick([{ strTeam: 'Real Madrid', strSport: 'Soccer', strBadge: 'r' }], ['Madrid'])).toBeNull();
    // Nomes que o TheSportsDB guarda de outra forma; uma equipa homónima de outro país não serve.
    expect(pick([{ strTeam: 'Be1', strSport: 'Soccer', strBadge: 'x' }, { strTeam: 'Nacional de Madeira', strSport: 'Soccer', strBadge: 'n' }], ['CD Nacional']).strBadge).toBe('n');
    expect(pick([{ strTeam: 'NEC Nijmegen', strSport: 'Soccer', strBadge: 'nec' }], ['N.E.C.']).strBadge).toBe('nec');
  });
});
