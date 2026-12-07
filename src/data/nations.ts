import { normName } from './venues';

// Selecções nacionais: nome do feed (inglês) → nome em português e código da
// bandeira (public/brand/flags, flag-icons 1x1, MIT). Todas as da UEFA e as
// principais do resto do mundo. Desconhecidas ficam como vêm e sem bandeira.

const NATIONS: Record<string, [pt: string, code: string]> = {
  // UEFA
  Albania: ['Albânia', 'al'], Andorra: ['Andorra', 'ad'], Armenia: ['Arménia', 'am'], Austria: ['Áustria', 'at'],
  Azerbaijan: ['Azerbaijão', 'az'], Belarus: ['Bielorrússia', 'by'], Belgium: ['Bélgica', 'be'],
  'Bosnia and Herzegovina': ['Bósnia', 'ba'], Bulgaria: ['Bulgária', 'bg'], Croatia: ['Croácia', 'hr'],
  Cyprus: ['Chipre', 'cy'], 'Czech Republic': ['Chéquia', 'cz'], Czechia: ['Chéquia', 'cz'], Denmark: ['Dinamarca', 'dk'],
  England: ['Inglaterra', 'gb-eng'], Estonia: ['Estónia', 'ee'], 'Faroe Islands': ['Ilhas Faroé', 'fo'],
  Finland: ['Finlândia', 'fi'], France: ['França', 'fr'], Georgia: ['Geórgia', 'ge'], Germany: ['Alemanha', 'de'],
  Gibraltar: ['Gibraltar', 'gi'], Greece: ['Grécia', 'gr'], Hungary: ['Hungria', 'hu'], Iceland: ['Islândia', 'is'],
  Ireland: ['Irlanda', 'ie'], 'Republic of Ireland': ['Irlanda', 'ie'], Israel: ['Israel', 'il'], Italy: ['Itália', 'it'],
  Kazakhstan: ['Cazaquistão', 'kz'], Kosovo: ['Kosovo', 'xk'], Latvia: ['Letónia', 'lv'], Liechtenstein: ['Liechtenstein', 'li'],
  Lithuania: ['Lituânia', 'lt'], Luxembourg: ['Luxemburgo', 'lu'], Malta: ['Malta', 'mt'], Moldova: ['Moldávia', 'md'],
  Montenegro: ['Montenegro', 'me'], Netherlands: ['Países Baixos', 'nl'], 'North Macedonia': ['Macedónia do Norte', 'mk'],
  'Northern Ireland': ['Irlanda do Norte', 'gb-nir'], Norway: ['Noruega', 'no'], Poland: ['Polónia', 'pl'],
  Portugal: ['Portugal', 'pt'], Romania: ['Roménia', 'ro'], Russia: ['Rússia', 'ru'], 'San Marino': ['São Marino', 'sm'],
  Scotland: ['Escócia', 'gb-sct'], Serbia: ['Sérvia', 'rs'], Slovakia: ['Eslováquia', 'sk'], Slovenia: ['Eslovénia', 'si'],
  Spain: ['Espanha', 'es'], Sweden: ['Suécia', 'se'], Switzerland: ['Suíça', 'ch'], Turkey: ['Turquia', 'tr'],
  Türkiye: ['Turquia', 'tr'], Ukraine: ['Ucrânia', 'ua'], Wales: ['País de Gales', 'gb-wls'],
  // Resto do mundo
  Algeria: ['Argélia', 'dz'], Angola: ['Angola', 'ao'], Argentina: ['Argentina', 'ar'], Australia: ['Austrália', 'au'],
  Bolivia: ['Bolívia', 'bo'], Brazil: ['Brasil', 'br'], Cameroon: ['Camarões', 'cm'], Canada: ['Canadá', 'ca'],
  'Cape Verde': ['Cabo Verde', 'cv'], Chile: ['Chile', 'cl'], China: ['China', 'cn'], Colombia: ['Colômbia', 'co'],
  'Costa Rica': ['Costa Rica', 'cr'], 'DR Congo': ['RD Congo', 'cd'], Ecuador: ['Equador', 'ec'], Egypt: ['Egito', 'eg'],
  Ghana: ['Gana', 'gh'], 'Guinea-Bissau': ['Guiné-Bissau', 'gw'], Iran: ['Irão', 'ir'], Iraq: ['Iraque', 'iq'],
  'Ivory Coast': ['Costa do Marfim', 'ci'], Jamaica: ['Jamaica', 'jm'], Japan: ['Japão', 'jp'], Jordan: ['Jordânia', 'jo'],
  Mali: ['Mali', 'ml'], Mexico: ['México', 'mx'], Morocco: ['Marrocos', 'ma'], Mozambique: ['Moçambique', 'mz'],
  'New Zealand': ['Nova Zelândia', 'nz'], Nigeria: ['Nigéria', 'ng'], Panama: ['Panamá', 'pa'], Paraguay: ['Paraguai', 'py'],
  Peru: ['Peru', 'pe'], Qatar: ['Catar', 'qa'], 'Saudi Arabia': ['Arábia Saudita', 'sa'], Senegal: ['Senegal', 'sn'],
  'South Africa': ['África do Sul', 'za'], 'South Korea': ['Coreia do Sul', 'kr'], Tunisia: ['Tunísia', 'tn'],
  'United Arab Emirates': ['Emirados Árabes Unidos', 'ae'], 'United States': ['Estados Unidos', 'us'], USA: ['Estados Unidos', 'us'],
  Uruguay: ['Uruguai', 'uy'], Uzbekistan: ['Usbequistão', 'uz'], Venezuela: ['Venezuela', 've'],
};

/** Nome do feed → português; desconhecidos ficam como vêm. */
export const countryPt = (n: string) => NATIONS[n]?.[0] ?? n;

const flagByName = new Map<string, string>();
for (const [en, [pt, code]] of Object.entries(NATIONS)) {
  flagByName.set(normName(pt), code);
  flagByName.set(normName(en), code);
}

/** Código da bandeira de uma selecção pelo nome (PT ou inglês). */
export function nationCode(name?: string): string | undefined {
  return name ? flagByName.get(normName(name)) : undefined;
}

/** Bandeira redonda de uma selecção, se conhecida (Portugal tem o emblema próprio). */
export function nationFlag(name?: string): string | undefined {
  const c = nationCode(name);
  return c ? `/brand/flags/${c}.svg` : undefined;
}

export const NATION_CODES = [...new Set(Object.values(NATIONS).map(([, c]) => c))];