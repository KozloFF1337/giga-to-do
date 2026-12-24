// Staff look catalog. The body with all its poses comes from the first Pixel Agents sprite; the head,
// the hair, the beard and the accessories are drawn over it in the same style (portrait-parts.js) and the clothes are
// repainted, so every staff member is recognisable. Vendor files stay untouched.
import { BEARD, EXTRA, GLASSES, HAIR, SKULL } from './portrait-parts.js';

// ── Colours ──────────────────────────────────────────────────────────────────
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const dark = (c, k) => mix(c, '#10131C', k), light = (c, k) => mix(c, '#FFFFFF', k);
// Four tones of cloth: outline, shade, middle, light.
const cloth = c => ({ o: dark(c, 0.62), low: dark(c, 0.2), mid: c, hi: light(c, 0.16) });
const SKIN = { pale: '#F6CDB4', fair: '#F0BC9B', warm: '#E8A987', tan: '#CE8E68' };

// ── People ───────────────────────────────────────────────────────────────────
// Index in each list is the `look` value used by AgentConfig/staff.json.
//   hair: [style, colour, how dark the shaved part is]      beard: [style, colour]
//   glasses: [style, colour]        wear: [colour of the clothes, colour under an open jacket]
//   pattern: painted on the clothes  short: bare forearms    extra: { accessory: [colours] }
export const GIRL_LOOKS = [
  { who: 'adelina', skin: 'pale', hair: ['shoulder', '#4A3038'], streak: '#9A62B0', eyes: '#33505C', wear: ['#D9CBBD'], pattern: 'fluffy', pants: '#3A3440', extra: { scarf: ['#EDE3EA', '#A587AE'], horns: ['#1D1A20'] } },
  { who: 'ekaterina', skin: 'fair', hair: ['shoulder', '#7A4A30'], eyes: '#3B2A24', lips: '#C25A5A', wear: ['#F2F0EE'], pattern: 'zebra', pants: '#24232A', extra: { watch: ['#15161B'] } },
  { who: 'mariya', skin: 'pale', hair: ['long', '#6B3A26'], eyes: '#33241E', lips: '#C4626A', glasses: ['round', '#17808C'], wear: ['#25252C'], pants: '#3B4660' }
];
export const BOY_LOOKS = [
  { who: 'aleksandr', skin: 'fair', hair: ['quiff', '#1E1C22', 0.45], beard: ['goatee', '#2A2226'], wear: ['#D5D8D3', '#F4F4F0'], pants: '#39404E', extra: { collar: ['#C3B8A6'] } },
  { who: 'aleksey-k', skin: 'pale', hair: ['short', '#C39B66', 0.45], glasses: ['square', '#2B3040'], eyes: '#3E6A80', wear: ['#23262E', '#B3342F'], pants: '#2E3440', extra: { lanyard: ['#E8F1F2', '#58B6C4'] } },
  { who: 'aleksey-s', skin: 'fair', hair: ['combed', '#7D5736'], wear: ['#ECEEF2'], short: true, pants: '#4A5A78' },
  { who: 'aleksey-yu', skin: 'fair', hair: ['short', '#3F2C22', 0.5], beard: ['moustache', '#4A372D'], wear: ['#E9E4E6'], pattern: 'dots', pants: '#39414F', extra: { collar: ['#F6F2F4'] } },
  { who: 'andrey', skin: 'warm', hair: ['crop', '#8A4B2A', 0.5], beard: ['full', '#A8562A'], wear: ['#27324A'], short: true, pants: '#3A3F4A', extra: { chain: ['#C9CED6'] } },
  { who: 'daniil', skin: 'fair', hair: ['peak', '#5A4634', 0.45], beard: ['strap', '#3E3026'], wear: ['#272A33'], short: true, pants: '#4C5668' },
  { who: 'dmitriy-k', skin: 'fair', hair: ['mop', '#33261F'], beard: ['moustache', '#6B4D3C'], wear: ['#24252B'], pants: '#565B66', extra: { bud: ['#FFFFFF'] } },
  { who: 'dmitriy-n', skin: 'warm', hair: ['quiff', '#A8764A', 0.4], wear: ['#EDE9E2', '#6A6F7C'], pants: '#3B4150', extra: { hoodDown: ['#CFC9BE', '#F7F4EE'], logo: ['#2E6FD0'] } },
  { who: 'egor', skin: 'fair', hair: ['hooded', '#33261F'], wear: ['#5B5E70'], pants: '#2B2F3A', extra: { hood: ['#5B5E70', '#7A7E92', '#34374A'], hoodie: ['#E4E6EE', '#474A5C'] } },
  { who: 'ivan', skin: 'pale', hair: ['bald', '#6A4C38', 0.2], beard: ['stubble', '#8A6448'], wear: ['#9A3350', '#9A72C8'], pattern: 'melange', pants: '#414A5C', extra: { backpack: ['#30343C', '#4C525E'] } },
  { who: 'ilya-k', skin: 'warm', hair: ['spiky', '#45301F', 0.45], beard: ['stubble', '#5A4232'], eyes: '#3F5C70', wear: ['#3F6EA8', '#F4F6FA'], pants: '#2F4A73', extra: { collar: ['#FFFFFF'] } },
  { who: 'ilya-p', skin: 'pale', hair: ['side', '#7A4A2E', 0.4], glasses: ['thin', '#4E5A6B'], wear: ['#2B2A38'], pants: '#3D4250', extra: { chain: ['#AEB4BE'] } },
  { who: 'kamil', skin: 'warm', hair: ['short', '#3E3027', 0.5], beard: ['goatee', '#93562F'], eyes: '#4A6470', wear: ['#46464C'], short: true, pants: '#2F3642' },
  { who: 'kirill', skin: 'warm', hair: ['bald', '#4A3022', 0.2], eyes: '#45523E', wear: ['#1F222B'], pants: '#1B1D25', extra: { trim: ['#C9A55A', '#8C6B34'], ruff: ['#FFFFFF', '#BFC6D2'] } },
  { who: 'konstantin', skin: 'warm', hair: ['tail', '#28201E', 0.45], beard: ['stubble', '#4A342A'], wear: ['#F2F2F4'], pattern: 'splash', short: true, pants: '#3A4152', extra: { earring: ['#E8EDF4'] } },
  { who: 'mihail', skin: 'fair', hair: ['bowl', '#D9B27C', 0.5], beard: ['goatee', '#B9763F'], eyes: '#4C6E86', wear: ['#2D4475', '#F1F2F6'], pants: '#26365C' },
  { who: 'oleg', skin: 'fair', hair: ['short', '#3D2C22', 0.5], beard: ['stubble', '#5C4332'], eyes: '#46606E', wear: ['#26304A', '#FFFFFF'], pants: '#212A40', extra: { collar: ['#FFFFFF'] } },
  { who: 'pavel-b', skin: 'fair', hair: ['bald', '#4A3A30', 0.2], beard: ['full', '#33261F'], wear: ['#2F4A5C'], short: true, pants: '#39404C' },
  { who: 'pavel-n', skin: 'tan', hair: ['crop', '#1F1A1A', 0.6], glasses: ['thin', '#1E1A1C'], wear: ['#56606E', '#B8CCE6'], pants: '#48515E', extra: { collar: ['#C9DAF0'] } },
  { who: 'roman', skin: 'fair', hair: ['jagged', '#38342C'], eyes: '#5B7480', wear: ['#8494A3', '#E2592F'], pattern: 'knit', closed: true, pants: '#3C4454' },
  { who: 'ruslan', skin: 'pale', hair: ['jagged', '#2E1D18'], eyes: '#15110F', lips: '#CC4F5B', wear: ['#1E1F24'], short: true, pants: '#44506A', extra: { mole: ['#3A211C'] } },
  { who: 'rustem', skin: 'fair', hair: ['quiff', '#A9835A', 0.5], wear: ['#E6EAF2'], short: true, pants: '#5B6880', extra: { tattoo: ['#4A4450'] } },
  { who: 'sergey-t', skin: 'warm', hair: ['crop', '#80603F', 0.4], beard: ['full', '#A9632B'], wear: ['#24365E'], short: true, pants: '#3A4250' },
  { who: 'sergey-ch', skin: 'warm', hair: ['tousled', '#6A5641'], beard: ['stubble', '#8F6A4E'], wear: ['#443C58'], pants: '#2D3342', extra: { collar: ['#5A5072'], teeth: ['#FFFFFF'] } },
  { who: 'eduard', skin: 'pale', hair: ['combed', '#9C7E5A'], beard: ['stubble', '#7A5C40', 0.6], eyes: '#4F7390', wear: ['#26282E'], short: true, pants: '#475064' },
  // The only invented one: there is no photo for the 29th place.
  { who: 'vladimir', skin: 'fair', hair: ['side', '#A9ACB2', 0.5], beard: ['moustache', '#9A9CA2'], wear: ['#4F7A5B'], pants: '#4A4438' }
];

// ── Body ─────────────────────────────────────────────────────────────────────
// How far the head moves in each frame against the standing one, and where the trousers begin.
const HEAD = { down: [-1, 0, -1, 3, 3, 3, 2], up: [-1, 0, -1, 0, 0, 0, 1], right: [1, 0, 1, 1, 1, 1, 2] };
const BELT = { down: [24, 25, 24, 26, 26, 28, 28], up: [24, 25, 24, 25, 25, 25, 25], right: [26, 25, 26, 26, 26, 26, 26] };
const SUIT = { '#071C2E': 'o', '#0F406A': 'low', '#114978': 'mid', '#1164A9': 'hi' };
const FLESH = { '#493E38': 'o', '#C5896E': 'd', '#E9A384': 's', '#E29878': 'd', '#FBBF97': 'l', '#FFD8B2': 'l', '#84523A': 'd', '#352C27': 'd' };
const PATTERNS = {
  dots: (x, y, c) => (x + y * 2) % 4 === 0 ? mix(c, '#6B5D68', 0.55) : c,
  zebra: (x, y, c) => (x + [0, 1, 1, 0, 2, 2][(y + 6) % 6]) % 3 === 0 ? '#1B1A1F' : c,
  splash: (x, y, c) => ({ c: '#36B4DC', k: '#22252C', y: '#F0C53A' })[['c.k..y.', '..cc..k', 'yk...cc', '...k.y.', 'cc.yk..'][y % 5][x % 7]] ?? c,
  knit: (x, y, c) => (x >> 1) + y & 1 ? light(c, 0.22) : dark(c, 0.12),
  melange: (x, y, c) => (x * 3 + y * 5) % 7 === 0 ? light(c, 0.22) : c,
  fluffy: (x, y, c) => (x * 5 + y * 3) % 4 === 0 ? light(c, 0.4) : (x + y * 3) % 5 === 0 ? dark(c, 0.1) : c
};

function paint(frame, dir, n, look) {
  const dy = HEAD[dir][n], belt = BELT[dir][n], reading = n > 4;
  const top = cloth(look.wear[0]), under = cloth(look.wear[1] ?? look.wear[0]), pants = cloth(look.pants);
  const skin = tones(look), pattern = look.pattern ? PATTERNS[look.pattern] : (x, y, c) => c, open = !!look.wear[1] && !look.closed;
  const out = frame.map(() => Array(16).fill(''));
  const body = frame.map(() => Array(16).fill(false));
  frame.forEach((row, y) => row.forEach((raw, x) => {
    if (!raw) return;
    // The old head goes away; raised hands beside the chin and the book stay.
    const chin = dir === 'up' ? 17 + Math.min(dy, 0) : 17 + dy;
    if (y < chin && x < 15 || y === chin && (dir === 'right' ? x < 14 : x > 3 && x < 12)) return;
    const c = raw.toUpperCase(), row0 = y - dy;
    const book = reading && dir !== 'up' && (dir === 'down' ? y >= 22 && x > 3 && x < 12 : x > 11);
    const cuff = c === '#9F9F9F' || c === '#FFFFFF' && (dir === 'up' || (dir === 'down' ? x < 5 || x > 10 : row[x + 1]?.toUpperCase() !== '#000000'));
    let color = c;
    if (SUIT[c]) color = y >= belt ? pants[SUIT[c]] : SUIT[c] === 'o' ? top.o : pattern(x, row0, top[SUIT[c]]);
    else if (FLESH[c]) color = skin[FLESH[c]];
    else if (book) { out[y][x] = raw; return; }
    else if (y < belt && cuff) color = look.short ? skin[c === '#9F9F9F' ? 'o' : 's'] : c === '#9F9F9F' ? top.o : pattern(x, row0, top.hi);
    else if (y < belt && (c === '#FFFFFF' || c === '#040605')) color = open ? c === '#FFFFFF' ? under.mid : under.low : pattern(x, row0, top.mid);
    else if (dir === 'right' && y <= belt && x > 9 && c === '#000000') color = top.o; // the front edge of the clothes
    out[y][x] = color; body[y][x] = true;
  }));
  if (look.closed && dir === 'down') for (const [x, y] of [[7, 19], [8, 19]]) if (out[y + dy]) out[y + dy][x] = under.mid;
  return { out, body };
}

// ── Head ─────────────────────────────────────────────────────────────────────
function tones(look) {
  const s = SKIN[look.skin];
  return { o: mix(s, '#2E1D1A', 0.72), d: mix(s, '#A85F45', 0.4), s, l: light(s, 0.25) };
}
// Grey and black hair shines cold, any other hair shines warm.
const grey = c => { const p = rgb(c); return Math.max(...p) - Math.min(...p) < 14; };
function headColors(look) {
  const skin = tones(look), [, hair, shaved = 0.5] = look.hair, beard = look.beard?.[1] ?? hair, frame = look.glasses?.[1] ?? '#000000';
  return {
    ...skin, L: light(skin.s, 0.55), E: '#15100F', e: look.eyes ?? '#4A382E', m: look.lips ?? mix(skin.s, '#9C3F38', 0.42),
    k: mix(hair, '#160C10', 0.62), j: mix(hair, '#1E1016', 0.28), h: hair, H: mix(hair, grey(hair) ? '#E4E8F4' : '#FFDCA8', 0.24), f: mix(skin.s, hair, shaved), F: mix(skin.s, hair, shaved * 0.7),
    B: beard, D: dark(beard, 0.22), t: mix(skin.s, beard, look.beard?.[2] ?? 0.3), g: frame, r: mix(frame, skin.s, 0.4), w: '#FFFFFF'
  };
}
function drawHead({ out, body }, dir, dy, look) {
  const colors = headColors(look), hair = HAIR[look.hair[0]][dir];
  const put = (part, palette, behindHands = false) => part?.rows.forEach((row, i) => [...row].forEach((ch, x) => {
    const y = part.at + i + dy, color = palette[ch];
    if (color && y >= 0 && y < 32 && (!behindHands || body[y][x])) out[y][x] = color;
  }));
  put(SKULL[dir], colors); put(BEARD[look.beard?.[0]]?.[dir], colors);
  put(hair, look.streak ? { ...colors, H: look.streak } : colors);
  put(GLASSES[look.glasses?.[0]]?.[dir], colors);
  for (const [name, list] of Object.entries(look.extra ?? {})) {
    const worn = ['hoodie', 'lanyard', 'logo', 'tattoo', 'watch', 'trim', 'chain'].includes(name); // painted only on what is there
    put(EXTRA[name][dir], Object.fromEntries(list.map((c, i) => [i + 1, c])), worn);
  }
}

export function drawCharacter(base, look) {
  return Object.fromEntries(['down', 'up', 'right'].map(dir => [dir, base[dir].map((frame, n) => {
    const layers = paint(frame, dir, n, look);
    drawHead(layers, dir, HEAD[dir][n], look);
    return layers.out;
  })]));
}
// Template list for setCharacterTemplates: girls first, then boys.
export function buildStaffCharacters(baseCharacters) {
  return [...GIRL_LOOKS, ...BOY_LOOKS].map(look => drawCharacter(baseCharacters[0], look));
}
// Palette index of a staff member's sprite (or a stable fallback when a run has no staff member).
export function spriteIndex(gender, look) {
  if (gender === 'F') return ((look % GIRL_LOOKS.length) + GIRL_LOOKS.length) % GIRL_LOOKS.length;
  return GIRL_LOOKS.length + (((look ?? 0) % BOY_LOOKS.length) + BOY_LOOKS.length) % BOY_LOOKS.length;
}
