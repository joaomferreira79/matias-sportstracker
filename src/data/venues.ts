import data from './venues.json';
import type { LocationPrecision } from '../model/types';

// Resolução de localização sem inventar coordenadas:
// 1. recinto indicado pela fonte (venue/LOCATION) — precisão `venue`;
// 2. recinto habitual do clube da casa — precisão `club` (mostrado como aproximado);
// 3. nada — `unknown` (mantém o nome do recinto, se a fonte o indicou).
// As coordenadas vêm de `venues.json`, gerado por scripts/geocode-venues.js.

interface VenueRecord {
  name: string;
  lat: number;
  lon: number;
  senior: string[];
  youth: string[];
  names: string[];
}

export function normName(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const byName = new Map<string, VenueRecord>();
const bySenior = new Map<string, VenueRecord>();
const byYouth = new Map<string, VenueRecord>();

for (const v of Object.values((data as { venues: Record<string, VenueRecord> }).venues)) {
  for (const n of [v.name, ...v.names]) byName.set(normName(n), v);
  for (const t of v.senior) bySenior.set(normName(t), v);
  for (const t of v.youth) byYouth.set(normName(t), v);
}

/** Nome curado do recinto (p.ex. "NRG" → "NRG Stadium"), se for conhecido. */
export function canonicalVenueName(name?: string | null): string | undefined {
  return name ? byName.get(normName(name))?.name : undefined;
}

export interface ResolvedLocation {
  venue?: string;
  lat?: number;
  lon?: number;
  locationPrecision: LocationPrecision;
}

export function resolveLocation(opts: {
  venueName?: string | null;
  homeTeam?: string;
  level: 'senior' | 'youth';
}): ResolvedLocation {
  const venueName = opts.venueName?.trim() || undefined;
  if (venueName) {
    const v = byName.get(normName(venueName));
    if (v) return { venue: venueName, lat: v.lat, lon: v.lon, locationPrecision: 'venue' };
  }
  if (opts.homeTeam) {
    const map = opts.level === 'youth' ? byYouth : bySenior;
    const v = map.get(normName(opts.homeTeam));
    // Se a fonte deu um recinto que não conhecemos, não o trocamos pelo do clube:
    // seria contradizer a fonte. Fica o nome, sem coordenadas.
    if (v && !venueName) return { venue: v.name, lat: v.lat, lon: v.lon, locationPrecision: 'club' };
  }
  return { venue: venueName, locationPrecision: 'unknown' };
}

/** Recintos conhecidos (para sugestões no formulário de evento manual). */
export function knownVenues(): { name: string; lat: number; lon: number }[] {
  const seen = new Set<string>();
  const out: { name: string; lat: number; lon: number }[] = [];
  for (const v of Object.values((data as { venues: Record<string, VenueRecord> }).venues)) {
    if (seen.has(v.name)) continue;
    seen.add(v.name);
    out.push({ name: v.name, lat: v.lat, lon: v.lon });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'pt'));
}
