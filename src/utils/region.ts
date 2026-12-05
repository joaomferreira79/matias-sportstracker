// Portugal = continente + Madeira + Açores. Tudo o resto é "Fora de Portugal".
export type Region = 'continente' | 'madeira' | 'acores' | 'fora';

const REGION_BOXES: [Exclude<Region, 'fora'>, [number, number, number, number]][] = [
  ['continente', [-9.7, 36.8, -6.0, 42.3]],
  ['madeira', [-17.4, 32.3, -16.1, 33.2]],
  ['acores', [-31.6, 36.8, -24.7, 40.0]],
];

export const regionOf = (lat: number, lon: number): Region =>
  REGION_BOXES.find(([, [w, s, e, n]]) => lon >= w && lon <= e && lat >= s && lat <= n)?.[0] ?? 'fora';
