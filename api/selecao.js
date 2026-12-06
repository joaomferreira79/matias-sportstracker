// Proxy do calendário da Seleção Nacional (equipa A masculina) no fixtur.es.
// O feed da equipa (`pt.ics`) não diz a competição de cada jogo (só marca os
// particulares). Os feeds de cada competição usam os mesmos UID, por isso
// anotamos cada VEVENT com `X-MS-COMPETITION` a partir deles. Se um feed de
// competição falhar, o jogo continua a aparecer, só sem a competição.
// Cache na CDN da Vercel: 6h (o TTL publicado pelo feed).

const TEAM_FEED = 'https://ics.fixtur.es/v2/pt.ics';
const COMPETITION_FEEDS = [
  ['https://ics.fixtur.es/v2/league/nations-league.ics', 'Liga das Nações'],
  ['https://ics.fixtur.es/v2/league/world-cup-qualifiers.ics', 'Qualificação Mundial'],
  ['https://ics.fixtur.es/v2/league/fifa-world-cup-2026.ics', 'Mundial 2026'],
  ['https://ics.fixtur.es/v2/league/oefen-interlands.ics', 'Particular'],
];
const UA = { 'User-Agent': 'MatiasSports/0.1 (personal calendar)' };

async function getText(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`upstream ${r.status}`);
  return r.text();
}

/** UID → nome da competição, a partir dos feeds de competição. */
function uidMap(feeds) {
  const m = new Map();
  for (const [text, name] of feeds) {
    if (!text) continue;
    for (const uid of text.match(/^UID:.*$/gm) || []) {
      const id = uid.slice(4).trim();
      if (!m.has(id)) m.set(id, name);
    }
  }
  return m;
}

function annotate(ics, comps) {
  return ics.replace(/^UID:(.*)$/gm, (line, id) => {
    const name = comps.get(id.trim());
    return name ? `${line}\r\nX-MS-COMPETITION:${name}` : line;
  });
}

module.exports = async function handler(req, res) {
  try {
    const [team, ...rest] = await Promise.allSettled([TEAM_FEED, ...COMPETITION_FEEDS.map((f) => f[0])].map(getText));
    if (team.status !== 'fulfilled') {
      res.statusCode = 502;
      res.setHeader('Cache-Control', 'no-store');
      res.end('upstream error');
      return;
    }
    const comps = uidMap(rest.map((r, i) => [r.status === 'fulfilled' ? r.value : null, COMPETITION_FEEDS[i][1]]));
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900, s-maxage=21600, stale-while-revalidate=86400');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.end(annotate(team.value, comps));
  } catch (e) {
    res.statusCode = 502;
    res.setHeader('Cache-Control', 'no-store');
    res.end('upstream error');
  }
};

module.exports.annotate = annotate;
module.exports.uidMap = uidMap;
