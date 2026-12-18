import { OfficeState } from '../vendor/pixel-agents/webview-ui/src/office/engine/officeState.js';
import { startGameLoop } from '../vendor/pixel-agents/webview-ui/src/office/engine/gameLoop.js';
import { renderFrame } from '../vendor/pixel-agents/webview-ui/src/office/engine/renderer.js';
import { buildDynamicCatalog } from '../vendor/pixel-agents/webview-ui/src/office/layout/furnitureCatalog.js';
import { getCharacterSprites, setCharacterTemplates } from '../vendor/pixel-agents/webview-ui/src/office/sprites/spriteData.js';
import { getCachedSprite } from '../vendor/pixel-agents/webview-ui/src/office/sprites/spriteCache.js';
import { setFloorSprites } from '../vendor/pixel-agents/webview-ui/src/office/floorTiles.js';
import { setWallSprites } from '../vendor/pixel-agents/webview-ui/src/office/wallTiles.js';
import { setCarpetSprites } from '../vendor/pixel-agents/webview-ui/src/office/sprites/carpetTiles.js';
import { setProviderCapabilities } from '../vendor/pixel-agents/webview-ui/src/office/toolUtils.js';
import { CharacterState, Direction, TILE_SIZE, TileType } from '../vendor/pixel-agents/webview-ui/src/office/types.js';
import type { OfficeLayout, PlacedFurniture } from '../vendor/pixel-agents/webview-ui/src/office/types.js';
import { beachSpot, roles, roomGeometry, ROOMS_PER_FLOOR, SEA_ROWS } from './office-model.js';
import { buildStaffCharacters, spriteIndex } from './staff-sprites.js';

export interface OfficeAgent {
  id: string; taskId: string; title: string; boardId: string; role: keyof typeof roles;
  state: string; runner: string; needsAttention: boolean; waitingForReview: boolean; slot: number;
  employee?: { id: string; name: string; gender: 'F' | 'M'; look: number; boardId: string } | null;
}
// Recolored staff sprites (girls first, then boys); see staff-sprites.js.
let staffCharacters: any[] = [];
export const getStaffCharacters = () => staffCharacters;
// Palette of a staff member's fixed sprite; people without a staff record get a boy look by seat.
export const personPalette = (employee: OfficeAgent['employee'], fallback: number) => employee ? spriteIndex(employee.gender, employee.look) : spriteIndex('M', fallback);
let loading: Promise<void> | null = null;
export function loadPixelAssets(): Promise<void> {
  if (!loading) loading = fetch('/pixel-agents/assets.json').then(async response => {
    if (!response.ok) throw new Error(`Графика офиса недоступна (${response.status})`);
    const assets = await response.json();
    if (!assets.characters?.length || !assets.furniture?.catalog?.length) throw new Error('Неполный набор графики Pixel Agents');
    buildDynamicCatalog(assets.furniture); staffCharacters = buildStaffCharacters(assets.characters); setCharacterTemplates(staffCharacters);
    setFloorSprites(assets.floors); setWallSprites(assets.walls); setCarpetSprites(assets.carpets);
    setProviderCapabilities({ readingTools: ['Review'], subagentToolNames: [] });
  }).catch(error => { loading = null; throw error; });
  return loading;
}
export function createOfficeLayout(): OfficeLayout {
  const cols = 34, rows = 26;
  const tiles: OfficeLayout['tiles'] = [], tileColors: OfficeLayout['tileColors'] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const wall = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
    tiles.push(wall ? TileType.WALL : TileType.FLOOR_2);
    tileColors.push(wall ? { h: 100, s: 15, b: -20, c: 0 } : { h: 38, s: 22, b: 5, c: 0 });
  }
  const furniture: PlacedFurniture[] = [];
  for (let i = 0; i < 20; i++) {
    const col = 3 + (i % 5) * 6, row = 4 + Math.floor(i / 5) * 5;
    furniture.push({ uid: `desk-${i}`, type: 'DESK_FRONT', col, row },
      { uid: `pc-${i}`, type: 'PC_FRONT_OFF', col: col + 1, row: row - 1 },
      { uid: `seat-${i}`, type: 'CUSHIONED_CHAIR_BACK', col: col + 1, row: row + 2 });
  }
  furniture.push({ uid: 'board', type: 'WHITEBOARD', col: 14, row: 1 },
    { uid: 'plant-left', type: 'LARGE_PLANT', col: 1, row: 1 },
    { uid: 'plant-right', type: 'LARGE_PLANT', col: 30, row: 1 },
    { uid: 'shelf', type: 'DOUBLE_BOOKSHELF', col: 6, row: 1 },
    { uid: 'sofa', type: 'SOFA_FRONT', col: 3, row: 23 },
    { uid: 'coffee', type: 'COFFEE_TABLE', col: 28, row: 23 });
  return { version: 1, layoutRevision: 1, cols, rows, tiles, tileColors, furniture, pets: [] };
}
// Meeting floor: 3×2 rooms (see roomGeometry) with a table, whiteboard and plant,
// partition walls with a two-tile door to the corridor.
export function createMeetingLayout(): OfficeLayout {
  const cols = 34, rows = 26;
  const doors = new Set<string>();
  for (let k = 0; k < ROOMS_PER_FLOOR; k++) { const g = roomGeometry(k); for (const c of g.doorCols) doors.add(`${c},${g.doorRow}`); }
  const tiles: OfficeLayout['tiles'] = [], tileColors: OfficeLayout['tileColors'] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const outer = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
    const partition = ((row === 11 || row === 14) || ((col === 11 || col === 22) && (row < 12 || row > 13))) && !doors.has(`${col},${row}`);
    const corridor = row === 12 || row === 13;
    tiles.push(outer || partition ? TileType.WALL : corridor ? TileType.FLOOR_1 : TileType.FLOOR_3);
    tileColors.push(outer || partition ? { h: 100, s: 15, b: -20, c: 0 } : corridor ? { h: 38, s: 18, b: 0, c: 0 } : { h: 200, s: 18, b: 8, c: 0 });
  }
  const furniture: PlacedFurniture[] = [];
  for (let k = 0; k < ROOMS_PER_FLOOR; k++) {
    const g = roomGeometry(k), [tc, tr] = g.table;
    furniture.push({ uid: `table-${k}`, type: 'TABLE_FRONT', col: tc, row: tr });
    for (const dc of [-1, 0, 1]) {
      furniture.push({ uid: dc === 0 ? `room-${k}-executor` : `room-${k}-top${dc}`, type: 'CUSHIONED_CHAIR_FRONT', col: g.executorSeat[0] + dc, row: g.executorSeat[1] },
        { uid: dc === 0 ? `room-${k}-critic` : `room-${k}-bottom${dc}`, type: 'CUSHIONED_CHAIR_BACK', col: g.criticSeat[0] + dc, row: g.criticSeat[1] });
    }
    furniture.push({ uid: `wb-${k}`, type: 'WHITEBOARD', col: g.top ? g.col + 4 : g.col + 1, row: g.row },
      { uid: `plant-${k}`, type: 'PLANT', col: g.col + 8, row: g.row });
  }
  furniture.push({ uid: 'c-plant-l', type: 'LARGE_PLANT', col: 1, row: 12 }, { uid: 'c-plant-r', type: 'LARGE_PLANT', col: 31, row: 12 });
  return { version: 1, layoutRevision: 1, cols, rows, tiles, tileColors, furniture, pets: [] };
}

// Beach (rest zone): the engine draws only the sand; drawBeach paints everything else —
// sea, surf, palms, volleyball court, bar, sand castle, loungers and the people (staff sprites)
// doing beach things. Pixel Agents has no beach furniture, so nothing comes from its catalog.
export function createBeachLayout(): OfficeLayout {
  const cols = 34, rows = 26;
  const tiles: OfficeLayout['tiles'] = [], tileColors: OfficeLayout['tileColors'] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    tiles.push(row < SEA_ROWS ? TileType.VOID : TileType.FLOOR_1);
    tileColors.push({ h: 44, s: 58, b: row === SEA_ROWS ? 8 : 24 + ((col * 7 + row * 3) % 4), c: -12 });
  }
  return { version: 1, layoutRevision: 1, cols, rows, tiles, tileColors, furniture: [], pets: [] };
}
// A resting staff member on spot `spot` (see beachSpot in office-model.js).
export interface BeachPerson { key: string; palette: number; label: string; spot: number; }

const UMBRELLAS = ['#e0574a', '#2f7fc1', '#f2a33a', '#3d9b6a'];
const RINGS = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#ff9f1c', '#c77dff', '#80ed99'];
// Positions in tile units (feet point). The scene is 34×26 tiles.
const LOUNGERS = [[3, 10.2], [6, 10.2], [9.6, 10.2], [12.6, 10.2], [19.4, 10.2], [22.4, 10.2], [26, 10.2], [29, 10.2]];
const SWIMS = [[6, 4.6], [10.5, 5.6], [14, 3.8], [27.5, 5.2], [23, 3.4], [30.5, 3.6]];
const BAR = [[3.6, 23.6], [5.4, 23.6], [7.2, 23.6]];
const CASTLE = { at: [12, 16.2], builders: [[10.4, 16.6], [13.7, 17.2]] };
const COURT = { x0: 18.5, x1: 31.5, y0: 12.8, y1: 20, net: 25, left: [[21, 15], [22.2, 18.4]], right: [[28.6, 15], [27.6, 18.4]] };
const PALMS = [[1.3, 12.5], [16.6, 21.5], [32.7, 11.8], [32.4, 24.2], [10.8, 24.6], [16.2, 12.2]];
// Walk routes: back and forth along a polyline.
const ROUTES = [[[2, 8.4], [31.5, 8.4]], [[31.5, 8.6], [2, 8.6]], [[16.2, 14], [16.2, 20.5], [9, 20.5]],
  [[4, 13.5], [8, 13.5], [8, 18.6]], [[20, 21.4], [31, 21.4]], [[14.5, 23.6], [30, 23.6]]];

function routePoint(route: number[][], t: number, phase: number) {
  const lengths = route.slice(1).map((p, i) => Math.hypot(p[0] - route[i][0], p[1] - route[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  let d = (t * 1.1 + phase * total) % (2 * total);
  const back = d > total; if (back) d = 2 * total - d;
  for (let i = 0; i < lengths.length; i++) {
    if (d <= lengths[i] || i === lengths.length - 1) {
      const a = route[i], b = route[i + 1], k = Math.min(1, d / lengths[i]);
      let dx = b[0] - a[0], dy = b[1] - a[1]; if (back) { dx = -dx; dy = -dy; }
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? Direction.RIGHT : Direction.LEFT) : (dy > 0 ? Direction.DOWN : Direction.UP);
      return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, dir };
    }
    d -= lengths[i];
  }
  return { x: route[0][0], y: route[0][1], dir: Direction.DOWN };
}

function drawBeach(ctx: CanvasRenderingContext2D, people: BeachPerson[], ox: number, oy: number, zoom: number, time: number, ratio: number) {
  const T = TILE_SIZE * zoom, X = (c: number) => ox + c * T, Y = (r: number) => oy + r * T;
  ctx.imageSmoothingEnabled = false;
  const sprite = (palette: number, dir: number, frame: number) => getCachedSprite(getCharacterSprites(palette).walk[dir as 0][frame % 4], zoom);
  const shadow = (x: number, y: number, w = 0.45) => { ctx.fillStyle = '#7a5a2a33'; ctx.beginPath(); ctx.ellipse(X(x), Y(y), w * T, w * T * 0.35, 0, 0, Math.PI * 2); ctx.fill(); };
  const person = (palette: number, x: number, y: number, dir: number, frame: number, lift = 0) => {
    const img = sprite(palette, dir, frame); shadow(x, y);
    ctx.drawImage(img, Math.round(X(x) - img.width / 2), Math.round(Y(y) - img.height - lift * T));
  };
  const labels: [string, number, number][] = [], bubbles: [string, number, number][] = [];

  // Sea: depth gradient, sparkles, rolling wave crests and foam on the shore.
  const sea = ctx.createLinearGradient(0, Y(0), 0, Y(SEA_ROWS));
  sea.addColorStop(0, '#1d6fa5'); sea.addColorStop(0.6, '#3aa6c9'); sea.addColorStop(1, '#7fd8dc');
  ctx.fillStyle = sea; ctx.fillRect(X(0), Y(0), 34 * T, SEA_ROWS * T);
  for (let r = 0; r < SEA_ROWS; r++) for (let c = 0; c < 34; c += 2.5) {
    const shift = ((time * 0.5 + r * 1.3 + c * 0.7) % 2.5) * T;
    ctx.fillStyle = `rgba(255,255,255,${0.18 + 0.12 * Math.sin(time * 2 + c + r)})`;
    ctx.fillRect(X(c) + shift, Y(r + 0.5), T * 0.8, Math.max(1, zoom));
  }
  const swell = Math.sin(time * 1.2);
  ctx.fillStyle = '#c9b58c'; ctx.fillRect(X(0), Y(SEA_ROWS), 34 * T, T * 0.9); // wet sand
  ctx.fillStyle = '#ffffffd9';
  ctx.beginPath(); ctx.moveTo(X(0), Y(SEA_ROWS));
  for (let c = 0; c <= 34; c += 0.5) ctx.lineTo(X(c), Y(SEA_ROWS + 0.15 + 0.18 * Math.sin(c * 1.3 + time * 1.6) + 0.1 * swell));
  ctx.lineTo(X(34), Y(SEA_ROWS - 0.2)); ctx.lineTo(X(0), Y(SEA_ROWS - 0.2)); ctx.closePath(); ctx.fill();
  // Seagulls over the water.
  ctx.strokeStyle = '#f4f7f7'; ctx.lineWidth = Math.max(1, zoom * 0.8);
  for (let g = 0; g < 3; g++) {
    const gx = (time * (1 + g * 0.3) + g * 11) % 38 - 2, gy = 1 + g * 0.7 + Math.sin(time + g) * 0.3, flap = Math.sin(time * 6 + g) * 0.15;
    ctx.beginPath(); ctx.moveTo(X(gx - 0.35), Y(gy - flap)); ctx.lineTo(X(gx), Y(gy + 0.12)); ctx.lineTo(X(gx + 0.35), Y(gy - flap)); ctx.stroke();
  }

  // Who does what.
  const by: Record<string, BeachPerson[]> = {};
  for (const p of people) { const { activity, index } = beachSpot(p.spot); (by[activity] ??= [])[index] = p; }
  const list = (a: string) => (by[a] ?? []).map((p, i) => [p, i] as const).filter(([p]) => p);

  // Swimmers (in the water: only the upper body above a rubber ring) and the surfer.
  for (const [p, i] of list('swim')) {
    const [sx, sy] = SWIMS[i % SWIMS.length], bob = Math.sin(time * 2.2 + i) * 0.08, x = sx + Math.sin(time * 0.4 + i) * 0.8;
    const img = sprite(p.palette, Direction.DOWN, 0), top = Y(sy + bob) - img.height * 0.55;
    ctx.save(); ctx.beginPath(); ctx.rect(X(x) - img.width, top, img.width * 2, img.height * 0.5); ctx.clip();
    ctx.drawImage(img, Math.round(X(x) - img.width / 2), Math.round(top)); ctx.restore();
    ctx.strokeStyle = RINGS[i % RINGS.length]; ctx.lineWidth = T * 0.18;
    ctx.beginPath(); ctx.ellipse(X(x), Y(sy + bob) - img.height * 0.08, T * 0.42, T * 0.16, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = Math.max(1, zoom * 0.6);
    ctx.beginPath(); ctx.ellipse(X(x), Y(sy + bob) - img.height * 0.02, T * 0.6, T * 0.2, 0, 0, Math.PI); ctx.stroke();
    labels.push([p.label, x, sy + 0.25]);
  }
  for (const [p] of list('surf')) {
    const x = (time * 2.2) % 40 - 3, y = 2.6 + Math.sin(time * 1.5) * 0.25;
    ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.ellipse(X(x - 1.1), Y(y + 0.05), T * 0.9, T * 0.18, 0, 0, Math.PI * 2); ctx.fill(); // wake
    ctx.fillStyle = '#ff7b54'; ctx.beginPath(); ctx.ellipse(X(x), Y(y), T * 0.95, T * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3'; ctx.fillRect(X(x - 0.8), Y(y - 0.03), T * 1.6, T * 0.06);
    const img = sprite(p.palette, Direction.RIGHT, 1);
    ctx.drawImage(img, Math.round(X(x) - img.width / 2), Math.round(Y(y) - img.height + T * 0.05));
    labels.push([p.label, x, y + 0.3]);
    if (Math.sin(time * 0.7) > 0.6) bubbles.push(['🤙', x, y - 2.1]);
  }

  // Ground objects and people, painted back-to-front by their feet line.
  const scene: [number, () => void][] = [];
  // Volleyball court: lines, net and a ball flying between the players.
  ctx.strokeStyle = '#fff8e0cc'; ctx.lineWidth = Math.max(1, zoom * 0.7);
  ctx.strokeRect(X(COURT.x0), Y(COURT.y0), (COURT.x1 - COURT.x0) * T, (COURT.y1 - COURT.y0) * T);
  const volley = list('volley');
  const left = volley.filter(([, i]) => i % 2 === 0).map(([p, i]) => ({ p, at: COURT.left[(i / 2) | 0] }));
  const right = volley.filter(([, i]) => i % 2 === 1).map(([p, i]) => ({ p, at: COURT.right[(i / 2) | 0] }));
  const players = [...left, ...right];
  const rally = 1.6, hit = Math.floor(time / rally), k = (time % rally) / rally;
  const fromTeam = hit % 2 === 0 ? left : right, toTeam = hit % 2 === 0 ? right : left;
  for (const { p, at } of players) {
    const isLeft = left.some(l => l.p === p);
    const striker = (fromTeam[(hit >> 1) % Math.max(1, fromTeam.length)]?.p === p && k < 0.15) || (toTeam[((hit + 1) >> 1) % Math.max(1, toTeam.length)]?.p === p && k > 0.85);
    const sway = Math.sin(time * 2 + at[0]) * 0.25;
    scene.push([at[1], () => person(p.palette, at[0] + sway, at[1], isLeft ? Direction.RIGHT : Direction.LEFT, Math.floor(time * 5 + at[0]), striker ? 0.35 : 0)]);
    labels.push([p.label, at[0] + sway, at[1] + 0.15]);
  }
  scene.push([(COURT.y0 + COURT.y1) / 2, () => {
    // The net stands in the plane x = net: ground line y0…y1, top 1.3 tiles higher on screen.
    const nx = X(COURT.net), H = 1.3, w = T * 0.16;
    ctx.fillStyle = '#2b2b2b33'; ctx.fillRect(nx - w, Y(COURT.y0 - H), 2 * w, (COURT.y1 - COURT.y0 + H) * T);
    ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = Math.max(1, zoom * 0.5);
    for (let r = COURT.y0 - H; r < COURT.y1; r += 0.3) { ctx.beginPath(); ctx.moveTo(nx - w, Y(r)); ctx.lineTo(nx + w, Y(r + 0.15)); ctx.stroke(); }
    ctx.fillStyle = '#5b4632'; for (const py of [COURT.y0, COURT.y1]) ctx.fillRect(nx - zoom, Y(py - H - 0.1), 2 * zoom, (H + 0.1) * T);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(nx - w, Y(COURT.y0 - H), 2 * w, Math.max(2, zoom * 1.2));
  }]);
  if (fromTeam.length && toTeam.length) {
    const a = fromTeam[(hit >> 1) % fromTeam.length].at, b = toTeam[((hit + 1) >> 1) % toTeam.length].at;
    const bx = a[0] + (b[0] - a[0]) * k, by2 = a[1] + (b[1] - a[1]) * k, h = 2.6 * 4 * k * (1 - k) + 1.6;
    scene.push([30, () => {
      shadow(bx, by2, 0.18);
      const r = T * 0.3, cx = X(bx), cy = Y(by2 - h);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = Math.max(1, zoom * 0.9);
      ctx.strokeStyle = '#f2a33a'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.75, 0.3 + time * 6, 2.2 + time * 6); ctx.stroke();
      ctx.strokeStyle = '#2f7fc1'; ctx.beginPath(); ctx.arc(cx, cy, r * 0.75, 3.4 + time * 6, 5.3 + time * 6); ctx.stroke();
      ctx.strokeStyle = '#33415580'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    }]);
  } else if (players.length === 1) { // alone: practises juggling
    const { at } = players[0], h = 1.6 + Math.abs(Math.sin(time * 3)) * 1.2;
    scene.push([30, () => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(X(at[0] + 0.3), Y(at[1] - h), T * 0.2, 0, Math.PI * 2); ctx.fill(); }]);
  }
  // Sand castle with builders and a bucket.
  scene.push([CASTLE.at[1], () => {
    const [cx, cy] = CASTLE.at, sand = '#d9b46a', dark = '#b8914a';
    ctx.fillStyle = dark; ctx.fillRect(X(cx - 1), Y(cy - 0.2), T * 2, T * 0.25);
    ctx.fillStyle = sand; ctx.fillRect(X(cx - 0.9), Y(cy - 0.9), T * 1.8, T * 0.75);
    for (const [tx, th] of [[-0.9, 1.4], [0.55, 1.4], [-0.2, 1.9]] as const) {
      ctx.fillStyle = sand; ctx.fillRect(X(cx + tx), Y(cy - th), T * 0.4, T * (th - 0.15));
      ctx.fillStyle = dark; for (let b = 0; b < 3; b++) ctx.fillRect(X(cx + tx + b * 0.15), Y(cy - th - 0.12), T * 0.08, T * 0.12);
    }
    ctx.fillStyle = '#5b4632'; ctx.fillRect(X(cx), Y(cy - 2.7), Math.max(1, zoom), T * 0.8);
    ctx.fillStyle = '#e0574a'; ctx.beginPath(); ctx.moveTo(X(cx), Y(cy - 2.7)); ctx.lineTo(X(cx + 0.45 + Math.sin(time * 4) * 0.05), Y(cy - 2.55)); ctx.lineTo(X(cx), Y(cy - 2.4)); ctx.fill();
    ctx.fillStyle = '#3aa6c9'; ctx.fillRect(X(cx + 1.3), Y(cy + 0.1), T * 0.35, T * 0.35); ctx.fillStyle = '#2a7f9c'; ctx.fillRect(X(cx + 1.3), Y(cy + 0.1), T * 0.35, T * 0.08);
  }]);
  for (const [p, i] of list('castle')) {
    const [bx, by] = CASTLE.builders[i % 2];
    scene.push([by, () => person(p.palette, bx, by, i % 2 ? Direction.LEFT : Direction.RIGHT, Math.floor(time * 2 + i) % 2 ? 1 : 3, Math.abs(Math.sin(time * 3 + i)) * 0.06)]);
    labels.push([p.label, bx, by + 0.15]);
  }
  // Beach bar: straw-roof hut, counter, drinks and a sign.
  scene.push([22.6, () => {
    ctx.fillStyle = '#7a5532'; for (const px of [1.8, 8.2]) ctx.fillRect(X(px), Y(19.4), T * 0.25, T * 3.2);
    ctx.fillStyle = '#9b6b3d'; ctx.fillRect(X(1.6), Y(21.4), T * 7, T * 1.2);
    ctx.fillStyle = '#c48a4f'; ctx.fillRect(X(1.6), Y(21.4), T * 7, T * 0.25);
    const drinks = ['#ff7b54', '#ffd23f', '#4ecdc4', '#c77dff'];
    drinks.forEach((c, d) => { ctx.fillStyle = c; ctx.fillRect(X(2.4 + d * 1.6), Y(21.0), T * 0.25, T * 0.4); ctx.fillStyle = '#fff'; ctx.fillRect(X(2.55 + d * 1.6), Y(20.8), Math.max(1, zoom * 0.6), T * 0.3); });
    ctx.fillStyle = '#e6c46a'; ctx.beginPath(); ctx.moveTo(X(1), Y(19.6)); ctx.lineTo(X(5.2), Y(17.6)); ctx.lineTo(X(9.4), Y(19.6)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(1, zoom * 0.7);
    for (let f = 1.2; f < 9.4; f += 0.45) { ctx.beginPath(); ctx.moveTo(X(f), Y(19.6)); ctx.lineTo(X(f + 0.05), Y(19.95)); ctx.stroke(); }
    ctx.fillStyle = '#3b2a1c'; ctx.font = `bold ${Math.max(8, zoom * 6) * 1}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('БАР', X(5.2), Y(18.9));
  }]);
  for (const [p, i] of list('bar')) {
    const [bx, by] = BAR[i % BAR.length];
    scene.push([by, () => person(p.palette, bx, by, Direction.UP, 0)]);
    labels.push([p.label, bx, by + 0.15]);
    if (Math.sin(time * 0.8 + i * 2.1) > 0.4) bubbles.push(['🍹', bx, by - 2.3]);
  }
  // Loungers with umbrellas; sunbathers lie on them (rotated sprite).
  const lying = new Map(list('lounge').map(([p, i]) => [i, p]));
  LOUNGERS.forEach(([lx, ly], i) => {
    scene.push([ly, () => {
      const x = X(lx - 1), y = Y(ly - 0.7);
      ctx.fillStyle = '#8a5a34'; ctx.fillRect(x, y + T * 0.45, T * 2, T * 0.4);
      for (let s2 = 0; s2 < 7; s2++) { ctx.fillStyle = s2 % 2 ? '#f5f1e6' : UMBRELLAS[i % UMBRELLAS.length]; ctx.fillRect(x + T * (0.05 + s2 * 0.27), y + T * 0.3, T * 0.27, T * 0.45); }
      ctx.fillStyle = '#f5f1e6'; ctx.fillRect(x, y + T * 0.15, T * 0.45, T * 0.4);
      const p = lying.get(i);
      if (p) {
        const img = sprite(p.palette, Direction.DOWN, 1);
        ctx.save(); ctx.translate(x + T, y + T * 0.5); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
        labels.push([p.label, lx, ly + 0.1 + (i % 2) * 0.75]);
        const z = (time * 0.5 + i * 0.37) % 3; bubbles.push(['z', lx - 0.6 + z * 0.2, ly - 1.4 - z * 0.25]);
      }
      if (i % 2 === 0) {
        const ux = X(lx + 0.5), uy = Y(ly - 1.6);
        ctx.fillStyle = '#6b4a2e'; ctx.fillRect(ux - zoom, uy, 2 * zoom, T * 1.1);
        ctx.fillStyle = UMBRELLAS[(i / 2) % UMBRELLAS.length];
        ctx.beginPath(); ctx.moveTo(ux - T * 1.4, uy + T * 0.1); ctx.quadraticCurveTo(ux, uy - T * 1.3, ux + T * 1.4, uy + T * 0.1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffffff99'; ctx.beginPath(); ctx.moveTo(ux - T * 0.4, uy + T * 0.1); ctx.quadraticCurveTo(ux, uy - T * 1.15, ux + T * 0.4, uy + T * 0.1); ctx.closePath(); ctx.fill();
      }
    }]);
  });
  // Walkers stroll along the shore and between the activities.
  for (const [p, i] of list('walk')) {
    const at = routePoint(ROUTES[i % ROUTES.length], time, i * 0.37);
    scene.push([at.y, () => person(p.palette, at.x, at.y, at.dir, Math.floor(time * 7 + i))]);
    labels.push([p.label, at.x, at.y + 0.15]);
  }
  // A crab and palms.
  const crab = 4 + (Math.sin(time * 0.35) + 1) * 13;
  scene.push([8.9, () => {
    const cx = X(crab), cy = Y(8.9);
    ctx.fillStyle = '#e0574a'; ctx.beginPath(); ctx.ellipse(cx, cy, T * 0.22, T * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - T * 0.38, cy - T * 0.12, T * 0.12, T * 0.1); ctx.fillRect(cx + T * 0.26, cy - T * 0.12, T * 0.12, T * 0.1);
    ctx.fillStyle = '#222'; ctx.fillRect(cx - T * 0.08, cy - T * 0.12, zoom, zoom); ctx.fillRect(cx + T * 0.06, cy - T * 0.12, zoom, zoom);
  }]);
  PALMS.forEach(([px, py], n) => scene.push([py, () => {
    const sway = Math.sin(time * 0.9 + n) * 0.08;
    shadow(px + 0.6, py, 1.1);
    ctx.fillStyle = '#8b6239';
    for (let s2 = 0; s2 < 9; s2++) { const t2 = s2 / 9; ctx.fillStyle = s2 % 2 ? '#8b6239' : '#a0734a'; ctx.fillRect(X(px + Math.sin(t2 * 1.6) * 0.5 + sway * t2) - T * 0.17, Y(py - t2 * 3.6) - T * 0.4, T * 0.34, T * 0.42); }
    const tx = X(px + Math.sin(1.6) * 0.5 + sway), ty = Y(py - 3.6);
    for (let f = 0; f < 7; f++) {
      const a = -Math.PI / 2 + (f - 3) * 0.55 + sway * 2, len = T * (1.5 + (f % 2) * 0.3);
      const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len * 0.55 + T * 0.55;
      ctx.fillStyle = f % 2 ? '#2f8f46' : '#3fae56';
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo((tx + ex) / 2 + Math.sin(a) * T * 0.3, Math.min(ty, ey) - T * 0.45, ex, ey);
      ctx.quadraticCurveTo((tx + ex) / 2, (ty + ey) / 2 + T * 0.1, tx, ty); ctx.fill();
    }
    ctx.fillStyle = '#5b3a1e'; for (const [dx, dy] of [[-0.15, 0.15], [0.15, 0.2], [0, 0.32]]) { ctx.beginPath(); ctx.arc(tx + dx * T, ty + dy * T, T * 0.13, 0, Math.PI * 2); ctx.fill(); }
  }]));
  scene.sort((a, b) => a[0] - b[0]).forEach(([, draw]) => draw());

  // Names and speech bubbles on top.
  ctx.font = `${Math.max(8, Math.min(11, zoom * 5)) * ratio}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const [text, x, y] of labels) {
    const w = ctx.measureText(text).width;
    ctx.fillStyle = '#25372fd9'; ctx.fillRect(X(x) - w / 2 - 4 * ratio, Y(y) - ratio, w + 8 * ratio, 14 * ratio);
    ctx.fillStyle = '#f4f6ed'; ctx.fillText(text, X(x), Y(y));
  }
  ctx.font = `${Math.max(10, Math.min(16, zoom * 6)) * ratio}px system-ui`;
  for (const [text, x, y] of bubbles) { ctx.fillStyle = text === 'z' ? '#2a4a5acc' : '#000'; ctx.fillText(text, X(x), Y(y)); }
}

// A character on the canvas. `key` is stable across snapshots; `seat` is a chair uid.
export interface OfficePerson {
  key: string; taskId: string; palette: number; seat: string; label: string; tone: 'executor' | 'critic';
  active: boolean; tool: string | null; attention: boolean; icon?: string | null; iconTone?: 'good' | 'bad' | 'info';
  enter?: [number, number]; exit?: [number, number] | null;
}
// An empty chair with the name of a participant who is busy elsewhere.
export interface OfficePlate { key: string; taskId: string; tile: [number, number]; text: string; }

export function mountOffice(canvas: HTMLCanvasElement, selectTask: (id: string) => void, kind: 'work' | 'meet' | 'beach' = 'work') {
  const office = new OfficeState(kind === 'meet' ? createMeetingLayout() : kind === 'beach' ? createBeachLayout() : createOfficeLayout());
  let resting: BeachPerson[] = [], clock = 0;
  const ids = new Map<string, number>(), exits = new Map<string, string>();
  let sequence = 1, current: OfficePerson[] = [], plates: OfficePlate[] = [], connected = true, zoom = 1, hydrated = false;
  let offset = { offsetX: 0, offsetY: 0 };
  const resize = new ResizeObserver(() => {
    const rect = canvas.getBoundingClientRect(), ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * ratio)); canvas.height = Math.max(1, Math.round(rect.height * ratio));
  });
  resize.observe(canvas);
  const pill = (ctx: CanvasRenderingContext2D, text: string, x: number, y: number, bg: string, fg: string, ratio: number) => {
    const width = ctx.measureText(text).width;
    ctx.fillStyle = bg; ctx.fillRect(x - width / 2 - 4 * ratio, y - ratio, width + 8 * ratio, 14 * ratio);
    ctx.fillStyle = fg; ctx.fillText(text, x, y);
  };
  const stop = startGameLoop(canvas, {
    update(dt) { if (connected) { office.update(dt); clock += dt; } },
    render(ctx) {
      zoom = Math.max(0.1, Math.min(canvas.width / (36 * TILE_SIZE), canvas.height / (28 * TILE_SIZE)));
      offset = renderFrame(ctx, canvas.width, canvas.height, office.tileMap, office.furniture, office.getCharacters(), zoom, 0, 0,
        { selectedAgentId: office.selectedAgentId, hoveredAgentId: null, hoveredTile: null, seats: office.seats, characters: office.characters },
        undefined, office.layout.tileColors, office.layout.cols, office.layout.rows);
      const ratio = window.devicePixelRatio || 1;
      if (kind === 'beach') drawBeach(ctx, resting, offset.offsetX, offset.offsetY, zoom, clock, ratio);
      ctx.font = `${Math.max(8, Math.min(11, zoom * 5)) * ratio}px system-ui`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      for (const plate of plates) {
        const x = offset.offsetX + (plate.tile[0] * TILE_SIZE + 8) * zoom, y = offset.offsetY + (plate.tile[1] * TILE_SIZE + 4) * zoom;
        pill(ctx, plate.text, x, y, '#f4f1e6e8', '#6b6250', ratio);
      }
      for (const person of current) {
        const ch = office.characters.get(ids.get(person.key)!); if (!ch) continue;
        const x = offset.offsetX + ch.x * zoom, y = offset.offsetY + (ch.y + 5) * zoom;
        pill(ctx, person.label, x, y, person.tone === 'critic' ? '#5b4568e8' : '#25372fe8', '#f4f6ed', ratio);
        if (person.icon) {
          const iy = offset.offsetY + (ch.y - 30) * zoom;
          ctx.font = `${Math.max(11, Math.min(18, zoom * 7)) * ratio}px system-ui`;
          const bg = person.iconTone === 'good' ? '#e1f0d2f2' : person.iconTone === 'bad' ? '#f8dcd6f2' : '#fffdf5f2';
          const w = ctx.measureText(person.icon).width + 8 * ratio, h = Math.max(11, Math.min(18, zoom * 7)) * ratio + 6 * ratio;
          ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect?.(x - w / 2, iy - 3 * ratio, w, h, 5 * ratio); ctx.fill();
          ctx.fillStyle = person.iconTone === 'bad' ? '#b0473a' : person.iconTone === 'good' ? '#4f7a32' : '#4a4a3a';
          ctx.fillText(person.icon, x, iy);
          ctx.font = `${Math.max(8, Math.min(11, zoom * 5)) * ratio}px system-ui`;
        }
      }
    }
  });
  const click = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect(), x = (e.clientX - rect.left) * canvas.width / rect.width, y = (e.clientY - rect.top) * canvas.height / rect.height;
    const id = office.getCharacterAt((x - offset.offsetX) / zoom, (y - offset.offsetY) / zoom);
    const person = current.find(p => ids.get(p.key) === id);
    if (person) { office.selectedAgentId = id; selectTask(person.taskId); }
  };
  canvas.addEventListener('click', click);
  return {
    // The beach has no engine characters: resting people are drawn lying on loungers.
    rest(people: BeachPerson[], online: boolean) { connected = online; resting = people; canvas.dataset.agents = String(people.length); canvas.dataset.active = '0'; },
    sync(people: OfficePerson[], online: boolean, namePlates: OfficePlate[] = []) {
      connected = online; current = people; plates = namePlates;
      const present = new Set(people.map(p => p.key));
      for (const [key, id] of ids) if (!present.has(key)) { office.removeAgent(id); ids.delete(key); exits.delete(key); }
      for (const person of people) {
        let id = ids.get(person.key);
        const fresh = id === undefined;
        if (fresh) {
          id = sequence++; ids.set(person.key, id);
          office.addAgent(id, person.palette, 0, person.seat, true);
          // Existing people are already in place when a floor opens; newcomers walk in.
          if (hydrated && person.enter) {
            const ch = office.characters.get(id)!;
            ch.tileCol = person.enter[0]; ch.tileRow = person.enter[1];
            ch.x = ch.tileCol * TILE_SIZE + 8; ch.y = ch.tileRow * TILE_SIZE + 8; ch.state = CharacterState.IDLE;
          }
        }
        const ch = office.characters.get(id!)!, exitKey = person.exit ? person.exit.join(',') : '';
        if (fresh || ch.isActive !== person.active || (!person.active && exits.get(person.key) !== exitKey)) {
          office.setAgentActive(id!, person.active);
          if (person.active) { office.setAgentTool(id!, person.tool); office.sendToSeat(id!); }
          else if (person.exit) office.walkToTile(id!, person.exit[0], person.exit[1]);
          exits.set(person.key, person.active ? '' : exitKey);
        }
        if (person.attention) office.showPermissionBubble(id!); else office.clearPermissionBubble(id!);
      }
      canvas.dataset.agents = String(people.length);
      canvas.dataset.active = String(people.filter(p => p.active).length);
      hydrated = true;
    },
    dispose() { stop(); resize.disconnect(); canvas.removeEventListener('click', click); }
  };
}
