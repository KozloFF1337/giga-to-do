import { useEffect, useRef } from 'react';
import { getStaffCharacters, loadPixelAssets, personPalette } from './pixel-engine.ts';

// Pixel landscape behind the page header. One unit is PX css pixels, so it matches the staff sprites.
// The landscape is painted once per size; clouds, moving parts and people are drawn over it ten times a second.
// With several competencies on the board their lands stand side by side under the common sky.
const PX = 3, FPS = 10, FEET = 19;
const SCENES = {
  analytics: { sky: ['#0d5299', '#1564b0', '#2378c2', '#3a8fd2', '#5aa8de'], sun: '#ffe08a', cloud: '#ffffff', ground: ['#f3dda6', '#e3c684'], far: '#2f8fc0', near: '#1f7fb4', land: sea, live: waves },
  frontend: { sky: ['#a92c1f', '#c33e2a', '#d85537', '#ea7146', '#f79560'], sun: '#ffe3a1', cloud: '#ffd3b5', ground: ['#a8432f', '#8a3222'], far: '#d9603f', near: '#c04c33', land: dunes },
  backend: { sky: ['#0d5c40', '#14704e', '#1f865f', '#349d73', '#57b58b'], sun: '#fff0a8', cloud: '#e8fff2', ground: ['#8ccf6b', '#6db552'], far: '#2f9068', near: '#1c7450', land: forest },
  testing: { sky: ['#7a1f4d', '#93295f', '#ac3a72', '#c45288', '#da74a2'], sun: '#ffdbe6', cloud: '#ffe3ee', ground: ['#f4f0fb', '#dcd3ec'], far: '#a4457c', near: '#7d2c5e', land: peaks },
  office: { sky: ['#3d5068', '#475c76', '#546a85', '#647b96', '#778da6'], moon: '#e6e4d6', stars: true, cloud: '#8fa2b8', ground: ['#8c98a6', '#7a8695'], far: '#526780', near: '#40536a', land: city },
  stats: { sky: ['#0a555e', '#0d666f', '#147a83', '#259098', '#45a9ae'], sun: '#ffeeb0', cloud: '#e6fbfb', ground: ['#e9d9a4', '#d3bf83'], far: '#1c838b', near: '#0c5f68', land: charts },
  compare: { sky: ['#7a4a08', '#925a0c', '#ab6d14', '#c48424', '#db9f40'], sun: '#fff0b8', cloud: '#ffe9bf', ground: ['#c98a45', '#ad7134'], far: '#b67a24', near: '#94591a', land: dunes, live: balloons },
  teamlead: { sky: ['#3f1f78', '#52308f', '#6845a5', '#8362bb', '#a184cf'], sun: '#ffdf9e', cloud: '#e6dbf7', ground: ['#a9c47c', '#8dab62'], far: '#7455ae', near: '#5b3d93', land: castle, live: flags },
  generalist: { sky: ['#525c0d', '#667114', '#7f8a24', '#9ba33f', '#b9bb62'], sun: '#fff2a6', cloud: '#fbf7d4', ground: ['#e5c65c', '#cba942'], far: '#8d9a35', near: '#6f7d25', land: farm, live: mill },
  watch: { sky: ['#0e1a38', '#152548', '#1e315a', '#2a3f6d', '#3a5182'], moon: '#f0ecd4', stars: true, cloud: '#6d80a8', ground: ['#62749a', '#52638a'], far: '#263a66', near: '#1c2d54', land: observatory, live: beam },
  all: { sky: ['#2b3a90', '#394ba6', '#4d62b8', '#6b83ca', '#93abde'], sun: '#ffe9b0', cloud: '#ffffff', ground: ['#a9c47c', '#8dab62'], far: '#5f78c0', near: '#4a62ab', land: () => {} },
  progress: { sky: ['#2b3a90', '#394ba6', '#4d62b8', '#6b83ca', '#93abde'], sun: '#ffe9b0', cloud: '#ffffff', ground: ['#c9b98f', '#ab9a70'], far: '#5f78c0', near: '#3f7a6b', land: railway, live: train },
  admin: { sky: ['#3d2a1f', '#54392a', '#6d4c38', '#8a644b', '#aa8364'], sun: '#ffd9a0', cloud: '#e0c6ac', ground: ['#a89482', '#8b7766'], far: '#7a5742', near: '#5a3c2c', land: workshop, live: machines }
};
const ridge = (x, f, s) => Math.sin(x / f + s) + Math.sin(x / (f * 0.43) + s * 2.3) * 0.45;
const box = (g, color, x, y, w, h) => { g.fillStyle = color; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
function hills(g, W, H, base, amp, f, s, color, edge) {
  for (let x = 0; x < W; x += 2) { const y = Math.round((base - ridge(x, f, s) * amp) / 2) * 2; box(g, color, x, y, 2, H - y); if (edge) box(g, edge, x, y, 2, 2); }
}
function palm(g, x, y, tall) {
  const lean = i => Math.round(Math.sin(i / tall * 1.7) * 3);
  for (let i = 0; i < tall; i++) box(g, i % 4 ? '#9a6a3c' : '#7d5229', x + lean(i), y - i, 2, 1);
  const tx = x + lean(tall), ty = y - tall;
  for (const [dir, up, len, color] of [[-1, 0.2, 11, '#1f7a4c'], [1, 0.2, 11, '#1f7a4c'], [-1, 0.75, 9, '#2f9c60'], [1, 0.75, 9, '#2f9c60'], [-1, -0.5, 8, '#17633d'], [1, -0.5, 8, '#17633d']])
    for (let k = 0; k < len; k++) box(g, color, tx + dir * k + (dir > 0 ? 1 : 0), ty - up * k + k * k * 0.085, 2, 2);
  box(g, '#5b3a1c', tx, ty + 1, 2, 2);
}
function pine(g, x, y, tall, color, light) {
  box(g, '#5d4227', x - 1, y - 3, 2, 4);
  for (let i = 0; i < tall; i++) { const w = 1 + Math.floor((i % 6) * 0.8 + i * 0.28); box(g, color, x - w, y - 3 - tall + i, w * 2, 1); box(g, light, x - w, y - 3 - tall + i, Math.max(1, w * 0.5), 1); }
}
function sea(g, W, H, c) {
  const top = H - c.depth - 13, tall = c.small ? 19 : 27;
  box(g, c.near, 0, top, W, H); box(g, '#7fd0e6', 0, top, W, 1); box(g, '#2b93c2', 0, top + 6, W, 8);
  if (!c.small) hills(g, Math.min(W, 74), top + 1, top, 5, 13, 0.4, '#2a7f77');
  for (let x = W - 26; x > (c.small ? 4 : 120); x -= 148) { palm(g, x, H - c.depth + 5, tall); palm(g, x + 10, H - c.depth + 6, tall - 8); }
}
function dunes(g, W, H, c) {
  hills(g, W, H, H - c.depth - 13, 6, 47, 1, c.far); hills(g, W, H, H - c.depth - 4, 4, 31, 3.1, c.near, '#ffffff22');
  for (let x = W - 40; x > (c.small ? 4 : 110); x -= 170) for (const [dx, tall] of [[0, 15], [13, 9]]) { // cacti
    const y = H - c.depth + 4; box(g, '#2f6d4a', x + dx, y - tall, 4, tall); box(g, '#4b9367', x + dx, y - tall, 1, tall);
    if (tall > 10) { box(g, '#2f6d4a', x - 4, y - 10, 4, 2); box(g, '#2f6d4a', x - 4, y - 13, 2, 4); box(g, '#2f6d4a', x + 4, y - 7, 4, 2); box(g, '#2f6d4a', x + 6, y - 11, 2, 5); }
  }
}
function forest(g, W, H, c) {
  hills(g, W, H, H - c.depth - 16, 7, 41, 2, c.far); hills(g, W, H, H - c.depth - 6, 4, 27, 0.5, c.near);
  for (let x = 8, i = 0; x < W; x += 13 + (i * 7) % 17, i++) pine(g, x, H - c.depth + 2, 13 + (i * 5) % 10, i % 2 ? '#0f5a3b' : '#13694a', i % 2 ? '#1b7a53' : '#228a60');
}
function peaks(g, W, H, c) {
  const low = c.small ? 17 : 0;
  for (const [step, tall, color, snow, off] of [[64, 27 - low, c.far, '#cf8bab', 0], [47, 22 - low / 2, c.near, '#ffffff', 26]])
    for (let m = -1; m * step < W + step; m++) {
      const cx = m * step + off, h = tall + ((m * 13 + 40) % 9), y0 = H - c.depth + 2;
      for (let i = 0; i < h; i++) { const w = Math.round(i * 0.95) + 1; box(g, color, cx - w, y0 - h + i, w * 2, 1); if (i < 7 - ((i * 3) % 3)) box(g, snow, cx - w, y0 - h + i, w * 1.3, 1); }
    }
}
function city(g, W, H, c) {
  for (const [color, step, tall, lit, s] of [[c.far, 15, 20, '#8395ab', 3], [c.near, 21, 11, '#d9cfa6', 7]])
    for (let x = 0, i = 0; x < W; x += step, i++) {
      const h = tall + (i * s * 7) % 19, w = step - 2 - (i % 3); box(g, color, x, H - c.depth - h, w, h + 2);
      if (i % 4 === 1) box(g, color, x + w / 2, H - c.depth - h - 5, 1, 5);
      if (x > Math.max(W * 0.6, 170)) for (let wy = 3; wy < h - 2; wy += 4) for (let wx = 2; wx < w - 2; wx += 4) if ((i * 5 + wx * 3 + wy * 7) % 5 < 2) box(g, lit, x + wx, H - c.depth - h + wy, 2, 2);
    }
}
function charts(g, W, H, c) { // the skyline is a bar chart that keeps growing
  hills(g, W, H, H - c.depth - 9, 5, 39, 1.2, c.far);
  for (let x = W - 14, i = 0; x > Math.max(W * 0.42, 140); x -= 15, i++) { const h = Math.max(5, 42 - i * 2.4 + (i * 11) % 9); box(g, i % 3 ? c.near : '#ffd36b', x, H - c.depth - h, 11, h + 2); box(g, '#ffffff33', x, H - c.depth - h, 11, 1); }
}
// Where the main building of a land stands: away from the heading on a wide header, in the middle of a narrow land.
const spot = (c, W) => Math.round(c.small || W < 190 ? W / 2 : W * 0.6);
const towers = c => c.small ? [[-13, 8, 13], [6, 8, 13], [-4, 9, 17]] : [[-22, 10, 21], [12, 10, 21], [-6, 13, 30]];
function castle(g, W, H, c) {
  hills(g, W, H, H - c.depth - 13, 6, 43, 1.6, c.far); hills(g, W, H, H - c.depth - 4, 4, 29, 2.2, c.near);
  const x = spot(c, W), y = H - c.depth + 3, half = c.small ? 13 : 22, wall = c.small ? 9 : 14;
  box(g, '#d9d0e8', x - half, y - wall, half * 2, wall); for (let i = -half; i < half; i += 4) box(g, '#d9d0e8', x + i, y - wall - 2, 2, 2);
  for (const [dx, w, h] of towers(c)) {
    box(g, '#ece6f5', x + dx, y - h, w, h); box(g, '#bfb1d8', x + dx + w - 3, y - h, 3, h); box(g, '#5b3d93', x + dx + w / 2 - 1, y - h + 4, 2, 3);
    for (let i = 0; i < w / 2 + 1; i++) box(g, '#d2546f', x + dx - 1 + i, y - h - 1 - i, w + 2 - i * 2, 1);
  }
  box(g, '#5b3d93', x - 2, y - 7, 5, 7); box(g, '#5b3d93', x - 1, y - 8, 3, 1);
}
function flags(g, tick, W, H, c) {
  for (const [dx, w, h] of towers(c)) { const x = spot(c, W) + dx + Math.floor(w / 2), y = H - c.depth + 3 - h - w / 2 - 6; box(g, '#f4eefc', x, y, 1, 6); for (let i = 0; i < 5; i++) box(g, '#ffd257', x + 1 + i, y + Math.round(Math.sin(tick / 3 - i) * 0.7), 1, 3); }
}
function farm(g, W, H, c) {
  hills(g, W, H, H - c.depth - 12, 5, 49, 0.7, c.far); hills(g, W, H, H - c.depth - 3, 3, 33, 2.7, c.near);
  for (let x = 0; x < W; x += 6) box(g, '#a98a2f', x, H - c.depth + 5, 3, 1);
  const x = spot(c, W), y = H - c.depth + 3, tall = c.small ? 14 : 20;
  for (let i = 0; i < tall; i++) { const w = 3 + Math.floor(i / 5); box(g, '#f6efdc', x - 12 - w, y - tall + i, w * 2, 1); box(g, '#d8cba8', x - 12 + w - 2, y - tall + i, 2, 1); }
  box(g, '#a63e28', x - 16, y - tall - 2, 8, 2); box(g, '#a63e28', x - 14, y - tall - 4, 4, 2); box(g, '#6b4a26', x - 13, y - 5, 3, 5);
  box(g, '#b5472f', x + 4, y - 10, 18, 10); box(g, '#8f3320', x + 18, y - 10, 4, 10); for (let i = 0; i < 6; i++) box(g, '#7a5a3a', x + 2 + i * 1.6, y - 11 - i, 22 - i * 3.2, 1);
  box(g, '#f6efdc', x + 9, y - 7, 6, 7); box(g, '#b5472f', x + 10, y - 6, 4, 6);
}
function mill(g, tick, W, H, c) {
  const x = spot(c, W) - 12, y = H - c.depth + 3 - (c.small ? 14 : 20), len = c.small ? 8 : 11;
  for (let a = 0; a < 4; a++) { const t = tick / 14 + a * Math.PI / 2; for (let k = 1; k < len; k++) { box(g, '#6b4a26', x + Math.cos(t) * k, y + Math.sin(t) * k, 1, 1); if (k > 2) box(g, '#fffbe9', x + Math.cos(t + 0.22) * k, y + Math.sin(t + 0.22) * k, 1, 1); } }
  box(g, '#4d3317', x - 1, y - 1, 2, 2);
}
function observatory(g, W, H, c) {
  hills(g, W, H, H - c.depth - 13, 6, 37, 0.2, c.far); hills(g, W, H, H - c.depth - 4, 4, 25, 1.9, c.near);
  const x = spot(c, W), y = H - c.depth + 3, r = c.small ? 8 : 11;
  box(g, '#aab6d2', x - r + 1, y - 7, r * 2 - 2, 7); box(g, '#8492b6', x + r - 5, y - 7, 4, 7); box(g, '#ffe08a', x - 2, y - 5, 4, 5);
  for (let i = 0; i <= r; i++) { const w = Math.round(Math.sqrt(r * r - i * i)); box(g, '#e4eaf6', x - w, y - 8 - i, w * 2, 1); box(g, '#b4c0dc', x + w * 0.4, y - 8 - i, w * 0.6, 1); }
  box(g, '#16244a', x - 5, y - 8 - r, 4, r);
}
function beam(g, tick, W, H, c) { // the telescope looks around, stars twinkle
  const x = spot(c, W), y = H - c.depth - 5 - (c.small ? 8 : 11), a = -Math.PI * 0.62 + Math.sin(tick / 40) * 0.32;
  g.globalAlpha = 0.28; for (let k = 0; k < 20; k++) { const w = 1 + k * 0.32; box(g, '#fff3b8', x - 3 + Math.cos(a) * k - w / 2, y + Math.sin(a) * k, w, 1); } g.globalAlpha = 1;
  if (!c.small) for (let i = 0; i < W / 40; i++) if ((tick + i * 9) % 40 < 8) { const sx = (i * 97 + 31) % W, sy = (i * 29) % (H * 0.45); box(g, '#ffffff', sx - 1, sy, 3, 1); box(g, '#ffffff', sx, sy - 1, 1, 3); }
}
function railway(g, W, H, c) {
  hills(g, W, H, H - c.depth - 14, 6, 45, 1.1, c.far); hills(g, W, H, H - c.depth - 4, 4, 31, 0.3, c.near);
  for (let x = W - 30; x > 175; x -= 92) { const y = H - c.depth + 1; box(g, '#6b4a2b', x, y - 13, 1, 13); box(g, '#f7f3e6', x - 5, y - 17, 11, 6); box(g, '#4d62b8', x - 3, y - 15, 7, 1); box(g, '#9fb2ea', x - 3, y - 13, 5, 1); }
  for (let x = 0; x < W; x += 5) box(g, '#74512f', x, H - 6, 3, 2);
  box(g, '#5d6470', 0, H - 7, W, 1);
}
function train(g, tick, W, H) {
  const cars = ['#7a3ea8', '#1f7ac4', '#1f865f', '#d85537', '#c45288', '#8d9a35', '#33507f'], span = cars.length * 15 + 26, x = Math.round((tick * 0.9) % (W + span * 2)) - span, y = H - 8;
  cars.forEach((color, i) => { const cx = x + i * 15; box(g, color, cx, y - 8, 13, 7); box(g, '#ffffff55', cx, y - 8, 13, 1); box(g, '#fff4c4', cx + 2, y - 6, 3, 3); box(g, '#fff4c4', cx + 8, y - 6, 3, 3); box(g, '#2a3142', cx + 13, y - 3, 2, 1); box(g, '#2a3142', cx + 2, y - 1, 3, 2); box(g, '#2a3142', cx + 8, y - 1, 3, 2); });
  const lx = x + cars.length * 15; box(g, '#c33e2a', lx, y - 12, 7, 11); box(g, '#fff4c4', lx + 2, y - 10, 3, 3); box(g, '#2f3a52', lx + 7, y - 8, 11, 7); box(g, '#2f3a52', lx + 13, y - 12, 3, 4); box(g, '#ffd257', lx + 18, y - 6, 1, 2);
  for (const w of [1, 7, 13]) box(g, '#1a2030', lx + w, y - 2, 4, 3);
  for (let i = 0; i < 4; i++) { const t = (tick * 0.5 + i * 5) % 20; g.globalAlpha = 0.7 - t / 30; box(g, '#ffffff', lx + 13 - t * 1.4, y - 15 - t * 0.7, 3 + t / 5, 2 + t / 7); } g.globalAlpha = 1;
}
function workshop(g, W, H, c) {
  hills(g, W, H, H - c.depth - 10, 4, 51, 0.8, c.far);
  for (let x = W - 44, i = 0; x > Math.max(W * 0.45, 130); x -= 46, i++) {
    const y = H - c.depth + 2, h = 15 + (i * 5) % 8; box(g, c.near, x, y - h, 40, h);
    for (let k = 0; k < 4; k++) for (let j = 0; j < 6; j++) box(g, j < 2 ? '#c9a07c' : c.near, x + k * 10 + j * 1.6, y - h - 6 + j, 10 - j * 1.6, 1); // saw-tooth roof
    box(g, '#42291d', x + 30, y - h - 16, 5, 16); box(g, '#c9704a', x + 30, y - h - 16, 5, 2);
    for (let k = 0; k < 4; k++) box(g, k === i % 4 ? '#c98f5e' : '#ffd58a', x + 4 + k * 9, y - h + 5, 5, 4);
  }
}
function gear(g, x, y, r, turn, color, teeth) {
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const d = Math.hypot(dx, dy); if (d > 2 && d <= (Math.sin(Math.atan2(dy, dx) * teeth + turn) > 0 ? r : r - 2.6)) box(g, color, x + dx, y + dy, 1, 1); }
}
function machines(g, tick, W, H, c) {
  for (let x = W - 44, i = 0; x > Math.max(W * 0.45, 130); x -= 46, i++) for (let k = 0; k < 3; k++) { const t = (tick * 0.35 + k * 7 + i * 3) % 21; g.globalAlpha = 0.5 - t / 45; box(g, '#f3e4d3', x + 31 + t * 0.6, H - c.depth - 18 - (i * 5) % 8 - t * 0.9, 3 + t / 4, 2 + t / 6); }
  g.globalAlpha = 1;
  if (W > 260) { const x = W * 0.38, y = H - c.depth - 4; gear(g, Math.round(x), y, 11, tick / 5, '#d9a566', 8); gear(g, Math.round(x) + 18, y + 3, 8, -tick / 5 * 1.33 + 0.4, '#b98350', 6); box(g, c.ground[0], x - 14, H - c.depth, 46, 5); box(g, c.ground[1], x - 14, H - c.depth + 5, 46, 5); }
}
function waves(g, tick, W, H, c) { for (let i = 0; i < W / 16; i++) box(g, '#a9e2f0', (i * 47 + Math.round(Math.sin(tick / 9 + i) * 3)) % (W - 5), H - c.depth - 11 + (i * 5) % 9, 5 + i % 4, 1); }
function balloons(g, tick, W, H) { if (W > 190) { const s = Math.sin(tick / 16) * 2; balloon(g, W * 0.56, H * 0.36 + s, '#257de0', '#6fb0f5'); balloon(g, W * 0.86, H * 0.3 - s, '#f47230', '#ffb083'); } }

function sheet(W, H) { const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; return [canvas, canvas.getContext('2d')]; }
function paintSky(g, c, W, H) {
  const band = (H - c.depth) / c.sky.length;
  c.sky.forEach((color, i) => {
    const y = Math.round(i * band); box(g, color, 0, y, W, H - y);
    if (i) for (let x = 0; x < W; x += 2) { box(g, color, x, y - 1, 1, 1); box(g, color, x + (x % 4 ? 0 : 1), y - 3, 1, 1); } // dithered edge
  });
  if (c.stars) for (let i = 0; i < W / 5; i++) box(g, i % 4 ? '#8699b0' : '#c3cedb', (i * 73) % W, (i * 37) % (H * 0.6), 1, 1);
  const cx = Math.round(W * 0.72), cy = Math.round(H * (c.moon ? 0.38 : 0.5)), r = 11;
  if (W <= 190) return; // on a phone the text takes the whole width, so nothing bright goes behind it
  for (let y = -r; y <= r; y++) { const w = Math.round(Math.sqrt(r * r - y * y)); box(g, c.sun ?? c.moon, cx - w, cy + y, w * 2, 1); }
  if (c.moon) for (let y = -8; y <= 8; y++) { const w = Math.round(Math.sqrt(64 - y * y)); box(g, c.sky[2], cx + 5 - w, cy - 3 + y, w * 2, 1); }
}
function paintLand(g, c, W, H) {
  c.land(g, W, H, c);
  const low = Math.round(c.depth * 0.55); box(g, c.ground[0], 0, H - c.depth, W, c.depth); box(g, c.ground[1], 0, H - low, W, c.depth);
  for (let x = 0; x < W; x += 2) if ((x * 7) % 5 < 2) box(g, c.ground[1], x, H - low - 1, 2, 1);
  for (let i = 0; i < W / 9; i++) box(g, c.ground[1], (i * 41) % W, H - c.depth + 2 + (i * 5) % Math.round(c.depth / 3), 2, 1);
  if (c.land === railway) { box(g, '#5d6470', 0, H - 7, W, 1); for (let x = 0; x < W; x += 5) box(g, '#74512f', x, H - 6, 3, 2); }
}
// parts: [{ c, x, w }] — lands from left to right; neighbours overlap a little with a ragged border.
function backdrop(sky, parts, W, H) {
  const [canvas, g] = sheet(W, H); paintSky(g, sky, W, H);
  if (parts.length === 1) paintLand(g, parts[0].c, W, H);
  else parts.forEach(({ c, x, w }, i) => {
    const [land, l] = sheet(w, H); paintLand(l, c, w, H);
    if (i) for (let y = 0; y < H; y++) l.clearRect(0, y, (y * 7 + (y >> 2) * 5) % 6, 1);
    g.drawImage(land, x, 0);
  });
  return canvas;
}
const spriteCache = new Map();
function sprite(rows, key, flip) {
  const id = key + (flip ? 'f' : ''); if (spriteCache.has(id)) return spriteCache.get(id);
  const canvas = document.createElement('canvas'); canvas.width = rows[0].length; canvas.height = rows.length;
  const g = canvas.getContext('2d');
  rows.forEach((row, y) => row.forEach((color, x) => { if (color) { g.fillStyle = color; g.fillRect(flip ? row.length - 1 - x : x, y, 1, 1); } }));
  spriteCache.set(id, canvas); return canvas;
}
function balloon(g, x, y, color, light) {
  for (let i = 0; i < 13; i++) { const w = Math.round(Math.sqrt(36 - (i - 5) ** 2 * (i > 5 ? 0.55 : 1.2)) || 1); box(g, color, x - w, y + i, w * 2, 1); box(g, light, x - w / 2, y + i, w * 0.6, 1); }
  box(g, '#5b3a1c', x - 2, y + 16, 4, 3); box(g, '#5b3a1c88', x - 2, y + 13, 1, 3); box(g, '#5b3a1c88', x + 1, y + 13, 1, 3);
}

// people: [{ id, boardId, gender, look, busy }] — free staff stroll along the ground, busy ones work at a desk.
// lands: competencies on the board, each keeps its people on its own land; null for the other pages.
export default function HeroScene({ theme, lands = null, people = [] }) {
  const key = lands?.join() ?? '';
  const ref = useRef(null), latest = useRef(people); latest.current = people;
  useEffect(() => {
    const canvas = ref.current, ctx = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)'), walkers = new Map();
    const ids = key ? key.split(',') : [], depth = ids.length ? 24 : 12, c = { ...(SCENES[theme] ?? SCENES.all), depth }; // depth of the ground
    let W = 0, H = 0, back = null, tick = 0, parts = [];
    const draw = () => {
      if (!back) return;
      ctx.drawImage(back, 0, 0);
      for (let i = 0; i < W / 130; i++) { // clouds
        const x = (i * 137 + tick * (0.12 + i % 2 * 0.05)) % (W + 50) - 40, y = H - 46 + (i * 17) % 5; // below the heading
        ctx.globalAlpha = 0.5; box(ctx, c.cloud, x, y, 30, 4); box(ctx, c.cloud, x + 6, y - 3, 15, 3); box(ctx, c.cloud, x + 3, y + 4, 18, 1); ctx.globalAlpha = 1;
      }
      for (const p of parts) if (p.c.live) { ctx.save(); ctx.beginPath(); ctx.rect(p.x, 0, p.w, H); ctx.clip(); ctx.translate(p.x, 0); p.c.live(ctx, tick, p.w, H, p.c); ctx.restore(); }
      const cast = getStaffCharacters(); if (!cast.length) return;
      const list = parts.flatMap(part => {
        // A narrow land has room for a few people only: those who work come first.
        const own = latest.current.filter(p => parts.length === 1 || p.boardId === part.id).sort((a, b) => b.busy - a.busy).slice(0, Math.max(1, Math.floor(part.w / (parts.length > 1 ? 34 : 21))));
        return own.map((p, i) => {
          let w = walkers.get(p.id);
          if (!w) walkers.set(p.id, w = { x: part.x + part.w * (0.06 + 0.88 * (i + 0.5) / own.length), dir: i % 2 ? 1 : -1, rest: 20 + (i * 37) % 60, lane: (i * 2) % 5 });
          w.lo = part.x + 10; w.hi = part.x + part.w - 10; w.x = Math.max(w.lo, Math.min(w.x, w.hi)); return { p, w };
        });
      }).sort((a, b) => a.w.lane - b.w.lane);
      for (const { p, w } of list) {
        const who = personPalette(p, 0), look = cast[who], foot = H - FEET + w.lane; if (!look) continue;
        const put = (rows, key, flip) => ctx.drawImage(sprite(rows, `${who}:${key}`, flip), Math.round(w.x) - 8, foot - rows.length);
        box(ctx, '#00000026', w.x - 5, foot - 1, 10, 2);
        if (p.busy) { // at a small desk with a laptop, screen glow blinking
          const f = 3 + (Math.floor(tick / 3) + w.lane) % 2; put(look.down[f], 'd' + f);
          box(ctx, '#7a4f2b', w.x - 10, foot - 8, 20, 2); box(ctx, '#5f3b1e', w.x - 9, foot - 6, 2, 7); box(ctx, '#5f3b1e', w.x + 7, foot - 6, 2, 7);
          box(ctx, '#27323f', w.x - 5, foot - 14, 10, 6); box(ctx, tick % 14 < 7 ? '#7fe3ff' : '#c4f3ff', w.x - 1, foot - 12, 2, 2);
        } else if (w.rest > 0) { w.rest--; put(look.down[1], 'd1'); }
        else {
          w.x += w.dir * 0.8; if (w.x <= w.lo || w.x >= w.hi) w.dir = w.x <= w.lo ? 1 : -1;
          if (!still.matches && Math.random() < 0.012) { w.rest = 25 + Math.random() * 70; if (Math.random() < 0.5) w.dir *= -1; }
          const f = [0, 1, 2, 1][Math.floor(tick / 2) % 4]; put(look.right[f], 'r' + f, w.dir < 0);
        }
      }
    };
    const resize = () => {
      const r = canvas.parentElement.getBoundingClientRect(), w = Math.ceil(r.width / PX), h = Math.ceil(r.height / PX);
      if (!w || !h || w === W && h === H) return;
      canvas.width = W = w; canvas.height = H = h; canvas.style.width = W * PX + 'px'; canvas.style.height = H * PX + 'px';
      const count = Math.max(1, Math.min(ids.length, Math.floor(W / 58))), step = W / count; // a phone shows the first lands only
      parts = ids.length > 1 ? ids.slice(0, count).map((id, i) => { const x = Math.max(0, Math.round(i * step) - (i ? 3 : 0)); return { id, x, w: Math.round((i + 1) * step) - x, c: { ...SCENES[id], depth, small: true } }; }) : [{ id: ids[0], x: 0, w: W, c }];
      walkers.clear(); back = backdrop(c, parts, W, H); draw();
    };
    const observer = new ResizeObserver(resize); observer.observe(canvas.parentElement); resize();
    loadPixelAssets().then(draw).catch(() => { /* the landscape works without people */ });
    const timer = setInterval(() => { if (document.hidden || still.matches) return; tick++; draw(); }, 1000 / FPS);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, [theme, key]);
  return <canvas ref={ref} className="hero-canvas" aria-hidden="true" />;
}
