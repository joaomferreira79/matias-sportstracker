// Tempo de viagem de carro entre dois pontos (OSRM, servidor de demonstração
// do projecto). As coordenadas chegam arredondadas (~100 m) pelo cliente e a
// resposta fica muito tempo na CDN: a mesma rota casa → recinto só é pedida
// uma vez. Se o OSRM falhar, a app usa uma estimativa por distância ("~").
//   /api/route?from=lat,lon&to=lat,lon → { min, km }

const UA = { 'User-Agent': 'MatiasSports/0.1 (personal calendar)' };

function parsePoint(s) {
  const m = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(String(s || '').trim());
  if (!m) return null;
  const lat = Number(m[1]);
  const lon = Number(m[2]);
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { lat, lon };
}

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.end(JSON.stringify(body));
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const from = parsePoint(url.searchParams.get('from'));
  const to = parsePoint(url.searchParams.get('to'));
  if (!from || !to) return send(res, 400, { error: 'from e to: lat,lon' });
  try {
    const r = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false&alternatives=false&steps=false`,
      { headers: UA }
    );
    if (!r.ok) return send(res, 502, { error: `upstream ${r.status}` });
    const j = await r.json();
    const route = j && j.code === 'Ok' && j.routes && j.routes[0];
    if (!route) return send(res, 404, { error: 'sem rota' });
    return send(res, 200, { min: Math.round(route.duration / 60), km: Math.round(route.distance / 100) / 10 }, 'public, max-age=86400, s-maxage=2592000');
  } catch (e) {
    return send(res, 502, { error: 'upstream error' });
  }
};

module.exports.parsePoint = parsePoint;
