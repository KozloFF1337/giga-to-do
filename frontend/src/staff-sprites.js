// Staff look catalog: recolored variants of the six Pixel Agents base sprites.
// Girls are built only from the base with a dress and long hair; boys from the
// other five bases. A staff member's gender selects the list, so a female name
// can never get a boy sprite (and vice versa). Vendor files stay untouched.

// Color groups of each base sprite (from assets.json); unlisted colors (eyes,
// outlines, shoes) keep their original value.
const BASES = [
  { hair: ['#32191D', '#B18649', '#8F6439', '#6D4726', '#341F20', '#6F4A2A'], skin: ['#E9A384', '#C5896E', '#FBBF97', '#FFD8B2', '#E29878'],
    top: ['#1164A9', '#114978', '#0F406A', '#071C2E'], bottom: [] },
  { hair: ['#7E4B29', '#E39F5A', '#F1C084', '#BE7743'], skin: ['#E9A384', '#FBBF97', '#FFD8B2', '#E29878', '#C5896E', '#BD8068'],
    top: ['#101010', '#2B2B2B', '#252525', '#1A1A1A'], bottom: [] },
  { hair: ['#181616', '#221E1E', '#282423', '#2B2827', '#252120', '#1B1A19'], skin: ['#5F4132', '#493227', '#593B2C', '#75503D', '#865E4C'],
    top: ['#56110E', '#E8741B', '#F67D20', '#8B1A16', '#E1721D', '#A91D18', '#741713', '#E87218', '#592700', '#FF8B31'], bottom: ['#111528', '#343D5A', '#23294D', '#49557E'] },
  { hair: ['#B0A6A3', '#DACCC9', '#F0E1DE', '#FFF1EF', '#E9D7D4', '#BFB6B3'], skin: ['#B67352', '#8C583F', '#AC6847', '#FFA77C', '#E08D64'],
    top: ['#EEEEEE', '#BDBDBD', '#D4D4D4'], bottom: ['#3C314F', '#D2B48E', '#796064', '#AC9082'] },
  { hair: ['#2F160F', '#69451B', '#57351A', '#432415', '#421B19', '#442414'], skin: ['#E9A384', '#C5896E', '#E29878', '#FFD8B2', '#FBBF97', '#BD8068'],
    top: ['#EEEEEE', '#BDBDBD', '#D4D4D4'], bottom: ['#0F406A', '#114978', '#071C2E'] },
  { hair: ['#0E0E0E', '#202020', '#414141', '#131313', '#303030', '#373737', '#282828'], skin: ['#FCD6C4', '#FFEDE5', '#E1AA91', '#CF9D86'],
    top: ['#640026', '#E16451', '#9F3F31', '#B24737'], bottom: ['#0F0C13', '#332C23', '#1D1718', '#2A2320'] }
];
export const GIRL_BASE = 1;

// Target colors: [hue, saturation, lightness] with s/l in 0..1.
const H = { black: [0, 0, 0.13], dark: [25, 0.45, 0.2], brown: [28, 0.45, 0.33], blond: [42, 0.65, 0.6], ginger: [16, 0.7, 0.45], gray: [0, 0, 0.72], chestnut: [12, 0.5, 0.27], blue: [215, 0.5, 0.3] };
const C = { navy: [215, 0.6, 0.3], green: [140, 0.45, 0.35], red: [0, 0.6, 0.42], purple: [270, 0.4, 0.42], mustard: [45, 0.7, 0.5], teal: [180, 0.5, 0.35],
  gray: [0, 0, 0.45], orange: [25, 0.8, 0.5], sky: [200, 0.6, 0.55], olive: [75, 0.35, 0.35], pink: [330, 0.5, 0.55], burgundy: [345, 0.55, 0.3], khaki: [40, 0.3, 0.55], denim: [212, 0.35, 0.35], charcoal: [0, 0, 0.2] };
const S = { light: [25, 0.75, 0.8], medium: [22, 0.55, 0.64], tan: [22, 0.45, 0.48], dark: [20, 0.38, 0.3] };

// Index in each list is the `look` value used by AgentConfig/staff.json.
export const GIRL_LOOKS = [
  { base: 1 },
  { base: 1, hair: H.black, top: C.burgundy },
  { base: 1, hair: H.ginger, top: C.teal, skin: S.tan }
];
export const BOY_LOOKS = [
  { base: 0 }, { base: 2 }, { base: 3 }, { base: 4 }, { base: 5 },
  { base: 0, hair: H.black, top: C.green }, { base: 0, hair: H.blond, top: C.charcoal, skin: S.light }, { base: 0, hair: H.ginger, top: C.burgundy },
  { base: 0, hair: H.dark, top: C.olive, skin: S.dark }, { base: 2, top: C.sky, bottom: C.khaki }, { base: 2, top: C.purple, bottom: C.charcoal },
  { base: 2, hair: H.brown, top: C.green, skin: S.tan }, { base: 2, top: C.mustard, bottom: C.denim }, { base: 3, top: C.navy, bottom: C.charcoal },
  { base: 3, top: C.red, skin: S.light }, { base: 3, hair: H.chestnut, top: C.teal, skin: S.medium }, { base: 3, hair: H.black, top: C.orange, skin: S.dark },
  { base: 4, top: C.red, bottom: C.charcoal }, { base: 4, hair: H.blond, top: C.sky, skin: S.light }, { base: 4, hair: H.black, top: C.purple, skin: S.tan },
  { base: 4, hair: H.ginger, top: C.green, bottom: C.khaki }, { base: 5, top: C.navy, bottom: C.khaki }, { base: 5, hair: H.brown, top: C.mustard, skin: S.medium },
  { base: 5, hair: H.blue, top: C.gray }, { base: 5, top: C.pink, skin: S.dark, bottom: C.denim }, { base: 4, hair: H.gray, top: C.olive, bottom: C.denim }
];

function toHsl(hex) {
  const n = parseInt(hex.slice(1, 7), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function toHex([h, s, l]) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return '#' + [r, g, b].map(v => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}
// Keep each group's light/shade structure: move the group's mean lightness to the target.
function groupMap(colors, target, map) {
  if (!target || !colors.length) return;
  const hsl = colors.map(toHsl), mean = hsl.reduce((a, c) => a + c[2], 0) / hsl.length;
  colors.forEach((c, i) => map.set(c, toHex([target[0], target[1], Math.min(0.95, Math.max(0.04, hsl[i][2] - mean + target[2]))])));
}
export function recolorMap(look) {
  const base = BASES[look.base], map = new Map();
  for (const group of ['hair', 'skin', 'top', 'bottom']) groupMap(base[group], look[group], map);
  return map;
}
function recolor(character, map) {
  if (!map.size) return character;
  const frames = list => list.map(frame => frame.map(row => row.map(c => (c && map.get(c.toUpperCase())) || c)));
  return Object.fromEntries(Object.entries(character).map(([dir, list]) => [dir, frames(list)]));
}
// Template list for setCharacterTemplates: girls first, then boys.
export function buildStaffCharacters(baseCharacters) {
  return [...GIRL_LOOKS, ...BOY_LOOKS].map(look => recolor(baseCharacters[look.base], recolorMap(look)));
}
// Palette index of a staff member's sprite (or a stable fallback when a run has no staff member).
export function spriteIndex(gender, look) {
  if (gender === 'F') return ((look % GIRL_LOOKS.length) + GIRL_LOOKS.length) % GIRL_LOOKS.length;
  return GIRL_LOOKS.length + (((look ?? 0) % BOY_LOOKS.length) + BOY_LOOKS.length) % BOY_LOOKS.length;
}
export const STAFF_LOOK_COUNT = { F: GIRL_LOOKS.length, M: BOY_LOOKS.length };
