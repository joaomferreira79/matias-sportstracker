// Emblema de um clube (TheSportsDB, API pública gratuita, chave de teste "123").
// Proxy para a CDN guardar as respostas (um pedido por clube, não por utilizador).
//   /api/crest?q=Nome[&q=Variante...]  → { badge: "https://…/small" | null, team }
// Só aceita uma equipa de futebol cujo nome (ou nome alternativo/curto) coincida
// com o pedido depois de normalizado; na dúvida devolve null (a app mostra iniciais).

const API = 'https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=';
const UA = { 'User-Agent': 'MatiasSports/0.1 (personal calendar)' };

function send(res, status, body, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', cache || 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.end(JSON.stringify(body));
}

const plain = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const AFFIX = /\b(fc|cf|sc|cd|ud|ad|gd|sad|fk|nk|sk|ac|as|ss|ssc|afc|cp|kv|gnk|hnk|pfc|club|clube|sporting clube|futebol clube)\b/g;
const YOUTH = /\b(sub ?\d+|u ?\d+|juniores|juvenis|b)\b$/;
/** Nome reduzido ao essencial: sem acentos, sem "FC/CD/…" nem "Sub-19/U19". */
const core = (s) => plain(s).replace(YOUTH, '').replace(AFFIX, ' ').replace(/\s+/g, ' ').trim();

// Nomes portugueses que o TheSportsDB guarda de outra forma.
const SEARCH = {
  'sporting braga': 'SC Braga',
  'sc braga': 'SC Braga',
  braga: 'SC Braga',
  'vitoria guimaraes': 'Vitoria de Guimaraes',
  'estrela da amadora': 'Estrela Amadora',
  'casa pia ac': 'Casa Pia',
  estrela: 'Estrela Amadora',
  'n e c': 'NEC Nijmegen',
  nec: 'NEC Nijmegen',
  az: 'AZ Alkmaar',
  nacional: 'Nacional de Madeira',
  'cd nacional': 'Nacional de Madeira',
};

/** Variantes de pesquisa por ordem: original, sem acentos, essencial (sem repetir a mesma pesquisa). */
function variants(qs) {
  const out = [];
  const seen = new Set();
  for (const q of qs)
    for (const v of [SEARCH[plain(q)], q, core(q)])
      if (v && v.length >= 2 && !seen.has(plain(v))) {
        seen.add(plain(v));
        out.push(v);
      }
  return out.slice(0, 5);
}

/** Nomes da equipa no TheSportsDB (principal, alternativos e curto). */
function namesOf(t) {
  return [t.strTeam, t.strTeamShort, ...String(t.strTeamAlternate || '').split(',')].map((s) => (s || '').trim()).filter(Boolean);
}

/** Melhor equipa de futebol masculina cujo nome coincide com algum dos pedidos. */
function pick(teams, qs) {
  const wantPlain = new Set(qs.flatMap((q) => [plain(q), plain(SEARCH[plain(q)])]).filter(Boolean));
  const wantCore = new Set(qs.map(core).filter((s) => s.length >= 3));
  let best = null;
  let bestScore = 0;
  for (const t of teams || []) {
    if (t.strSport !== 'Soccer' || !t.strBadge) continue;
    let score = 0;
    for (const n of namesOf(t)) {
      if (wantPlain.has(plain(n))) score = Math.max(score, 3);
      else if (wantCore.has(core(n))) score = Math.max(score, 2);
    }
    if (!score) continue;
    if (t.strGender && t.strGender !== 'Male') score -= 1.5;
    if (score > bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return best;
}

// O zerozero bloqueia imagens pedidas directamente pelo browser (ORB), por isso
// os emblemas que vêm das classificações da MF passam por aqui:
//   /api/crest?img=https://www.zerozero.pt/img_icon/…png  → a imagem
const IMG_OK = /^https:\/\/www\.zerozero\.pt\/img_icon\/[\w/.-]+\.(png|jpe?g|gif|webp)$/i;

async function image(res, src) {
  if (!IMG_OK.test(src)) return send(res, 400, { error: 'img' });
  try {
    const r = await fetch(src, { headers: { ...UA, Referer: 'https://www.zerozero.pt/' } });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !type.startsWith('image/')) return send(res, 502, { error: `upstream ${r.status}` });
    const buf = Buffer.from(await r.arrayBuffer());
    res.statusCode = 200;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', 'public, max-age=2592000, s-maxage=2592000, immutable');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.end(buf);
  } catch {
    send(res, 502, { error: 'upstream error' });
  }
}

module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const img = url.searchParams.get('img');
  if (img) return image(res, img);
  const qs = url.searchParams.getAll('q').map((s) => s.trim().slice(0, 80)).filter((s) => s.length >= 2).slice(0, 3);
  if (!qs.length) return send(res, 400, { error: 'q' });
  try {
    for (const v of variants(qs)) {
      const r = await fetch(API + encodeURIComponent(v), { headers: UA });
      if (r.status === 429) return send(res, 503, { error: 'rate limited' });
      if (!r.ok) return send(res, 502, { error: `upstream ${r.status}` });
      const data = await r.json().catch(() => null);
      const t = pick(data && data.teams, qs);
      if (t) return send(res, 200, { badge: `${t.strBadge}/small`, team: t.strTeam }, 'public, max-age=86400, s-maxage=2592000');
    }
    return send(res, 200, { badge: null }, 'public, max-age=3600, s-maxage=604800');
  } catch (e) {
    return send(res, 502, { error: 'upstream error' });
  }
};

module.exports.pick = pick;
module.exports.core = core;
