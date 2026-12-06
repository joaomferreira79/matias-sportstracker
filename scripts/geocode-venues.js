#!/usr/bin/env node
// Gera `src/data/venues.json` — coordenadas de recintos desportivos — a partir
// do Nominatim (OpenStreetMap). Corre-se à mão, localmente, quando aparecem
// clubes novos: `node scripts/geocode-venues.js`.
//
// Regras:
// - respeita a política do Nominatim (User-Agent próprio, 1 pedido/segundo);
// - resultados já existentes no JSON não são pedidos de novo (cache);
// - só aceita resultados que sejam recintos desportivos (leisure=stadium/
//   pitch/sports_centre…). Uma cidade ou rua NÃO é aceite: nunca se inventam
//   coordenadas — sem recinto, o evento fica com "Local desconhecido";
// - `override` permite corrigir à mão (lat/lon verificados) sem geocoding.

const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'src', 'data', 'venues.json');

// `senior`: nomes de equipa (como aparecem nas fontes) cuja equipa principal
// joga neste recinto. `youth`: idem para a formação (os jogos do Tomás e do
// Vasco). `names`: nomes do próprio recinto, como vêm no campo venue/LOCATION.
const VENUES = [
  { id: 'estadio-da-luz', query: 'Estádio da Luz, Lisboa', senior: ['Benfica', 'SL Benfica'], names: ['Estádio da Luz', 'Estadio da Luz', 'Estádio do Sport Lisboa e Benfica'] },
  { id: 'benfica-campus', query: 'Benfica Campus, Seixal', youth: ['Benfica', 'SL Benfica'], names: ['Benfica Campus', 'Benfica Campus - Campo n.º 1', 'Benfica Campus - Campo n.º 2', 'Caixa Futebol Campus'] },
  { id: 'alvalade', query: 'Estádio José Alvalade, Lisboa', senior: ['Sporting Portugal', 'Sporting', 'Sporting CP'], names: ['Estádio José Alvalade', 'Estádio de Alvalade'] },
  { id: 'academia-sporting', query: 'Estádio Aurélio Pereira, Alcochete', youth: ['Sporting', 'Sporting CP'], names: ['Estádio Aurélio Pereira', 'Academia Sporting', 'Academia Cristiano Ronaldo'] },
  { id: 'dragao', query: 'Estádio do Dragão, Porto', senior: ['FC Porto', 'Porto'], names: ['Estádio do Dragão'] },
  { id: 'arouca', query: 'Estádio Municipal de Arouca', senior: ['FC Arouca', 'Arouca'], names: ['Estádio Municipal de Arouca'] },
  { id: 'fontelo', query: 'Estádio do Fontelo, Viseu', senior: ['Academico Viseu', 'Académico de Viseu', 'Académico Viseu'], names: ['Estádio do Fontelo'] },
  { id: 'estoril', query: 'Estádio António Coimbra da Mota', senior: ['Estoril', 'Estoril Praia'], youth: ['Estoril', 'Estoril Praia'], names: ['Estádio António Coimbra da Mota'] },
  { id: 'maritimo', query: 'Estádio do Marítimo, Funchal', senior: ['Maritimo', 'Marítimo', 'CS Marítimo'], youth: ['Maritimo', 'Marítimo'], names: ['Estádio do Marítimo', 'Estádio dos Barreiros'] },
  { id: 'barcelos', query: 'Estádio Cidade de Barcelos', senior: ['Gil Vicente'], names: ['Estádio Cidade de Barcelos'] },
  { id: 'guimaraes', query: 'Estádio D. Afonso Henriques, Guimarães', senior: ['Vitoria Guimaraes', 'Vitória Guimarães', 'Vitória SC'], names: ['Estádio D. Afonso Henriques'] },
  { id: 'sao-miguel', query: 'Estádio de São Miguel, Ponta Delgada', senior: ['Santa Clara', 'CD Santa Clara'], youth: ['Santa Clara'], names: ['Estádio de São Miguel'] },
  { id: 'alverca', query: 'Estádio do Futebol Clube de Alverca', senior: ['Alverca', 'FC Alverca'], youth: ['FC Alverca', 'Alverca'], names: ['Complexo Desportivo do FC Alverca'] },
  { id: 'estrela', query: 'Estádio José Gomes, Amadora', senior: ['Estrela', 'Estrela da Amadora', 'CF Estrela da Amadora'], names: ['Estádio José Gomes'] },
  { id: 'famalicao', query: 'Estádio Municipal 22 de Junho, Vila Nova de Famalicão', senior: ['FC Famalicão', 'Famalicão'], names: ['Estádio Municipal 22 de Junho'] },
  { id: 'choupana', query: 'Estádio da Madeira, Funchal', senior: ['CD Nacional', 'Nacional'], youth: ['Nacional', 'CD Nacional'], names: ['Estádio da Madeira', 'Estádio da Choupana'] },
  { id: 'braga', query: 'Estádio Municipal de Braga', senior: ['Sporting Braga', 'SC Braga', 'Braga'], names: ['Estádio Municipal de Braga'] },
  { id: 'tondela', query: 'Estádio João Cardoso, Tondela', senior: ['CD Tondela', 'Tondela'], names: ['Estádio João Cardoso'] },
  { id: 'rio-ave', query: 'Estádio do Rio Ave Futebol Clube, Vila do Conde', senior: ['Rio Ave'], names: ['Estádio do Rio Ave FC', 'Estádio dos Arcos'] },
  { id: 'pina-manique', query: 'Estádio Pina Manique, Lisboa', youth: ['Casa Pia AC', 'Casa Pia'], names: ['Estádio Pina Manique'] },
  { id: 'moreirense', query: 'Estádio Comendador Joaquim de Almeida Freitas', senior: ['Moreirense'], names: ['Estádio Comendador Joaquim de Almeida Freitas'] },
  { id: 'carlos-salema', query: 'Estádio Engenheiro Carlos Salema, Lisboa', youth: ['Oriental'], names: ['Estádio Engenheiro Carlos Salema'] },
  { id: 'mafra', query: 'Estádio Municipal de Mafra', youth: ['CD Mafra', 'Mafra'], names: ['Estádio Municipal de Mafra'] },
  { id: 'manuel-marques', query: 'Estádio Manuel Marques, Torres Vedras', youth: ['Torreense', 'SCU Torreense'], senior: ['Torreense'], names: ['Estádio Manuel Marques', 'Complexo Desportivo Municipal Manuel Marques'] },
  { id: 'bonfim', query: 'Estádio do Bonfim, Setúbal', youth: ['Vitória FC', 'Vitoria Setubal'], senior: ['Vitoria Setubal', 'Vitória FC'], names: ['Estádio do Bonfim'] },
  { id: 'medideira', query: 'Estádio da Medideira, Amora', youth: ['Amora FC', 'Amora'], names: ['Estádio da Medideira'] },
  { id: 'campo-da-mata', query: 'Campo da Mata, Caldas da Rainha', youth: ['Caldas SC', 'Caldas'], names: ['Campo da Mata'] },
  { id: 'penha', query: 'Estádio Municipal da Penha', names: ['Estádio Municipal da Penha'] },
  { id: 'ud-leiria-academia', query: 'Academia de Futebol Juvenil da UD Leiria', names: ['Academia de Futebol Juvenil da UD Leiria'] },
  { id: 'jamor', query: 'Estádio Nacional, Oeiras', names: ['Estádio do Jamor', 'Estádio Nacional', 'Estádio Nacional do Jamor'] },
  { id: 'san-siro', query: 'Stadio Giuseppe Meazza, Milano', senior: ['AC Milan', 'Inter'], names: ['San Siro', 'Stadio Giuseppe Meazza'] },
  { id: 'doosan-arena', query: 'Doosan Arena, Plzeň', senior: ['FC Viktoria Plzen', 'Viktoria Plzen'], names: ['Doosan Arena'] },
  { id: 'goffert', query: 'Goffertstadion, Nijmegen', senior: ['N.E.C.', 'NEC Nijmegen'], names: ['Goffertstadion', 'Goffertstadion, Stadionplein 1, Nijmegen'] },
  { id: 'gsp', query: 'GSP Stadium, Nicosia', senior: ['Omonia Nicosia', 'APOEL'], names: ['GSP', 'GSP Stadium'] },
  { id: 'afas-stadion', query: 'AFAS Stadion, Alkmaar', senior: ['AZ', 'AZ Alkmaar'], names: ['AFAS Stadion'] },
  { id: 'stelios-kyriakides', query: 'Stelios Kyriakides, Pafos', youth: ['Pafos FC'], senior: ['Pafos FC'], names: ['Stelios Kyriakides Stadium'] },
  { id: 'maksimir', query: 'Stadion Maksimir, Zagreb', senior: ['Dinamo Zagreb'], names: ['Stadion Maksimir'] },
  // Mundial 2026 (Seleção): o feed fixtur.es só dá o nome curto do estádio.
  { id: 'nrg-stadium', query: 'NRG Stadium, Houston', names: ['NRG Stadium', 'NRG'] },
  { id: 'hard-rock-stadium', query: 'Hard Rock Stadium, Miami Gardens', names: ['Hard Rock Stadium', 'Hard Rock'] },
  { id: 'bmo-field', query: 'BMO Field, Toronto', names: ['BMO Field'] },
  { id: 'att-stadium', query: 'AT&T Stadium, Arlington', names: ['AT&T Stadium', 'AT&T'] },
];

const ACCEPT = new Set(['stadium', 'pitch', 'sports_centre', 'track', 'sports_hall']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=pt&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'MatiasSports/0.1 (personal app; venue geocoding, run manually)' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const list = await res.json();
  return list.find((r) => ACCEPT.has(r.type) || r.category === 'leisure') || null;
}

async function main() {
  const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : { venues: {} };
  const venues = {};
  for (const v of VENUES) {
    const cached = prev.venues[v.id];
    let geo = v.override || (cached && cached.query === v.query ? cached : null);
    if (!geo) {
      await sleep(1100);
      try {
        const r = await geocode(v.query);
        if (r) {
          geo = { lat: Number(Number(r.lat).toFixed(5)), lon: Number(Number(r.lon).toFixed(5)), osm: r.display_name, query: v.query, source: 'nominatim' };
          console.log(`OK   ${v.id.padEnd(22)} ${geo.lat},${geo.lon}  ${r.display_name.slice(0, 90)}`);
        } else {
          console.log(`MISS ${v.id.padEnd(22)} (sem recinto desportivo para "${v.query}")`);
        }
      } catch (e) {
        console.log(`ERR  ${v.id.padEnd(22)} ${e.message}`);
      }
    }
    if (geo) {
      venues[v.id] = {
        name: v.names?.[0] ?? v.query.split(',')[0],
        lat: geo.lat,
        lon: geo.lon,
        osm: geo.osm,
        query: geo.query ?? v.query,
        source: geo.source ?? 'manual',
        senior: v.senior ?? [],
        youth: v.youth ?? [],
        names: v.names ?? [],
      };
    }
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), attribution: '© OpenStreetMap contributors (Nominatim)', venues }, null, 2) + '\n');
  console.log(`\n${Object.keys(venues).length}/${VENUES.length} recintos em ${path.relative(process.cwd(), OUT)}`);
}

main();
