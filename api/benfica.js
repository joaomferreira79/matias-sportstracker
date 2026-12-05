// Proxy do feed iCalendar do Benfica (fixtur.es). O feed não envia CORS, por
// isso a app lê-o através desta função, na mesma origem. A CDN da Vercel
// guarda a resposta 6h (o TTL publicado pelo próprio feed), o que mantém o
// número de pedidos à origem em ~4 por dia, independentemente do uso.

const FEED_URL = 'https://ics.fixtur.es/v2/benfica.ics';

module.exports = async function handler(req, res) {
  try {
    const upstream = await fetch(FEED_URL, {
      headers: { 'User-Agent': 'MatiasSports/0.1 (personal calendar)' },
    });
    if (!upstream.ok) {
      res.statusCode = 502;
      res.setHeader('Cache-Control', 'no-store');
      res.end(`upstream ${upstream.status}`);
      return;
    }
    const text = await upstream.text();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=900, s-maxage=21600, stale-while-revalidate=86400');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.end(text);
  } catch (e) {
    res.statusCode = 502;
    res.setHeader('Cache-Control', 'no-store');
    res.end('upstream error');
  }
};
