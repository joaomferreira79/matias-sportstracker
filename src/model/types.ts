// Modelo unificado de eventos. Todas as fontes (Matias Foot, Benfica, F1,
// eventos manuais) são normalizadas para `SportEvent`; o calendário, o mapa,
// a Home e os conflitos só conhecem este tipo.

export type Category = 'tomas' | 'vasco' | 'benfica' | 'selecao' | 'f1' | 'other';
export type SourceId = 'tomas' | 'vasco' | 'benfica' | 'selecao' | 'f1' | 'manual';
export type Sport =
  | 'football'
  | 'f1'
  | 'tennis'
  | 'motogp'
  | 'basketball'
  | 'cycling'
  | 'golf'
  | 'padel'
  | 'running'
  | 'swimming'
  | 'volleyball'
  | 'handball'
  | 'rugby'
  | 'hockey'
  | 'surf'
  | 'ski'
  | 'other';

export type EventKind =
  | 'match' // jogo de futebol
  | 'gp' // fim-de-semana de Grande Prémio (evento-pai)
  | 'session' // sessão de F1 (filho de um `gp`)
  | 'custom'; // evento manual

export type F1SessionType = 'FP1' | 'FP2' | 'FP3' | 'SQ' | 'SPRINT' | 'QUALI' | 'RACE';

export type EventStatus =
  | 'scheduled' // data e hora confirmadas
  | 'provisional' // só data (hora por definir) ou data por confirmar
  | 'postponed'
  | 'cancelled'
  | 'finished';

/**
 * Precisão da localização — nunca se inventam coordenadas:
 * - `venue`: recinto indicado pela fonte;
 * - `club`: recinto habitual do clube da casa (inferido, mostrado como aproximado);
 * - `unknown`: sem coordenadas.
 */
export type LocationPrecision = 'venue' | 'club' | 'unknown';

export interface Participant {
  name: string;
  role: 'home' | 'away' | 'player' | 'team' | 'driver';
}

export interface SportEvent {
  /** Identificador interno estável (`mf:…`, `benfica:…`, `selecao:…`, `f1:…`, `manual:…`). */
  id: string;
  /**
   * Ids anteriores do mesmo evento (p.ex. a chave sintética de um jogo da MF
   * antes de o zerozero lhe dar id). Esconder, links e "ALTERADO" resolvem
   * também por estes.
   */
  aliasIds?: string[];
  source: SourceId;
  /** Identificador na fonte externa (id zerozero, UID do ICS, época-ronda). */
  externalId?: string;
  sport: Sport;
  /** Eventos manuais: o utilizador escolheu o desporto num chip (não foi detectado pelo título). */
  sportChosen?: boolean;
  category: Category;
  kind: EventKind;
  competition?: string;
  /** Código curto para filtros (ex.: LIGA, TDP, TDL, UEFA, SUB19). */
  competitionCode?: string;
  /** Id da prova na fonte (Matias Foot/zerozero), para classificação e forma. */
  competitionId?: string;
  title: string;
  /** Início em ISO-8601 UTC. Para eventos só com data: meia-noite local no `timezone`. */
  start: string;
  /** Fim em ISO-8601 UTC (estimado quando a fonte não o indica). */
  end?: string;
  /** Fuso original do evento (IANA). */
  timezone: string;
  /** Só a data é conhecida — a hora está por definir. */
  timeTbc?: boolean;
  /** Dia local do evento no fuso original (YYYY-MM-DD), útil para eventos sem hora. */
  localDate?: string;
  venue?: string;
  address?: string;
  city?: string;
  lat?: number;
  lon?: number;
  locationPrecision: LocationPrecision;
  participants: Participant[];
  /** Futebol: perspectiva da equipa seguida. */
  homeAway?: 'home' | 'away' | 'neutral';
  team?: string;
  opponent?: string;
  player?: 'tomas' | 'vasco';
  status: EventStatus;
  result?: string;
  /** Nome legível da fonte (ex.: "zerozero.pt via Matias Foot"). */
  sourceName: string;
  sourceUrl?: string;
  /** Última sincronização bem-sucedida que trouxe este evento (ISO). */
  lastSync: string;
  /** Evento-pai (sessão de F1 → Grande Prémio). */
  parentId?: string;
  /** F1. */
  sessionType?: F1SessionType;
  sprintWeekend?: boolean;
  round?: number;
  notes?: string;
  /** Alterações detectadas na última sincronização (data/hora/estado). */
  changed?: { fields: string[]; at: string };
}

export interface SourceState {
  events: SportEvent[];
  /** Última sincronização bem-sucedida (ISO). */
  lastSync: string | null;
  /** Última tentativa (ISO), com ou sem sucesso. */
  lastAttempt: string | null;
  error: string | null;
  /** Momento dos dados na origem, quando a fonte o indica (ex.: sync do Matias Foot). */
  upstreamUpdatedAt?: string | null;
}
