import { normName } from './venues';

// Nomes de clubes como vêm dos feeds iCalendar (sem acentos ou em neerlandês,
// "Vitoria Guimaraes", "Standard Luik") → nome de apresentação. Chave = normName,
// por isso basta uma entrada por clube. Desconhecidos ficam como vêm.

const DISPLAY: string[] = [
  // Liga Portugal e II Liga
  'Vitória Guimarães', 'Vitória Setúbal', 'Famalicão', 'FC Famalicão', 'Marítimo', 'Paços de Ferreira', 'Académico de Viseu',
  'Académica', 'Leixões', 'União de Leiria', 'Lusitânia', 'Atlético CP', 'Estrela da Amadora', 'Belenenses',
  'Gil Vicente', 'Torreense', 'Feirense', 'Penafiel', 'Oliveirense', 'Felgueiras', 'Benfica B', 'Porto B',
  // Europa
  'Atlético Madrid', 'Fenerbahçe', 'Beşiktaş', 'Galatasaray', 'Lech Poznań', 'Viktoria Plzeň',
  'Qarabağ', 'Mönchengladbach', 'Köln', 'Malmö', 'Bodø/Glimt', 'Slavia Praha', 'Sparta Praha', 'Ferencváros',
  'Olympiacos', 'Brøndby', 'København', 'Zürich', 'Sevilla', 'Real Betis',
];

const ALIASES: Record<string, string> = {
  'academico viseu': 'Académico de Viseu',
  'gd de chaves': 'Desportivo de Chaves',
  'fc viktoria plzen': 'Viktoria Plzeň',
  'fk qarabag': 'Qarabağ',
  'standard luik': 'Standard Liège',
  'fc spartak moskou': 'Spartak Moscovo',
  'spartak moskou': 'Spartak Moscovo',
  'm haifa': 'Maccabi Haifa',
  'red star belgrade': 'Estrela Vermelha',
  'dynamo kyiv': 'Dínamo Kiev',
  'paok salonika': 'PAOK',
  'club brugge kv': 'Club Brugge',
  'bayern munchen': 'Bayern Munique',
  'sporting portugal': 'Sporting CP',
};

const byNorm = new Map<string, string>(Object.entries(ALIASES));
for (const n of DISPLAY) if (!byNorm.has(normName(n))) byNorm.set(normName(n), n);

/** Nome de apresentação de um clube; sem correspondência, o nome original. */
export function displayTeam(name: string): string {
  return byNorm.get(normName(name)) ?? name;
}

/** Nomes por que um clube pode ser procurado: o de apresentação e os aliases que dão nele ("Bayern Munique" → "bayern munchen"). */
export function teamNameVariants(name: string): string[] {
  const shown = displayTeam(name);
  const out = [shown];
  if (normName(name) !== normName(shown)) out.push(name);
  for (const [k, v] of Object.entries(ALIASES)) if (v === shown && !out.some((o) => normName(o) === k)) out.push(k);
  return out;
}