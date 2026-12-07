// Pesquisa de moradas (Nominatim/OpenStreetMap) para a morada de casa.
// Proxy para cumprir a política de uso do Nominatim: User-Agent identificado,
// resultados em cache na CDN e só pedidos feitos pelo utilizador (um por
// pesquisa, nunca em autocompletar). A morada não é guardada no servidor.
//   /api/geocode?q=texto          → [{ label, lat, lon }]
//   /api/geocode?lat=..&lon=..    → { label, lat, lon } (usar a minha localização)

const UA = { 'User-Agent': 'MatiasSports/0.1 (personal calendar)', 'Accept-Language': 'pt-PT,pt' };
const BASE = 'https://nominatim.openstreetmap.org';

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.end(JSON.stringify(body));
}

/** "Rua X 10, Alvalade, Lisboa" a partir do endereço estruturado do Nominatim. */
function shortLabel(item) {
  const a = item.address || {};
  const street = [a.road || a.pedestrian || a.square, a.house_number].filter(Boolean).join(' ');
  const area = a.suburb || a.city_district || a.neighbourhood || a.village || a.town;
  const city = a.city || a.town || a.municipality || a.county;
  const parts = [street, area, city].filter(Boolean);
  const uniq = parts.filter((p, i) => parts.indexOf(p) === i);
  return uniq.length ? uniq.join(', ') : String(item.display_name || '').split(',').slice(0, 3).join(',').trim();
}

function toPlace(item) {
  return { label: shortLabel(item), lat: Number(Number(item.lat).toFixed(5)), lon: Number(Number(item.lon).toFixed(5)) };
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const q = (url.searchParams.get('q') || '').trim().slice(0, 200);
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  try {
    if (q.length >= 3) {
      const r = await fetch(`${BASE}/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=pt&q=${encodeURIComponent(q)}`, { headers: UA });
      if (!r.ok) return send(res, 502, { error: `upstream ${r.status}` });
      const list = await r.json();
      return send(res, 200, list.map(toPlace), 'public, max-age=3600, s-maxage=604800');
    }
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      // Arredonda (~100 m) antes de sair do servidor: chega para a morada e melhora a cache.
      const rl = lat.toFixed(3);
      const ro = lon.toFixed(3);
      const r = await fetch(`${BASE}/reverse?format=jsonv2&addressdetails=1&zoom=17&lat=${rl}&lon=${ro}`, { headers: UA });
      if (!r.ok) return send(res, 502, { error: `upstream ${r.status}` });
      const item = await r.json();
      if (!item || item.error) return send(res, 404, { error: 'sem morada' });
      return send(res, 200, { ...toPlace(item), lat: Number(lat.toFixed(5)), lon: Number(lon.toFixed(5)) }, 'public, max-age=3600, s-maxage=604800');
    }
    return send(res, 400, { error: 'q (3+ letras) ou lat/lon' });
  } catch (e) {
    return send(res, 502, { error: 'upstream error' });
  }
};

module.exports.shortLabel = shortLabel;
