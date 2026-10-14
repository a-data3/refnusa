// Purchasing power: a monthly minimum wage against a PIHPS price per kg. Pure functions, no DOM, used by the map
// in the browser and by the page builders in Node.
export const PP_ITEMS = [
  { code: 'beras', name: 'Beras' },
  { code: 'telur_ayam', name: 'Telur ayam' },
  { code: 'daging_ayam', name: 'Daging ayam' },
  { code: 'gula_pasir', name: 'Gula pasir' },
  { code: 'minyak_goreng', name: 'Minyak goreng' }
];
// Whole kilograms the wage buys at that price, rounded down; null without a usable wage or price.
export const unitsFor = (wage, price) => (wage > 0 && price > 0 ? Math.floor(wage / price) : null);
// The wage as a multiple of the poverty line, one decimal, rounded down; null without a usable wage or line.
// The PIHPS row to price rice with: traditional market if the province reports one, else the modern market (as the region pages do).
export const pickRice = (trad, modern, code) => { const t = trad?.get(code); if (t) return { ...t, market: 'tradisional' }; const m = modern?.get(code); return m ? { ...m, market: 'modern' } : null; };
export const timesFor = (wage, line) => (wage > 0 && line > 0 ? Math.floor((wage * 10) / line) / 10 : null);
export const PP_METHOD = 'Upah minimum per bulan dibagi harga per kilogram PIHPS Nasional (Bank Indonesia) di pasar tradisional, angka provinsi pada hari pengamatan; hasil dibulatkan ke bawah.';
export const PP_CAVEAT = 'Ini perbandingan dua angka resmi, bukan perkiraan biaya hidup. Harga adalah angka provinsi pada satu hari, bukan harga di kabupaten atau kota ini, dan upah minimum adalah upah bruto sebelum potongan.';
export const COMPARE_CAVEAT = 'Selisih upah bukan saran untuk pindah kerja atau tempat tinggal.';
