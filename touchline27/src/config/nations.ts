/** The 114 sides of World Rugby's men's ranking, best first: what they are called, how strong they are and what they wear. */

export interface Kit {
  shirt: string;
  /** Trim on cuffs, hoops or stripes. */
  accent: string;
  pattern: 'plain' | 'hoops' | 'stripes';
  collar: string;
  shorts: string;
  socks: string;
  number: string;
}
/** How many of a hundred players have each of the six skin tones, darkest first. For those whose own tone nobody has written down. */
export type Faces = readonly [number, number, number, number, number, number];
const MIXED: Faces = [8, 14, 16, 12, 14, 36], WHITE: Faces = [1, 2, 2, 3, 14, 78], NORTHERN: Faces = [2, 4, 6, 8, 12, 68], SOUTHERN: Faces = [0, 0, 1, 6, 38, 55], OLIVE: Faces = [0, 1, 4, 20, 50, 25], LATIN: Faces = [1, 4, 18, 35, 28, 14];
const AFRICAN: Faces = [48, 48, 4, 0, 0, 0], CARIBBEAN: Faces = [26, 40, 18, 5, 1, 10], MELANESIAN: Faces = [40, 48, 12, 0, 0, 0], FIJIAN: Faces = [12, 56, 28, 4, 0, 0], ISLAND: Faces = [0, 4, 50, 38, 6, 2];
const INDIAN: Faces = [2, 20, 42, 30, 6, 0], MALAGASY: Faces = [10, 38, 36, 14, 2, 0], CREOLE: Faces = [6, 14, 22, 16, 10, 32];
/** Countries where many have the features of East Asia. */
export const ASIAN: Faces = [0, 0, 3, 22, 72, 3], TROPIC: Faces = [0, 2, 24, 46, 26, 2], STEPPE: Faces = [0, 0, 1, 12, 57, 30];

/** Points in the ranking of 28 December 2026. `flag` is a file of flag-icons. A kit is shirt, trim, shorts and socks, and hoops or stripes. National colours only: no crests, sponsors or maker's marks. */
type Row = readonly [code: string, name: string, flag: string, points: number, faces: Faces, kit: string];
const ROWS = [
  ['FRA', 'France', 'fr', 90.6, MIXED, '#1F3F94 #F2F2EE #F2F2EE #C8202F'],
  ['IRE', 'Ireland', 'ie', 90.4, WHITE, '#0B7A43 #F2F2EE #F2F2EE #0B7A43'],
  ['NZL', 'New Zealand', 'nz', 90.2, MIXED, '#111214 #F4F4F4 #111214 #111214'],
  ['RSA', 'South Africa', 'za', 89.2, MIXED, '#076A32 #FFCF48 #F2F2EE #076A32'],
  ['ENG', 'England', 'gb-eng', 87.5, MIXED, '#F4F4F1 #C8202F #F4F4F1 #1B2A4A'],
  ['SCO', 'Scotland', 'gb-sct', 83.9, WHITE, '#1A2B57 #F2F2EE #F2F2EE #1A2B57'],
  ['ARG', 'Argentina', 'ar', 83.0, SOUTHERN, '#7DBBE6 #F6F6F3 #F6F6F3 #7DBBE6 hoops'],
  ['AUS', 'Australia', 'au', 82.5, MIXED, '#F2B632 #0B5B3B #0B5B3B #F2B632'],
  ['WAL', 'Wales', 'gb-wls', 79.6, WHITE, '#C4122F #F2F2EE #F2F2EE #C4122F'],
  ['FIJ', 'Fiji', 'fj', 77.2, FIJIAN, '#F4F4F1 #111214 #111214 #F4F4F1'],
  ['ITA', 'Italy', 'it', 76.4, WHITE, '#2F7BC4 #F2F2EE #F2F2EE #2F7BC4'],
  ['GEO', 'Georgia', 'ge', 74.9, SOUTHERN, '#7A1424 #F2F2EE #7A1424 #7A1424'],
  ['JPN', 'Japan', 'jp', 74.3, ASIAN, '#D01F36 #F4F4F1 #F4F4F1 #D01F36 hoops'],
  ['SAM', 'Samoa', 'ws', 68.9, ISLAND, '#1C4FA1 #F2F2EE #F2F2EE #1C4FA1'],
  ['POR', 'Portugal', 'pt', 68.2, SOUTHERN, '#B5162B #0F6B3E #0F6B3E #B5162B'],
  ['USA', 'USA', 'us', 67.8, MIXED, '#1B2F5B #C8202F #F2F2EE #1B2F5B'],
  ['CHI', 'Chile', 'cl', 67.1, SOUTHERN, '#D2232E #F2F2EE #1E3F8C #F2F2EE'],
  ['TGA', 'Tonga', 'to', 66.0, ISLAND, '#C3142B #F4F4F1 #F4F4F1 #C3142B'],
  ['ESP', 'Spain', 'es', 65.2, SOUTHERN, '#C61A27 #F4C430 #1D2C57 #C61A27'],
  ['URU', 'Uruguay', 'uy', 65.2, SOUTHERN, '#6EB1E1 #111214 #111214 #6EB1E1'],
  ['CAN', 'Canada', 'ca', 64.2, NORTHERN, '#D21F2F #F4F4F1 #111214 #D21F2F'],
  ['BEL', 'Belgium', 'be', 62.0, WHITE, '#1A1A1C #F5C518 #1A1A1C #C8202F'],
  ['ROU', 'Romania', 'ro', 60.4, WHITE, '#F5CF1D #1B3F94 #1B3F94 #C8202F'],
  ['HKG', 'Hong Kong China', 'hk', 58.0, MIXED, '#C2182B #F2F2EE #1A2B57 #C2182B'],
  ['ZIM', 'Zimbabwe', 'zw', 57.6, AFRICAN, '#0E7A3B #F5C518 #F2F2EE #0E7A3B hoops'],
  ['NED', 'Netherlands', 'nl', 56.4, WHITE, '#F06A1D #F2F2EE #F2F2EE #F06A1D'],
  ['NAM', 'Namibia', 'na', 56.0, MIXED, '#1E4F9E #D21F2F #F2F2EE #1E4F9E'],
  ['CZE', 'Czechia', 'cz', 55.4, WHITE, '#C8202F #F2F2EE #1D3F87 #C8202F'],
  ['SUI', 'Switzerland', 'ch', 53.5, WHITE, '#D3202F #F4F4F1 #F4F4F1 #D3202F'],
  ['POL', 'Poland', 'pl', 52.8, WHITE, '#F4F4F1 #D21F3C #D21F3C #F4F4F1'],
  ['PAR', 'Paraguay', 'py', 52.2, LATIN, '#D22B2B #F4F4F1 #21468B #D22B2B stripes'],
  ['RUS', 'Russia', 'ru', 52.1, WHITE, '#C6212E #1E3F8C #F2F2EE #1E3F8C'],
  ['BRA', 'Brazil', 'br', 51.5, LATIN, '#F7D21E #0C8A45 #1F3F94 #F4F4F1'],
  ['KEN', 'Kenya', 'ke', 50.1, AFRICAN, '#B3202B #0F6B3E #111214 #B3202B'],
  ['MEX', 'Mexico', 'mx', 50.0, LATIN, '#0C6B45 #F2F2EE #F2F2EE #C8202F'],
  ['GER', 'Germany', 'de', 49.8, WHITE, '#151517 #D9252E #151517 #E8B923'],
  ['SWE', 'Sweden', 'se', 49.5, WHITE, '#F7CE2B #1B5FA8 #1B5FA8 #F7CE2B'],
  ['MLT', 'Malta', 'mt', 49.3, SOUTHERN, '#C41E3A #F4F4F1 #F4F4F1 #C41E3A'],
  ['KOR', 'Korea', 'kr', 49.3, ASIAN, '#D3283B #1F3F94 #F4F4F1 #1F3F94'],
  ['TUN', 'Tunisia', 'tn', 49.2, OLIVE, '#D0202E #F4F4F1 #F4F4F1 #D0202E'],
  ['MAR', 'Morocco', 'ma', 47.5, OLIVE, '#A81C2B #0D6B40 #0D6B40 #A81C2B'],
  ['UAE', 'United Arab Emirates', 'ae', 47.4, MIXED, '#F4F4F1 #D21F2F #111214 #0E7A3B'],
  ['COL', 'Colombia', 'co', 47.1, LATIN, '#F8D12A #1B3F94 #1B3F94 #C8202F'],
  ['CAY', 'Cayman Islands', 'ky', 46.5, CARIBBEAN, '#1D3C84 #D21F2F #1D3C84 #F2F2EE'],
  ['PHI', 'Philippines', 'ph', 46.4, TROPIC, '#1C48A0 #F5C518 #F2F2EE #C8202F'],
  ['ALG', 'Algeria', 'dz', 45.8, OLIVE, '#F4F4F1 #0C7A45 #0C7A45 #F4F4F1'],
  ['MAD', 'Madagascar', 'mg', 45.8, MALAGASY, '#D2283A #F4F4F1 #0C8A50 #F4F4F1'],
  ['SEN', 'Senegal', 'sn', 45.7, AFRICAN, '#0E8A4A #F5D21D #F5D21D #C8202F'],
  ['SRI', 'Sri Lanka', 'lk', 45.5, INDIAN, '#0E5B3C #F0B323 #1C2F5B #0E5B3C'],
  ['UGA', 'Uganda', 'ug', 45.1, AFRICAN, '#17171A #F5C518 #17171A #C8202F hoops'],
  ['UKR', 'Ukraine', 'ua', 45.0, WHITE, '#F7D12A #1C5FB0 #1C5FB0 #F7D12A'],
  ['TTO', 'Trinidad & Tobago', 'tt', 44.3, CARIBBEAN, '#C61D2D #111214 #111214 #C61D2D'],
  ['CRO', 'Croatia', 'hr', 43.6, WHITE, '#F4F4F1 #D21F2F #1D3F87 #D21F2F hoops'],
  ['LUX', 'Luxembourg', 'lu', 43.1, WHITE, '#D8283A #7CC0E8 #F2F2EE #D8283A'],
  ['LTU', 'Lithuania', 'lt', 42.4, WHITE, '#0D6E43 #F6C61E #0D6E43 #C8202F'],
  ['MDA', 'Moldova', 'md', 41.1, WHITE, '#1D49A0 #F6C61E #C8202F #1D49A0'],
  ['MAS', 'Malaysia', 'my', 40.9, TROPIC, '#F6CC1F #1A1A3C #1A1A3C #F6CC1F'],
  ['ISR', 'Israel', 'il', 40.5, OLIVE, '#F4F4F1 #1D55B0 #1D55B0 #F4F4F1'],
  ['BAR', 'Barbados', 'bb', 40.4, CARIBBEAN, '#1B3F94 #F6C61E #111214 #1B3F94'],
  ['TPE', 'Chinese Taipei', 'tw', 40.3, ASIAN, '#1F4DA6 #F4F4F1 #F4F4F1 #1F4DA6'],
  ['DEN', 'Denmark', 'dk', 40.1, WHITE, '#C9152F #F4F4F1 #F4F4F1 #C9152F'],
  ['JAM', 'Jamaica', 'jm', 40.0, CARIBBEAN, '#F6C81E #0C7A45 #111214 #0C7A45'],
  ['AUT', 'Austria', 'at', 39.6, WHITE, '#D3202F #F4F4F1 #F4F4F1 #D3202F hoops'],
  ['LAT', 'Latvia', 'lv', 39.6, WHITE, '#8E1F32 #F4F4F1 #F4F4F1 #8E1F32'],
  ['ZAM', 'Zambia', 'zm', 39.2, AFRICAN, '#0F7A40 #EE7A22 #111214 #0F7A40'],
  ['COK', 'Cook Islands', 'ck', 39.1, ISLAND, '#0F6B45 #F2F2EE #F2F2EE #0F6B45'],
  ['CIV', "Côte d'Ivoire", 'ci', 39.1, AFRICAN, '#F07D23 #0E8A50 #F2F2EE #0E8A50'],
  ['KAZ', 'Kazakhstan', 'kz', 38.1, STEPPE, '#2AA5C9 #F6CF2A #2AA5C9 #F6CF2A'],
  ['BER', 'Bermuda', 'bm', 37.7, CARIBBEAN, '#1C3A7A #E46AA0 #1C3A7A #C8202F'],
  ['SRB', 'Serbia', 'rs', 37.7, WHITE, '#C62638 #1D3F87 #1D3F87 #F2F2EE'],
  ['THA', 'Thailand', 'th', 37.5, TROPIC, '#20315F #C8202F #F2F2EE #20315F'],
  ['SGP', 'Singapore', 'sg', 37.3, TROPIC, '#D9263A #F4F4F1 #F4F4F1 #D9263A stripes'],
  ['BOT', 'Botswana', 'bw', 36.9, AFRICAN, '#6DB3DD #111214 #111214 #6DB3DD hoops'],
  ['GUY', 'Guyana', 'gy', 36.8, CARIBBEAN, '#0E8245 #F6CF2A #111214 #C8202F'],
  ['NGR', 'Nigeria', 'ng', 36.8, AFRICAN, '#0D8048 #F4F4F1 #F4F4F1 #0D8048'],
  ['VEN', 'Venezuela', 've', 36.8, LATIN, '#7A1F33 #F6C61E #1D3F87 #7A1F33'],
  ['BUL', 'Bulgaria', 'bg', 36.8, WHITE, '#F4F4F1 #0D8A55 #0D8A55 #C8202F'],
  ['FIN', 'Finland', 'fi', 36.4, WHITE, '#F4F4F1 #1B4FA0 #1B4FA0 #F4F4F1'],
  ['PER', 'Peru', 'pe', 35.8, LATIN, '#F4F4F1 #D21F2F #F4F4F1 #D21F2F stripes'],
  ['AND', 'Andorra', 'ad', 34.6, SOUTHERN, '#1E3F9A #F6CF2A #C8202F #1E3F9A'],
  ['GHA', 'Ghana', 'gh', 34.4, AFRICAN, '#F4F4F1 #111214 #C8202F #0E7A3B'],
  ['VIN', 'St Vincent and the Grenadines', 'vc', 33.6, CARIBBEAN, '#F5D32B #1C55A8 #1C55A8 #0E8A4A'],
  ['SLO', 'Slovenia', 'si', 33.5, WHITE, '#1F6FB8 #F4F4F1 #F4F4F1 #1F6FB8'],
  ['TUR', 'Turkey', 'tr', 32.7, OLIVE, '#D31F2C #F4F4F1 #D31F2C #F4F4F1'],
  ['HUN', 'Hungary', 'hu', 31.3, WHITE, '#B9202F #0E7045 #F4F4F1 #0E7045'],
  ['IND', 'India', 'in', 31.2, INDIAN, '#1D5FC0 #F28A2A #1C2F5B #1D5FC0'],
  ['BUR', 'Burkina Faso', 'bf', 31.1, AFRICAN, '#0E8048 #D21F2F #D21F2F #0E8048'],
  ['GUM', 'Guam', 'gu', 30.5, TROPIC, '#1B2F66 #C8202F #1B2F66 #1B2F66'],
  ['QAT', 'Qatar', 'qa', 30.3, MIXED, '#741B38 #F4F4F1 #F4F4F1 #741B38'],
  ['LES', 'Lesotho', 'ls', 30.3, AFRICAN, '#1D4FA3 #0E8A4A #F4F4F1 #1D4FA3'],
  ['IRI', 'Iran', 'ir', 30.0, OLIVE, '#F4F4F1 #0E8A4A #F4F4F1 #C8202F'],
  ['CRC', 'Costa Rica', 'cr', 29.0, LATIN, '#C8202F #1D3F94 #1D3F94 #F4F4F1'],
  ['CHN', 'China', 'cn', 28.9, ASIAN, '#D61F26 #F7D01E #D61F26 #D61F26'],
  ['BIH', 'Bosnia & Herzegovina', 'ba', 28.4, WHITE, '#1D3F94 #F6CF2A #F4F4F1 #1D3F94'],
  ['PNG', 'Papua New Guinea', 'pg', 27.7, MELANESIAN, '#C41F2B #F6C61E #111214 #C41F2B'],
  ['LCA', 'St Lucia', 'lc', 27.6, CARIBBEAN, '#5CB4E4 #F6CF2A #111214 #5CB4E4'],
  ['BAH', 'Bahamas', 'bs', 27.5, CARIBBEAN, '#12A0B8 #F6CF2A #111214 #12A0B8'],
  ['UZB', 'Uzbekistan', 'uz', 25.3, STEPPE, '#1D8FC4 #F4F4F1 #F4F4F1 #0E8A4A'],
  ['SWZ', 'Eswatini', 'sz', 25.1, AFRICAN, '#2A56B0 #C8202F #F6CF2A #2A56B0'],
  ['RWA', 'Rwanda', 'rw', 24.7, AFRICAN, '#2A9AD6 #F6CF2A #0E7A45 #2A9AD6'],
  ['MRI', 'Mauritius', 'mu', 24.6, CREOLE, '#C8202F #F6CF2A #1D3F94 #0E8A4A'],
  ['NOR', 'Norway', 'no', 24.5, WHITE, '#C61F33 #1C2F66 #F4F4F1 #1C2F66'],
  ['PAK', 'Pakistan', 'pk', 24.1, INDIAN, '#0B5A3A #F4F4F1 #F4F4F1 #0B5A3A'],
  ['NEP', 'Nepal', 'np', 24.0, INDIAN, '#C4183C #1D3F94 #1D3F94 #C4183C'],
  ['LAO', 'Laos', 'la', 23.4, TROPIC, '#C8202F #1D3F87 #1D3F87 #C8202F hoops'],
  ['CMR', 'Cameroon', 'cm', 23.1, AFRICAN, '#0D7A48 #F6CF2A #C8202F #F6CF2A'],
  ['NIU', 'Niue', 'nu', 22.6, ISLAND, '#F6D21F #1D3F87 #1D3F87 #F6D21F'],
  ['BDI', 'Burundi', 'bi', 19.2, AFRICAN, '#CC2030 #F4F4F1 #0E8A4A #CC2030'],
  ['SOL', 'Solomon Islands', 'sb', 18.0, MELANESIAN, '#1D5FB4 #F6CF2A #0E6B3E #1D5FB4'],
  ['INA', 'Indonesia', 'id', 15.9, TROPIC, '#CE1F2B #F4F4F1 #F4F4F1 #CE1F2B stripes'],
  ['MON', 'Monaco', 'mc', 11.2, WHITE, '#D22030 #F4F4F1 #F4F4F1 #F4F4F1 hoops'],
  ['GRE', 'Greece', 'gr', 10.5, SOUTHERN, '#2A66B8 #F4F4F1 #F4F4F1 #2A66B8 hoops'],
  ['VAN', 'Vanuatu', 'vu', 9.3, MELANESIAN, '#0E7A45 #F6CF2A #111214 #C8202F'],
  ['ASA', 'American Samoa', 'as', 7.5, ISLAND, '#1C2F66 #F4F4F1 #C8202F #1C2F66'],
] as const satisfies readonly Row[];

export type Nation = (typeof ROWS)[number][0];
export interface Country { readonly code: Nation; readonly name: string; readonly flag: string; readonly points: number; readonly faces: Faces; readonly kit: Kit }

/** How bright a colour is, 0 to 1. */
export function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** How far apart two colours are in brightness, 1 to 21, as the web accessibility rules define it. */
export function contrast(a: string, b: string): number { const [x, y] = [luminance(a), luminance(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
/** The trim if it can be read on the shirt, and otherwise black or white. */
export const numberOn = (shirt: string, trim: string): string => contrast(shirt, trim) >= 3 ? trim : contrast(shirt, '#F4F4F1') >= 3 ? '#F4F4F1' : '#111214';

const kitFrom = (text: string): Kit => {
  const [shirt, accent, shorts, socks, pattern = 'plain'] = text.split(' ');
  return { shirt, accent, pattern: pattern as Kit['pattern'], collar: accent, shorts, socks, number: numberOn(shirt, accent) };
};
export const COUNTRIES: readonly Country[] = Object.freeze(ROWS.map(([code, name, flag, points, faces, kit]) => Object.freeze({ code, name, flag, points, faces, kit: Object.freeze(kitFrom(kit)) })));
const BY_CODE = new Map<string, Country>(COUNTRIES.map(c => [c.code, c]));
export const isNation = (value: unknown): value is Nation => typeof value === 'string' && BY_CODE.has(value);
export const country = (code: Nation): Country => BY_CODE.get(code)!;
