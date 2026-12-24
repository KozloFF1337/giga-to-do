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
import { advanceCastle, beachSpot, castleState, hobbyOf, onMattress, playsCards, roles, roomGeometry, ROOMS_PER_FLOOR, SCENE_COLS, SCENE_ROWS, sceneCols, SEA_ROWS } from './office-model.js';
import { buildStaffCharacters, spriteIndex } from './staff-sprites.js';

export interface OfficeAgent {
  id: string; taskId: string; title: string; boardId: string; role: keyof typeof roles;
  state: string; runner: string; needsAttention: boolean; waitingForReview: boolean; slot: number;
  employee?: { id: string; name: string; gender: 'F' | 'M'; look: number; boardId: string } | null;
}
// Named staff sprites (girls first, then boys); see staff-sprites.js.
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
// `wing` is the number of extra columns on each side, see sceneWing in office-model.js.
export function createOfficeLayout(wing = 0): OfficeLayout {
  const cols = sceneCols(wing), rows = SCENE_ROWS;
  const tiles: OfficeLayout['tiles'] = [], tileColors: OfficeLayout['tileColors'] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const wall = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
    tiles.push(wall ? TileType.WALL : TileType.FLOOR_2);
    tileColors.push(wall ? { h: 100, s: 15, b: -20, c: 0 } : { h: 38, s: 22, b: 5, c: 0 });
  }
  const furniture: PlacedFurniture[] = [];
  for (let i = 0; i < 20; i++) {
    const col = 15 + wing + (i % 5 - 2) * (6 + Math.floor(wing / 2.5)), row = 4 + Math.floor(i / 5) * 5;
    furniture.push({ uid: `desk-${i}`, type: 'DESK_FRONT', col, row },
      { uid: `pc-${i}`, type: 'PC_FRONT_OFF', col: col + 1, row: row - 1 },
      { uid: `seat-${i}`, type: 'CUSHIONED_CHAIR_BACK', col: col + 1, row: row + 2 });
  }
  furniture.push({ uid: 'board', type: 'WHITEBOARD', col: 14 + wing, row: 1 },
    { uid: 'plant-left', type: 'LARGE_PLANT', col: 1, row: 1 },
    { uid: 'plant-right', type: 'LARGE_PLANT', col: cols - 4, row: 1 },
    { uid: 'shelf', type: 'DOUBLE_BOOKSHELF', col: 6 + Math.floor(wing / 2), row: 1 },
    { uid: 'sofa', type: 'SOFA_FRONT', col: 3, row: 23 },
    { uid: 'coffee', type: 'COFFEE_TABLE', col: cols - 6, row: 23 });
  if (wing > 2) furniture.push({ uid: 'shelf-right', type: 'DOUBLE_BOOKSHELF', col: cols - 9 - Math.floor(wing / 2), row: 1 },
    { uid: 'plant-sofa', type: 'PLANT', col: 1, row: 22 }, { uid: 'plant-coffee', type: 'PLANT_2', col: cols - 2, row: 22 });
  return { version: 1, layoutRevision: 1, cols, rows, tiles, tileColors, furniture, pets: [] };
}
// Meeting floor: 3×2 rooms (see roomGeometry) with a table, whiteboard and plant,
// partition walls with a two-tile door to the corridor.
export function createMeetingLayout(wing = 0): OfficeLayout {
  const cols = sceneCols(wing), rows = SCENE_ROWS, walls = [1, 2].map(k => roomGeometry(k, wing).col - 1);
  const doors = new Set<string>();
  for (let k = 0; k < ROOMS_PER_FLOOR; k++) { const g = roomGeometry(k, wing); for (const c of g.doorCols) doors.add(`${c},${g.doorRow}`); }
  const tiles: OfficeLayout['tiles'] = [], tileColors: OfficeLayout['tileColors'] = [];
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const outer = row === 0 || row === rows - 1 || col === 0 || col === cols - 1;
    const partition = ((row === 11 || row === 14) || (walls.includes(col) && (row < 12 || row > 13))) && !doors.has(`${col},${row}`);
    const corridor = row === 12 || row === 13;
    tiles.push(outer || partition ? TileType.WALL : corridor ? TileType.FLOOR_1 : TileType.FLOOR_3);
    tileColors.push(outer || partition ? { h: 100, s: 15, b: -20, c: 0 } : corridor ? { h: 38, s: 18, b: 0, c: 0 } : { h: 200, s: 18, b: 8, c: 0 });
  }
  const furniture: PlacedFurniture[] = [];
  for (let k = 0; k < ROOMS_PER_FLOOR; k++) {
    const g = roomGeometry(k, wing), [tc, tr] = g.table;
    furniture.push({ uid: `table-${k}`, type: 'TABLE_FRONT', col: tc, row: tr });
    for (const dc of [-1, 0, 1]) {
      furniture.push({ uid: dc === 0 ? `room-${k}-executor` : `room-${k}-top${dc}`, type: 'CUSHIONED_CHAIR_FRONT', col: g.executorSeat[0] + dc, row: g.executorSeat[1] },
        { uid: dc === 0 ? `room-${k}-critic` : `room-${k}-bottom${dc}`, type: 'CUSHIONED_CHAIR_BACK', col: g.criticSeat[0] + dc, row: g.criticSeat[1] });
    }
    furniture.push({ uid: `wb-${k}`, type: 'WHITEBOARD', col: g.top ? g.table[0] + 1 : g.col + 1, row: g.row },
      { uid: `plant-${k}`, type: 'PLANT', col: g.col + g.width - 2, row: g.row });
  }
  furniture.push({ uid: 'c-plant-l', type: 'LARGE_PLANT', col: 1, row: 12 }, { uid: 'c-plant-r', type: 'LARGE_PLANT', col: cols - 3, row: 12 });
  return { version: 1, layoutRevision: 1, cols, rows, tiles, tileColors, furniture, pets: [] };
}

// Beach (rest zone): the engine draws only the sand; drawBeach paints everything else —
// sea, surf, palms, volleyball court, bar, sand castle, loungers and the people (staff sprites)
// doing beach things. Pixel Agents has no beach furniture, so nothing comes from its catalog.
export function createBeachLayout(wing = 0): OfficeLayout {
  const cols = sceneCols(wing), rows = SCENE_ROWS;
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
const FLOAT_COLORS = ['#ff6b6b', '#ffd23f', '#4ecdc4', '#ff9f1c', '#c77dff', '#80ed99'];
// Positions in tile units (feet point) on the middle 34×26 tiles; the wings lie at x < 0 and x > 34.
const LOUNGERS = [[3, 10.2], [6, 10.2], [9.6, 10.2], [12.6, 10.2], [19.4, 10.2], [22.4, 10.2], [26, 10.2], [29, 10.2]];
const SWIMS = [[6, 4.6], [10.5, 5.6], [14, 3.8], [27.5, 5.2], [23, 3.4], [30.5, 3.6]];
const BAR = [[2.8, 23.7], [5.2, 23.7], [7.6, 23.7]];
const DRINKS = ['#ff7b54', '#ffd23f', '#4ecdc4', '#c77dff'];
// Each builder walks between a sand pit (dig) and the castle (build).
const CASTLE = { at: [12, 16.6], builders: [{ pit: [8.5, 17.3], wall: [10.2, 17] }, { pit: [15.3, 17.7], wall: [13.8, 17.2] }] };
const COURT = { x0: 18.5, x1: 31.5, y0: 12.8, y1: 20, net: 25, left: [[21, 15], [22.2, 18.4]], right: [[28.6, 15], [27.6, 18.4]] };
const PALMS = [[1.3, 12.5], [16.6, 21.5], [32.7, 11.8], [33, 21.6], [10.8, 24.6], [16.2, 12.2]];
// Hobbies of the former strollers, see hobbyOf in office-model.js.
// The game tent: its centre, the players' ground line and their seats.
const TENT = { x: 29.1, y: 25.1, seats: [27.5, 30.7] };
const MATS = [[5.4, 16], [14.2, 14.5]];
const FRISBEE = { at: [14.6, 23.9], targets: [[23.6, 23.4], [21.8, 24.6], [24.2, 24.3], [22.6, 22.6]] };
// The treasure hunter follows the water's edge and digs at these x positions (clear of umbrellas).
const DIGS = [7.2, 14, 18.4, 23.7, 30, 23.7, 18.4, 14], HUNT_Y = 8.2, HUNT_SPEED = 1.2, HUNT_STOP = 7;
const FINDS = ['🪙', '🥾', '💍', '🐚', '🔑', '💎', '🐟', '🏺'];
// The console game "two crabs catch coconuts": 15 coconuts per round (odd, so no draws), then the
// winner is shown. Fully defined by time, so the screen and the players' reactions always agree.
const DROP = 1.4, DROPS = 15, ROUND = DROP * DROPS + 3.5;
function crabGame(time: number) {
  const rnd = (a: number, b: number) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const round = Math.floor(time / ROUND), t = time - round * ROUND, over = t >= DROP * DROPS;
  const n = Math.min(DROPS - 1, Math.floor(t / DROP)), k = over ? 1 : (t - n * DROP) / DROP;
  // Close matches: in most pairs of coconuts each crab gets one, sometimes a crab takes both.
  const first = (d: number) => rnd(d + 3, round + 1) > 0.5 ? 1 : 0;
  const catcher = (d: number) => d % 2 && rnd(d, round + 5) < 0.7 ? 1 - first(d - 1) : first(d);
  const dropX = (d: number) => 6 + rnd(d + 40, round) * 36;
  const target = (crab: number, d: number) => { // the loser of a coconut ends up beside it
    if (d < 0) return crab ? 34 : 14;
    const x = dropX(d); return catcher(d) === crab ? x : x + (x > 24 ? -1 : 1) * (9 + rnd(d, crab) * 8);
  };
  const move = Math.min(1, k / 0.85), ease = move * move * (3 - 2 * move);
  const score = [0, 0]; for (let d = 0; d < (over ? DROPS : n); d++) score[catcher(d)]++;
  return { crabs: [0, 1].map(c => target(c, n - 1) + (target(c, n) - target(c, n - 1)) * ease), x: dropX(n), k, score, over, last: over || n === 0 ? -1 : catcher(n - 1), winner: score[1] > score[0] ? 1 : 0 };
}
function treasureHunt(time: number) {
  const legs = DIGS.map((x, n) => Math.abs(DIGS[(n + 1) % DIGS.length] - x) / HUNT_SPEED), total = legs.reduce((a, b) => a + b + HUNT_STOP, 0);
  let t = time % total;
  for (let n = 0; n < DIGS.length; n++) {
    const from = DIGS[n], to = DIGS[(n + 1) % DIGS.length], side = to > from ? 1 : -1;
    if (t < legs[n]) return { x: from + side * t * HUNT_SPEED, side, stop: -1, n }; // walking
    t -= legs[n];
    if (t < HUNT_STOP) return { x: to, side, stop: t, n }; // seconds since the signal
    t -= HUNT_STOP;
  }
  return { x: DIGS[0], side: 1, stop: -1, n: 0 };
}

// Surf: every SURF_PERIOD a breaker rolls in from the sea, runs up the sand in uneven tongues and
// slides back, leaving a foam line and wet sand that dries. Painted in narrow pixel columns; each
// column has its own small delay and reach, so the edge is never a straight moving line.
const SURF_PERIOD = 5.5, RUN_UP = 0.3; // share of the period the water moves up the sand
function drawSurf(ctx: CanvasRenderingContext2D, X: (c: number) => number, Y: (r: number) => number, zoom: number, time: number, wing: number) {
  const px = 1 / TILE_SIZE, step = 2 * px, snap = (v: number) => Math.round(v * TILE_SIZE) / TILE_SIZE;
  const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); };
  const fill = (c: number, from: number, to: number, color: string) => { if (to > from) { const x = Math.round(X(c)), y = Math.round(Y(from)); ctx.fillStyle = color; ctx.fillRect(x, y, Math.round(X(c + step)) - x, Math.round(Y(to)) - y); } }; // whole device pixels: translucent columns must not overlap
  const reach = (c: number, wave: number) => 0.46 + 0.2 * Math.sin(c * 0.55 + wave * 2.1) + 0.08 * Math.sin(c * 1.7 + wave * 1.3);
  const wet = (age: number) => 0.34 * Math.max(0, 1 - age / 1.35); // age in periods since the water was there
  for (let n = -wing / step, c = -wing; c < SCENE_COLS + wing; n++, c = n * step) {
    const coast = SEA_ROWS + 0.16 + 0.1 * Math.sin(c * 0.35) + 0.05 * Math.sin(c * 0.9 + 1);
    const at = time / SURF_PERIOD + 10 - 0.05 * Math.sin(c * 0.42) - 0.025 * Math.sin(c * 1.1 + 2), wave = Math.floor(at), u = at - wave;
    const top = coast + reach(c, wave), before = coast + reach(c, wave - 1), running = u < RUN_UP;
    const k = running ? Math.sin(u / RUN_UP * Math.PI / 2) : Math.cos((u - RUN_UP) / (1 - RUN_UP) * Math.PI / 2) ** 2;
    const edge = snap(coast + (top - coast) * k);
    // Wet sand of the previous wave and, once the water goes back, of this one.
    fill(c, SEA_ROWS, snap(before), `rgba(150, 112, 62, ${wet(u + 1 - RUN_UP)})`);
    if (!running) fill(c, SEA_ROWS, snap(top), `rgba(150, 112, 62, ${wet(u - RUN_UP)})`);
    // A lace of foam left at the highest point, it melts away.
    const melt = running ? 0 : 1 - (u - RUN_UP) / 0.5;
    if (melt > 0 && noise(n, wave) < melt * 0.8) fill(c, snap(top) - px, snap(top) + (noise(n, wave + 7) > 0.6 ? px : 0), `rgba(255, 255, 255, ${0.8 * melt})`);
    // Thin water on the sand: clear at the edge, denser towards the sea.
    const depth = edge - SEA_ROWS;
    fill(c, SEA_ROWS, edge - depth * 0.6, 'rgba(150, 224, 218, 0.95)');
    fill(c, edge - depth * 0.6, edge - depth * 0.25, 'rgba(165, 230, 223, 0.78)');
    fill(c, edge - depth * 0.25, edge, 'rgba(190, 238, 230, 0.55)');
    // Foam: a thick roll while running up, a thin torn line on the way back.
    if (running) {
      const thick = (2 + Math.round(noise(n, wave) * 2)) * px;
      fill(c, edge - thick, edge, '#ffffff'); fill(c, edge, edge + px, 'rgba(120, 88, 48, 0.25)');
      if (noise(n, wave + 3) > 0.45) fill(c, edge - thick - 3 * px, edge - thick - 2 * px, 'rgba(255, 255, 255, 0.7)');
    } else if (noise(Math.floor(n / 2), wave + 1) > 0.25 + (u - RUN_UP) * 0.5) fill(c, edge - px, edge, `rgba(255, 255, 255, ${0.9 - (u - RUN_UP) * 0.6})`);
    // Bubbles drifting in the shallow water.
    if (noise(n, wave + 11) > 0.86) { const b = snap(edge - 0.15 - noise(n, wave + 5) * 0.5); fill(c, b, b + px, 'rgba(255, 255, 255, 0.65)'); }
    // The next breaker: appears far out, grows and reaches the coast exactly when its run-up starts.
    const come = (u - 0.35) / 0.65;
    if (come > 0) {
      const y = snap(4.4 + (coast - 4.4) * come ** 1.25), gap = noise(Math.floor(n / 5), wave + 2) > 0.2 + come, h = (1 + Math.round(come * 2)) * px;
      if (!gap) {
        fill(c, y - h - 3 * px, y - h, `rgba(190, 240, 240, ${0.35 * come})`);
        fill(c, y - h, y, `rgba(255, 255, 255, ${0.25 + 0.7 * come})`);
        fill(c, y, y + 2 * px, `rgba(18, 84, 124, ${0.28 * come * (1 - come * 0.6)})`);
      }
    }
  }
  // Shells and a starfish on the sand.
  const dot = (c: number, r: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(X(c), Y(r), w * zoom, h * zoom); };
  for (const [c, r, color] of [[4.2, 8.75, '#f6e3d3'], [14.6, 8.9, '#f2b8a0'], [24.3, 8.8, '#fff4e6']] as const) { dot(c, r, 4, 2, color); dot(c + px, r - px, 2, 1, color); dot(c + 1.5 * px, r, 1, 2, '#c98f73'); }
  dot(17.9, 8.7, 5, 1, '#e8804f'); dot(17.9 + 2 * px, 8.7 - 2 * px, 1, 5, '#e8804f'); dot(17.9 + px, 8.7 + px, 1, 2, '#e8804f'); dot(17.9 + 3 * px, 8.7 + px, 1, 2, '#e8804f');
}

// Where the swimmers, the surfer and the castle builders are at a given moment.
function swimPoint(i: number, time: number) {
  const [sx, sy] = SWIMS[i % SWIMS.length], bob = Math.sin(time * 2.2 + i) * 0.08;
  return onMattress(i) ? [sx + Math.sin(time * 0.15 + i) * 1.5, sy + bob * 0.6] : [sx + Math.sin(time * 0.4 + i) * 1.2, sy + bob];
}
function surfPoint(time: number, wing: number) { // back and forth inside the scene, turning 2 tiles before each end
  const span = 30 + 2 * wing, d = (time * 2.2) % (2 * span);
  return { x: 2 - wing + (d < span ? d : 2 * span - d), y: 2.6 + Math.sin(time * 1.5) * 0.25, forward: d < span };
}
function builderPoint(i: number, time: number) { // dig 2 s, carry, shape the sand, walk back: 6 s in all
  const { pit, wall } = CASTLE.builders[i % 2], t = (time + i * 3) % 6;
  const k = t < 2 ? 0 : t < 2.9 ? (t - 2) / 0.9 : t < 5.1 ? 1 : 1 - (t - 5.1) / 0.9;
  return [pit[0] + (wall[0] - pit[0]) * k, pit[1] + (wall[1] - pit[1]) * k];
}
// The place of a spot right now; people who change their activity walk there.
function spotPoint(spot: number, time: number, wing: number): number[] {
  const { activity, index: i } = beachSpot(spot);
  if (activity === 'volley') return (i % 2 ? COURT.right : COURT.left)[(i / 2) | 0];
  if (activity === 'swim') return swimPoint(i, time);
  if (activity === 'surf') { const { x, y } = surfPoint(time, wing); return [x, y]; }
  if (activity === 'bar') return BAR[i % BAR.length];
  if (activity === 'castle') return builderPoint(i, time);
  if (activity === 'lounge') {
    const [x, y] = LOUNGERS[i]; if (!playsCards(i)) return [x, y + 0.3];
    const left = i - i % 2; return [(LOUNGERS[left][0] + LOUNGERS[left + 1][0]) / 2 + (i % 2 ? 1.05 : -1.05), y + 0.15];
  }
  const hobby = hobbyOf(i);
  if (hobby === 'frisbee') return FRISBEE.at;
  if (hobby === 'console') return [TENT.seats[i > 2 ? 1 : 0], TENT.y];
  if (hobby === 'yoga') return MATS[i > 2 ? 1 : 0];
  return [treasureHunt(time + 2).x, HUNT_Y];
}
// Things people walk around: the bar, the tent and the sand castle as [left, top, right, bottom].
const OBSTACLES = [[0.9, 18.6, 10, 22.9], [25.9, 20.2, 32.4, 24.6], [10.5, 14.6, 13.5, 16.7]];
function blocks([left, top, right, bottom]: number[], a: number[], b: number[]) {
  let from = 0, to = 1; // the part of a→b that lies inside the rectangle
  for (const [p, d, low, high] of [[a[0], b[0] - a[0], left, right], [a[1], b[1] - a[1], top, bottom]]) {
    if (Math.abs(d) < 1e-9) { if (p <= low || p >= high) return false; continue; }
    const t1 = (low - p) / d, t2 = (high - p) / d; from = Math.max(from, Math.min(t1, t2)); to = Math.min(to, Math.max(t1, t2));
  }
  return to - from > 1e-6;
}
// Shortest way a → b over the corners of the obstacles (there are only 12 of them).
export function beachPath(a: number[], b: number[]): number[][] {
  const gap = 0.45, corners = OBSTACLES.flatMap(([l, t, r, d]) => [[l - gap, t - gap], [r + gap, t - gap], [l - gap, d + gap], [r + gap, d + gap]]);
  const points = [a, ...corners, b], last = points.length - 1, length = points.map((_, i) => i ? Infinity : 0), before = points.map(() => 0), open = new Set(points.keys());
  // A start or end inside an obstacle (nobody stands there, but a trip may begin anywhere) must not lock the way.
  const free = (p: number[], q: number[]) => !OBSTACLES.some(o => !blocks(o, p, p) && !blocks(o, q, q) && blocks(o, p, q));
  while (open.size) {
    const i = [...open].reduce((x, y) => length[y] < length[x] ? y : x); open.delete(i);
    if (i === last || length[i] === Infinity) break;
    for (const j of open) { const way = length[i] + Math.hypot(points[j][0] - points[i][0], points[j][1] - points[i][1]); if (way < length[j] && free(points[i], points[j])) { length[j] = way; before[j] = i; } }
  }
  if (length[last] === Infinity) return [a, b];
  const path = [b]; for (let i = before[last]; ; i = before[i]) { path.unshift(points[i]); if (!i) return path; }
}
// ── The wings of the beach ───────────────────────────────────────────────────
// Decoration beside the middle 34 tiles, nobody uses it. Small things are painted in sprite pixels
// around an anchor point on the ground.
type Place = (c: number) => number;
function wingPalms(wing: number): number[][] {
  const right = SCENE_COLS + wing;
  return [...(wing > 1 ? [[0.9 - wing, 20.6], [right - 1.3, 17.2]] : []), ...(wing > 8 ? [[-wing * 0.4, 20.2], [SCENE_COLS + wing * 0.42, 20.4]] : [])];
}
function drawSeaWings(ctx: CanvasRenderingContext2D, X: Place, Y: Place, zoom: number, time: number, wing: number) {
  const at = (c: number, r: number) => (x: number, y: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(Math.round(X(c)) + x * zoom, Math.round(Y(r)) + y * zoom, w * zoom, h * zoom); };
  // A sailing boat far out on the right.
  const boat = at(SCENE_COLS + wing * 0.5 + Math.sin(time * 0.1) * wing * 0.15, 3.1 + Math.sin(time * 1.1) * 0.06);
  boat(-17, 0, 34, 2, '#ffffff40');
  boat(0, -30, 1, 24, '#6b4a2e');
  for (let k = 0; k < 11; k++) { boat(2, -28 + k * 2, 1 + k, 2, k % 4 === 3 ? '#d9776a' : '#f3efe4'); if (k > 1) boat(-1 - k * 0.7, -28 + k * 2, k * 0.7, 2, '#dcd6c6'); }
  boat(-13, -6, 27, 2, '#a8714a'); boat(-12, -4, 25, 2, '#8a5836'); boat(-10, -2, 21, 2, '#6b4229');
  // Two buoys on the left mark the end of the swimming area.
  for (const n of [0, 1]) {
    const buoy = at(-wing * (0.3 + n * 0.42), 2.6 + n * 1.9 + Math.sin(time * 1.6 + n * 2) * 0.09);
    buoy(-6, 0, 12, 1, '#ffffff55'); buoy(-3, -5, 6, 5, '#d9634f'); buoy(-3, -3, 6, 1, '#f3efe4'); buoy(-2, -7, 4, 2, '#d9634f'); buoy(0, -11, 1, 4, '#5a4a40');
    if (Math.sin(time * 2 + n * 3) > 0.6) buoy(-1, -13, 3, 2, '#ffe08a');
  }
}
function beachWings(ctx: CanvasRenderingContext2D, X: Place, Y: Place, zoom: number, time: number, wing: number): [number, () => void][] {
  if (wing < 4) return [];
  const out: [number, () => void][] = [], T = TILE_SIZE * zoom;
  type Box = (x: number, y: number, w: number, h: number, color: string) => void;
  const put = (c: number, r: number, shade: number, draw: (box: Box) => void) => out.push([r, () => {
    ctx.fillStyle = '#7a5a2a33'; ctx.beginPath(); ctx.ellipse(X(c), Y(r), shade * T, shade * T * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    const x0 = Math.round(X(c)), y0 = Math.round(Y(r));
    draw((x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x0 + x * zoom, y0 + y * zoom, w * zoom, h * zoom); });
  }]);
  // Changing cabins on the left, as many as fit.
  const colors = [['#6f9fb5', '#5a869b'], ['#d98f7c', '#bd7665'], ['#8fae86', '#77956f'], ['#d9b36c', '#bd9853'], ['#a394b8', '#897a9e']];
  for (let n = 0, c = 1.5 - wing; c < -0.6; n++, c += 2.3) put(c, 12.4, 1, box => {
    const [wall, stripe] = colors[n % colors.length];
    box(-12, -30, 24, 30, wall); for (let x = -12; x < 12; x += 6) box(x, -30, 3, 30, '#f1ebdd');
    box(-12, -30, 24, 2, '#00000022'); box(-12, -1, 24, 1, '#00000033');
    for (let k = 0; k < 7; k++) box(-2 - k * 2, -44 + k * 2, 4 + k * 4, 2, k % 2 ? stripe : wall); // roof
    box(-6, -22, 12, 22, stripe); box(-5, -21, 10, 21, wall); box(-3, -18, 6, 4, '#5b4a3c'); box(3, -10, 1, 2, '#f1ebdd');
  });
  // A bonfire with two logs to sit on.
  put(-wing * 0.45, 16.7, 0.9, box => {
    for (const side of [-1, 1]) { box(side * 17 - 4, -5, 8, 5, '#8a6040'); box(side * 17 - 4, -5, 8, 2, '#a67a53'); box(side * 17 + (side > 0 ? -4 : 2), -4, 2, 3, '#c99f72'); }
    for (const [x, y] of [[-8, -2], [-4, 0], [2, 0], [6, -2]]) box(x, y - 1, 3, 3, '#8d8d86');
    box(-6, -4, 12, 2, '#6b4530'); box(-4, -6, 8, 2, '#7d5238');
    for (let k = 0; k < 5; k++) { const h = 6 + Math.round((Math.sin(time * 9 + k * 2.1) + 1) * (k === 2 ? 5 : 2.5)); box(-5 + k * 2, -5 - h, 2, h, '#e2803c'); box(-5 + k * 2, -5 - h * 0.55, 2, h * 0.55, '#f6cf6a'); }
    for (let k = 0; k < 3; k++) { const u = (time * 0.5 + k / 3) % 1; box(Math.sin(k * 5 + time) * 4, -16 - u * 18, 1, 1, `rgba(246, 180, 90, ${1 - u})`); }
  });
  // A rowing boat pulled up on the sand.
  put(-wing * 0.5, 24.8, 1.7, box => {
    box(-24, -11, 48, 3, '#e9e1cf'); box(-22, -8, 44, 3, '#5d8ea6'); box(-20, -5, 40, 3, '#4d7b92'); box(-16, -2, 32, 2, '#3d6377');
    box(-20, -13, 40, 2, '#7a5236'); box(-10, -13, 4, 3, '#a67a53'); box(6, -13, 4, 3, '#a67a53');
    for (let k = 0; k < 9; k++) box(-14 + k * 3, -15 - k, 3, 1, '#c99f72'); box(13, -26, 6, 3, '#c99f72');
  });
  // The lifeguard's tower on the right.
  put(SCENE_COLS + wing * 0.52, 13.2, 1.2, box => {
    for (const x of [-13, 11]) box(x, -22, 2, 22, '#a67a53'); box(-11, -12, 22, 1, '#8a6040');
    for (let k = 0; k < 6; k++) box(-3, -19 + k * 3, 6, 1, '#c99f72'); box(-4, -21, 1, 21, '#8a6040'); box(3, -21, 1, 21, '#8a6040');
    box(-16, -25, 32, 3, '#c99f72'); box(-16, -22, 32, 1, '#8a6040');
    box(-12, -42, 24, 17, '#f1ebdd'); box(-8, -38, 16, 9, '#5f8ba0'); box(-8, -38, 16, 2, '#7ba7bb'); box(-1, -38, 1, 9, '#f1ebdd');
    for (const x of [-16, 14]) box(x, -33, 1, 8, '#8a6040'); box(-16, -33, 4, 1, '#8a6040'); box(12, -33, 4, 1, '#8a6040');
    box(-17, -45, 34, 3, '#cf6a57'); box(-14, -48, 28, 3, '#dc7f6c'); box(-10, -50, 20, 2, '#cf6a57');
    box(0, -64, 1, 14, '#8a6040'); for (let k = 0; k < 5; k++) box(1 + k * 2, -64 + Math.round(Math.sin(time * 4 - k)), 2, 6, k % 2 ? '#e9b34f' : '#d9634f');
    box(8, -31, 6, 6, '#d9634f'); box(10, -29, 2, 2, '#f1ebdd'); box(10, -31, 2, 1, '#f1ebdd'); box(10, -26, 2, 1, '#f1ebdd');
  });
  // Surfboards stuck in the sand.
  [['#6fa8b8', '#f1ebdd'], ['#e0a05a', '#c4574a'], ['#a5bf8a', '#f1ebdd']].forEach(([color, line], n) => put(SCENE_COLS + wing * 0.5 - 1.3 + n * 1.15, 18.6 + (n % 2) * 0.25, 0.4, box => {
    const h = 32 - n * 2; box(-3, -h, 6, h, color); box(-4, -h + 5, 8, h - 11, color); box(-2, -h - 2, 4, 2, color); box(0, -h, 1, h, line); box(-4, -h + 12, 8, 2, line);
  }));
  // A picnic under an umbrella.
  put(SCENE_COLS + wing * 0.55, 24.2, 1.6, box => {
    box(-20, -9, 40, 9, '#efe6d2'); for (let x = -20; x < 20; x += 8) box(x, -9, 4, 9, '#cf7a68'); box(-20, -5, 40, 1, '#ffffff55');
    box(6, -13, 9, 6, '#b98a55'); box(6, -13, 9, 1, '#d3a773'); box(8, -16, 5, 1, '#8a6040'); box(8, -15, 1, 2, '#8a6040'); box(12, -15, 1, 2, '#8a6040');
    box(-14, -8, 5, 3, '#5f9a5a'); box(-13, -8, 3, 2, '#d9634f');
    box(0, -38, 1, 32, '#8a6040');
    for (let k = 0; k < 6; k++) { const w = 8 + k * 6; for (let x = 0; x < 4; x++) box(-w / 2 + x * w / 4, -42 + k * 2, w / 4, 2, x % 2 ? '#f1ebdd' : '#6f9fb5'); }
  });
  return out;
}
// Somebody on the way to a new spot.
interface BeachWalker { palette: number; label: string; x: number; y: number; dir: number; }

function drawBeach(ctx: CanvasRenderingContext2D, people: BeachPerson[], walkers: BeachWalker[], ox: number, oy: number, zoom: number, time: number, ratio: number, castleSeconds: number, wing: number) {
  const T = TILE_SIZE * zoom, X = (c: number) => ox + (c + wing) * T, Y = (r: number) => oy + r * T, west = -wing, wide = sceneCols(wing);
  ctx.imageSmoothingEnabled = false;
  ctx.save(); ctx.beginPath(); ctx.rect(X(west), Y(0), wide * T, SCENE_ROWS * T); ctx.clip(); // nothing leaves the picture
  const sprite = (palette: number, dir: number, frame: number) => getCachedSprite(getCharacterSprites(palette).walk[dir as 0][frame % 4], zoom);
  const shadow = (x: number, y: number, w = 0.45) => { ctx.fillStyle = '#7a5a2a33'; ctx.beginPath(); ctx.ellipse(X(x), Y(y), w * T, w * T * 0.35, 0, 0, Math.PI * 2); ctx.fill(); };
  const person = (palette: number, x: number, y: number, dir: number, frame: number, lift = 0) => {
    const img = sprite(palette, dir, frame); shadow(x, y);
    ctx.drawImage(img, Math.round(X(x) - img.width / 2), Math.round(Y(y) - img.height - lift * T));
  };
  // Kneeling: the sprite sinks by a few pixels and the legs below the feet line are cut off.
  const kneeling = (palette: number, x: number, y: number, dir: number, sink: number) => {
    const img = sprite(palette, dir, 1), top = Math.round(Y(y) - img.height + sink * zoom); shadow(x, y);
    ctx.save(); ctx.beginPath(); ctx.rect(X(x) - img.width, top, img.width * 2, Y(y) - top); ctx.clip();
    ctx.drawImage(img, Math.round(X(x) - img.width / 2), top); ctx.restore();
  };
  const labels: [string, number, number][] = [], bubbles: [string, number, number][] = [];

  // Sea: depth gradient, sparkles, then the surf on the shore.
  const sea = ctx.createLinearGradient(0, Y(0), 0, Y(SEA_ROWS));
  sea.addColorStop(0, '#1d6fa5'); sea.addColorStop(0.5, '#3aa6c9'); sea.addColorStop(0.85, '#7fd8dc'); sea.addColorStop(1, '#a5e6df');
  ctx.fillStyle = sea; ctx.fillRect(X(west), Y(0), wide * T, Math.round(Y(SEA_ROWS)) - Y(0)); // ends on a whole pixel, where the surf starts
  for (let r = 0; r < SEA_ROWS; r++) for (let c = west - 2.5; c < SCENE_COLS + wing; c += 2.5) {
    const shift = ((time * 0.5 + r * 1.3 + (c - west) * 0.7) % 2.5) * T;
    ctx.fillStyle = `rgba(255,255,255,${0.18 + 0.12 * Math.sin(time * 2 + c + r)})`;
    ctx.fillRect(X(c) + shift, Y(r + 0.5), T * 0.8, Math.max(1, zoom));
  }
  drawSurf(ctx, X, Y, zoom, time, wing);
  // Seagulls over the water.
  ctx.strokeStyle = '#f4f7f7'; ctx.lineWidth = Math.max(1, zoom * 0.8);
  for (let g = 0; g < 3; g++) {
    const gx = (time * (1 + g * 0.3) + g * 11) % (wide + 4) - 2 + west, gy = 1 + g * 0.7 + Math.sin(time + g) * 0.3, flap = Math.sin(time * 6 + g) * 0.15;
    ctx.beginPath(); ctx.moveTo(X(gx - 0.35), Y(gy - flap)); ctx.lineTo(X(gx), Y(gy + 0.12)); ctx.lineTo(X(gx + 0.35), Y(gy - flap)); ctx.stroke();
  }

  if (wing > 3) drawSeaWings(ctx, X, Y, zoom, time, wing);

  // Who does what.
  const by: Record<string, BeachPerson[]> = {};
  for (const p of people) { const { activity, index } = beachSpot(p.spot); (by[activity] ??= [])[index] = p; }
  const list = (a: string) => (by[a] ?? []).map((p, i) => [p, i] as const).filter(([p]) => p);

  // Snorkelers with a mask, a tube and fins; every third swimmer drifts
  // on an inflatable mattress instead.
  for (const [p, i] of list('swim')) {
    const [x, y] = swimPoint(i, time);
    if (onMattress(i)) {
      const mx = X(x), my = Y(y);
      ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.ellipse(mx, my + T * 0.25, T * 1.35, T * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      const color = FLOAT_COLORS[(i + 2) % FLOAT_COLORS.length];
      ctx.fillStyle = color; ctx.fillRect(mx - T * 1.15, my - T * 0.35, T * 2.3, T * 0.62);
      ctx.fillStyle = '#ffffff55'; for (let k = 1; k < 5; k++) ctx.fillRect(mx - T * 1.15 + k * T * 0.46, my - T * 0.35, Math.max(1, zoom * 0.6), T * 0.62);
      ctx.fillStyle = '#ffffffaa'; ctx.fillRect(mx - T * 1.15, my - T * 0.35, T * 0.5, T * 0.62); // pillow
      const img = sprite(p.palette, Direction.DOWN, 1);
      ctx.save(); ctx.translate(mx, my - T * 0.08); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
      labels.push([p.label, x, y + 0.4]);
      continue;
    }
    // Snorkeler in sprite pixels, facing right (mirrored when swimming left); y = 0 is the waterline.
    const side = Math.cos(time * 0.4 + i) > 0 ? 1 : -1, gear = FLOAT_COLORS[(i * 2) % FLOAT_COLORS.length];
    // Every ~12 s the head goes under for a moment and only the tube stays above the water.
    const dive = Math.min(1, Math.max(0, Math.sin(time * 0.52 + i * 1.9) - 0.72) * 6), dip = dive * 13;
    const box = (cx: number, cy: number, w: number, h: number, color: string) => { ctx.fillStyle = color; ctx.fillRect(cx * zoom, cy * zoom, w * zoom, h * zoom); };
    ctx.save(); ctx.translate(Math.round(X(x)), Math.round(Y(y))); ctx.scale(side, 1);
    // Body just under the surface and two fins kicking behind.
    ctx.fillStyle = '#0f4f7866'; ctx.beginPath(); ctx.ellipse(-9 * zoom, 1.5 * zoom, 12 * zoom, 2.6 * zoom, 0, 0, Math.PI * 2); ctx.fill();
    for (const leg of [0, 1]) {
      const kick = Math.sin(time * 7 + i + leg * Math.PI);
      box(-23 + leg * 2, -1 - Math.max(0, kick) * 3, 5, 2, gear);
      if (kick > 0.5) { box(-25, -5, 1, 1, '#ffffffcc'); box(-20, -6, 1, 1, '#ffffffcc'); }
    }
    ctx.save(); ctx.beginPath(); ctx.rect(-12 * zoom, -40 * zoom, 24 * zoom, 40 * zoom); ctx.clip();
    ctx.drawImage(sprite(p.palette, Direction.RIGHT, 0), -8 * zoom, (-20 + dip) * zoom);
    box(-5, -5 + dip, 7, 1, '#1f2933'); // strap
    box(1, -6 + dip, 6, 4, gear); box(2, -5 + dip, 4, 2, '#c9f2ff'); box(2, -5 + dip, 1, 1, '#ffffff'); // mask
    // The tube: mouthpiece, bend and a long pipe with a striped tip.
    const tip = -21 + dip * 0.9;
    box(-1, -1 + dip, 5, 1, gear); box(-2, tip, 2, dip - tip, gear); box(-2, tip, 2, 3, '#ffffff'); box(-2, tip + 1, 2, 1, '#e0574a');
    ctx.restore();
    // Spray from the tube right after surfacing, bubbles while under water.
    const phase = (time * 1.4 + i * 0.3) % 1;
    if (dive > 0.5) for (const k of [0, 1, 2]) box(3 + k * 2, -1 - ((phase + k / 3) % 1) * 3, 1, 1, '#ffffffcc');
    else if (Math.sin(time * 0.9 + i) > 0.8) for (const k of [-1, 0, 1]) box(-1.5 + k * 2 * phase, tip - 1 - phase * 4 + Math.abs(k), 1, 1, '#ffffffcc');
    ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = Math.max(1, zoom * 0.7);
    ctx.beginPath(); ctx.ellipse(0, 0, 9 * zoom, 2 * zoom, 0, 0, Math.PI); ctx.stroke();
    ctx.restore();
    labels.push([p.label, x, SWIMS[i % SWIMS.length][1] + 0.3]);
  }
  for (const [p] of list('surf')) {
    const { x, y, forward } = surfPoint(time, wing), back = forward ? -1 : 1;
    ctx.fillStyle = '#ffffffaa'; ctx.beginPath(); ctx.ellipse(X(x + back * 1.1), Y(y + 0.05), T * 0.9, T * 0.18, 0, 0, Math.PI * 2); ctx.fill(); // wake
    ctx.fillStyle = '#ff7b54'; ctx.beginPath(); ctx.ellipse(X(x), Y(y), T * 0.95, T * 0.22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3'; ctx.fillRect(X(x - 0.8), Y(y - 0.03), T * 1.6, T * 0.06);
    const img = sprite(p.palette, forward ? Direction.RIGHT : Direction.LEFT, 1);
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
  }
  // Sand castle: pieces rise one after another while it is being built (see castleState).
  const castle = castleState(castleSeconds);
  const piece = (from: number, to: number) => Math.min(1, Math.max(0, (castle.grown - from) / (to - from)));
  scene.push([CASTLE.at[1], () => {
    const [cx, cy] = CASTLE.at, sand = '#d9b46a', light = '#e8c987', dark = '#b8914a';
    const block = (x: number, w: number, h: number, base = 0) => { // x and w in tiles, rises from the base
      if (h <= 0) return;
      ctx.fillStyle = sand; ctx.fillRect(X(cx + x), Y(cy - base - h), w * T, h * T);
      ctx.fillStyle = light; ctx.fillRect(X(cx + x), Y(cy - base - h), T * 0.1, h * T);
      ctx.fillStyle = dark; ctx.fillRect(X(cx + x + w) - T * 0.1, Y(cy - base - h), T * 0.1, h * T);
    };
    const teeth = (x: number, w: number, top: number, shown: number) => {
      const n = Math.round(w / 0.25); ctx.fillStyle = sand;
      for (let b = 0; b < Math.floor(n * shown); b += 2) ctx.fillRect(X(cx + x + b * w / n), Y(cy - top - 0.16), w / n * T, T * 0.17);
    };
    // Foundation heap; it also remains while the castle falls apart.
    ctx.fillStyle = dark; ctx.beginPath(); ctx.ellipse(X(cx), Y(cy), T * 1.6, T * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sand; ctx.beginPath(); ctx.ellipse(X(cx), Y(cy - 0.08), T * 1.45, T * 0.27, 0, 0, Math.PI * 2); ctx.fill();
    const keep = piece(0.5, 0.78), wall = piece(0, 0.2), left = piece(0.15, 0.36), right = piece(0.32, 0.53);
    block(-0.4, 0.8, 2.5 * keep); teeth(-0.4, 0.8, 2.5, piece(0.78, 0.84));
    block(-1.1, 2.2, 1.05 * wall); teeth(-0.6, 1.2, 1.05, piece(0.84, 0.9));
    block(-1.35, 0.65, 1.75 * left); teeth(-1.35, 0.65, 1.75, piece(0.36, 0.42));
    block(0.7, 0.65, 1.75 * right); teeth(0.7, 0.65, 1.75, piece(0.53, 0.59));
    if (piece(0.9, 0.93) === 1) { // gate and windows
      ctx.fillStyle = '#7d5c2a'; ctx.fillRect(X(cx - 0.2), Y(cy - 0.5), T * 0.4, T * 0.5);
      ctx.beginPath(); ctx.arc(X(cx), Y(cy - 0.5), T * 0.2, Math.PI, 0); ctx.fill();
      for (const [wx, wy] of [[-1.1, 1.3], [0.95, 1.3], [-0.08, 1.95]]) ctx.fillRect(X(cx + wx), Y(cy - wy), T * 0.16, T * 0.28);
    }
    const flag = piece(0.94, 1);
    if (flag > 0) {
      const top = cy - 2.5 - 0.95 * flag;
      ctx.fillStyle = '#5b4632'; ctx.fillRect(X(cx), Y(top), Math.max(1, zoom), T * 0.95 * flag);
      ctx.fillStyle = '#e0574a'; ctx.beginPath(); ctx.moveTo(X(cx), Y(top)); ctx.lineTo(X(cx + 0.55 + Math.sin(time * 4) * 0.06), Y(top + 0.18)); ctx.lineTo(X(cx), Y(top + 0.36)); ctx.fill();
    }
    if (castle.phase === 'fall') for (let n = 0; n < 12; n++) { // dust
      ctx.fillStyle = '#e8c98799'; ctx.beginPath(); ctx.arc(X(cx - 1.5 + n * 0.27), Y(cy - 0.2 - ((time * 1.3 + n * 0.37) % 1) * 0.9), T * 0.14, 0, Math.PI * 2); ctx.fill();
    }
  }]);
  // Builders: dig in the pit → carry a full bucket → kneel and shape the sand → walk back.
  for (const [p, i] of list('castle')) {
    const { pit, wall } = CASTLE.builders[i % 2], side = i % 2 ? -1 : 1; // side: where the castle is
    const toCastle = side > 0 ? Direction.RIGHT : Direction.LEFT, toPit = side > 0 ? Direction.LEFT : Direction.RIGHT;
    const t = (time + i * 3) % 6;
    const bucket = (x: number, y: number, full: boolean) => {
      ctx.fillStyle = '#2f7fc1'; ctx.fillRect(X(x) - T * 0.2, Y(y) - T * 0.38, T * 0.4, T * 0.38);
      ctx.fillStyle = full ? '#e8c987' : '#1d5688'; ctx.fillRect(X(x) - T * 0.2, Y(y) - T * (full ? 0.48 : 0.38), T * 0.4, T * 0.12);
    };
    const shovel = (x: number, y: number, angle: number, loaded: boolean) => {
      ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(angle * side);
      ctx.fillStyle = '#8a5a34'; ctx.fillRect(-zoom * 0.75, -T * 0.1, zoom * 1.5, T * 0.65);
      ctx.fillStyle = '#e0574a'; ctx.fillRect(-T * 0.16, T * 0.5, T * 0.32, T * 0.32);
      if (loaded) { ctx.fillStyle = '#e8c987'; ctx.fillRect(-T * 0.14, T * 0.42, T * 0.28, T * 0.18); }
      ctx.restore();
    };
    const grains = (x: number, y: number, k: number) => { ctx.fillStyle = '#c79f55'; for (const g of [-1, 0, 1]) ctx.fillRect(X(x + g * 0.15 * (1 + k)), Y(y - Math.sin(k * Math.PI) * (0.5 + 0.15 * g)), Math.max(1, zoom), Math.max(1, zoom)); };
    scene.push([pit[1] - 0.6, () => { ctx.fillStyle = '#b8914a'; ctx.beginPath(); ctx.ellipse(X(pit[0] - side * 0.75), Y(pit[1] - 0.05), T * 0.5, T * 0.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#94703a'; ctx.beginPath(); ctx.ellipse(X(pit[0] - side * 0.75), Y(pit[1] - 0.02), T * 0.34, T * 0.12, 0, 0, Math.PI * 2); ctx.fill(); }]);
    const at = castle.phase === 'build' ? builderPoint(i, time) : wall;
    if (castle.phase !== 'build') { // done: both jump around the castle; fallen: they just look at it
      scene.push([at[1], () => { person(p.palette, at[0], at[1], toCastle, 1, castle.phase === 'done' ? Math.abs(Math.sin(time * 5 + i)) * 0.35 : 0); bucket(at[0] - side * 0.7, at[1] + 0.1, false); }]);
      bubbles.push([castle.phase === 'done' ? (i % 2 ? '🎉' : '👏') : '😮', at[0], at[1] - 2.7]);
    } else if (t < 2) {
      const k = (t * 1.5) % 1;
      scene.push([at[1], () => { kneeling(p.palette, at[0], at[1], toPit, 6 + (k < 0.5 ? 1 : 0)); shovel(at[0] - side * 0.5, at[1] - 0.65, 0.5 + Math.sin(k * Math.PI) * 0.9, k > 0.4); grains(at[0] - side * 0.6, at[1] - 0.2, k); bucket(at[0] + side * 0.55, at[1] + 0.12, t > 1); }]);
    } else if (t < 2.9) {
      scene.push([at[1], () => { person(p.palette, at[0], at[1], toCastle, Math.floor(time * 8)); bucket(at[0] + side * 0.35, at[1] - 0.25, true); }]);
    } else if (t < 5.1) {
      const k = (t * 2) % 1;
      scene.push([at[1], () => { kneeling(p.palette, at[0], at[1], toCastle, 6 + (k < 0.5 ? 1 : 0)); shovel(at[0] + side * 0.5, at[1] - 0.75, -0.6 - Math.sin(k * Math.PI) * 0.7, k < 0.5); grains(at[0] + side * 0.85, at[1] - 0.3, k); bucket(at[0] - side * 0.6, at[1] + 0.12, t < 4); }]);
    } else {
      scene.push([at[1], () => { person(p.palette, at[0], at[1], toPit, Math.floor(time * 8)); bucket(at[0] - side * 0.35, at[1] - 0.25, false); }]);
    }
    labels.push([p.label, at[0], at[1] + 0.2]);
  }
  // Beach bar. An octopus bartender (not a staff member) pours from a bottle, shakes and brings it to the
  // guests one by one; guests sip, the glass empties until the next one is served.
  const guests = list('bar').map(([p, i]) => ({ p, at: BAR[i % BAR.length] }));
  const SERVE = 6, slots = Math.max(2, guests.length), order = Math.floor(time / SERVE), step = time % SERVE;
  const cheers = guests.length > 1 && time % 17 > 15;
  // A cocktail: (x, y) is the bottom of the glass in tiles, level 0…1.
  const cocktail = (x: number, y: number, color: string, level: number, tilt = 0) => {
    ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(tilt);
    const box = (bx: number, by: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(bx * zoom, by * zoom, w * zoom, h * zoom); };
    box(-2.5, -8, 5, 8, '#ffffff99'); box(-2, -0.5 - 6.5 * level, 4, 6.5 * level, color);
    box(0.5, -11, 1, 6, '#ffffff'); box(-3.5, -9.5, 3, 2, '#ffb703'); // straw and an orange slice
    ctx.restore();
  };
  // Guest n gets a drink in every `slots`-th order, 4 s after the order starts.
  const drinkOf = (n: number) => {
    const back = (((order - n) % slots) + slots) % slots, since = back * SERVE + step - 4;
    const age = since < 0 ? since + slots * SERVE : since, served = order - back - (since < 0 ? slots : 0);
    const sips = Math.floor(age / 2.5), sipping = age % 2.5 > 1.5 && age < slots * SERVE - 1;
    return { color: DRINKS[((served % 4) + 4) % 4], level: Math.max(0.08, 1 - (sips + (sipping ? (age % 2.5) - 1.5 : 0)) * 2.5 / (slots * SERVE)), sipping };
  };
  scene.push([22.6, () => {
    // Back wall with a shelf of bottles.
    ctx.fillStyle = '#5a3d28'; ctx.fillRect(X(1.9), Y(19.5), T * 6.4, T * 2);
    ctx.fillStyle = '#8a6038'; ctx.fillRect(X(1.9), Y(20.75), T * 6.4, T * 0.1);
    for (let b = 0; b < 11; b++) {
      const bx = 2.3 + b * 0.55, h = 0.4 + (b % 3) * 0.08;
      ctx.fillStyle = ['#4f9d69', '#c8553d', '#e9b44c', '#5b8fb9', '#9b5de5'][b % 5]; ctx.fillRect(X(bx), Y(20.75 - h), T * 0.22, T * h); ctx.fillRect(X(bx + 0.07), Y(20.75 - h - 0.14), T * 0.08, T * 0.16);
      ctx.fillStyle = '#ffffff66'; ctx.fillRect(X(bx + 0.03), Y(20.8 - h), Math.max(1, zoom * 0.5), T * 0.2);
    }
    ctx.fillStyle = '#7a5532'; for (const px of [1.8, 8.2]) ctx.fillRect(X(px), Y(19.4), T * 0.25, T * 3.2);
    // Bartender: pours into the shaker, shakes it, glides to the guest and hands over the drink.
    const now = guests[((order % slots) + slots) % slots], before = guests[(((order - 1) % slots) + slots) % slots];
    const ease = (v: number) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
    const from = before?.at[0] ?? 5.2, to = now?.at[0] ?? 5.2, pouring = !!now && step < 1.5, shaking = !!now && step >= 1.5 && step < 3, serving = !!now && step > 3.5 && step < 4.2;
    const bar = from + (to - from) * ease((step - 2.9) / 0.7), hop = shaking ? Math.abs(Math.sin(time * 9)) : Math.abs(Math.sin(time * 1.5)) * 0.5;
    ctx.save(); ctx.translate(Math.round(X(bar)), Math.round(Y(21.4) - hop * zoom));
    const box = (bx: number, by: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(bx * zoom, by * zoom, w * zoom, h * zoom); };
    const skin = '#d9679b', shade = '#b04a7c';
    box(-5, -18, 10, 1, skin); box(-7, -17, 14, 1, skin); box(-8, -16, 16, 8, skin); box(-7, -8, 14, 2, skin); box(-5, -6, 10, 8, skin); // round head, narrow neck
    box(6, -15, 2, 7, shade); box(5, -17, 1, 1, shade); box(4, -6, 1, 8, shade); box(-6, -15, 2, 2, '#f09bc0'); box(3, -15, 1, 1, '#f09bc0');
    box(-8, -18, 16, 1.5, '#d8cdb4'); box(-5, -22, 10, 4, '#fbf6e9'); box(-5, -19.5, 10, 1.5, '#c8553d'); // straw hat
    if (time % 4 < 0.15) { box(-5, -10, 3, 1, '#3b1f2e'); box(2, -10, 3, 1, '#3b1f2e'); } // blink
    else { box(-5, -12, 3, 4, '#ffffff'); box(2, -12, 3, 4, '#ffffff'); const look = pouring ? -1 : shaking ? 0 : Math.sign(Math.round((to - from) * 2)); box(-4 + look, -11, 1.5, 2.5, '#2a1620'); box(3 + look, -11, 1.5, 2.5, '#2a1620'); }
    box(-1.5, -7, 3, 1, '#7c2f55'); // smile
    box(-3, -4, 2.5, 3, '#23395b'); box(0.5, -4, 2.5, 3, '#23395b'); box(-0.5, -3.2, 1, 1.4, '#ffd23f'); // bow tie
    if (pouring) { // a bottle in one tentacle, the shaker stands on the counter
      const tilt = Math.min(1, step / 0.4), color = DRINKS[order % 4];
      ctx.save(); ctx.scale(-1, 1); // on the left: the guest's glass stands on the right
      box(5, -6, 5, 2, shade); box(9, -7, 5, 7, '#cfd8dc'); box(10, -6, 1, 5, '#ffffff'); // shaker
      box(7, -11, 3, 2, skin); box(9, -15, 2, 5, skin); box(-10, -5, 5, 2, skin); box(-11, -3, 2, 4, skin);
      if (step > 0.35 && step < 1.35) box(11.2, -13, 1, 6, color);
      ctx.save(); ctx.translate(12 * zoom, -14 * zoom); ctx.rotate(tilt * 2.1 - 2.1 + Math.PI * 0.75);
      box(-1, -2, 2, 3, '#e8f1f2'); box(-2, 1, 4, 7, color); box(-1, 2, 1, 4, '#ffffff88'); ctx.restore(); ctx.restore();
    } else if (shaking) { // both upper tentacles hold the shaker
      const sx = Math.sin(time * 22) * 2, sy = -22 + Math.cos(time * 22) * 1.5;
      box(-11, -12, 3, 2, skin); box(-12, -20, 2, 9, skin); box(8, -12, 3, 2, shade); box(10, -20, 2, 9, shade);
      box(-11, sy + 2, 9 + sx, 2, skin); box(2 + sx, sy + 2, 9 - sx, 2, shade);
      box(-2.5 + sx, sy - 1, 5, 7, '#cfd8dc'); box(-1.5 + sx, sy - 3, 3, 2, '#90a4ae'); box(-1.5 + sx, sy, 1, 5, '#ffffff');
    } else if (!now) { // nobody to serve: polishes a glass
      const rub = Math.sin(time * 4) * 1.5;
      box(7, -6, 5, 2, shade); box(9 + rub, -11, 4, 3, '#ffffff'); box(10, -10, 4, 6, '#cfefff99');
    }
    ctx.restore();
    // Counter, tentacles lying on it and drinks.
    ctx.fillStyle = '#9b6b3d'; ctx.fillRect(X(1.6), Y(21.4), T * 7, T * 1.2);
    ctx.fillStyle = '#85582f'; for (let d = 2.4; d < 8.6; d += 0.8) ctx.fillRect(X(d), Y(21.65), Math.max(1, zoom * 0.7), T * 0.95);
    ctx.fillStyle = '#c48a4f'; ctx.fillRect(X(1.5), Y(21.35), T * 7.2, T * 0.28);
    ctx.fillStyle = skin;
    for (const t of [-1, 1]) { const curl = Math.sin(time * 2 + t) * 0.06; ctx.beginPath(); ctx.ellipse(X(bar + t * 0.45), Y(21.42 + curl), T * 0.2, T * 0.12, 0, 0, Math.PI * 2); ctx.fill(); }
    if (serving) { const k = ease((step - 3.5) / 0.5); ctx.fillRect(X(bar + 0.3), Y(21.32), T * 0.45 * k, T * 0.12); cocktail(bar + 0.3 + 0.48 * k, 21.5, DRINKS[order % 4], 1); }
    // A big speaker on the sand next to the bar, its membranes beat.
    const beat = Math.abs(Math.sin(time * 4));
    ctx.fillStyle = '#2b2d42'; ctx.fillRect(X(9), Y(21.2), T * 0.9, T * 1.5);
    for (const [cy, r] of [[21.55, 0.17], [22.2, 0.28]]) { ctx.fillStyle = '#8d99ae'; ctx.beginPath(); ctx.arc(X(9.45), Y(cy), T * (r + beat * 0.06), 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#2b2d42'; ctx.beginPath(); ctx.arc(X(9.45), Y(cy), T * r * 0.4, 0, Math.PI * 2); ctx.fill(); }
    // Straw roof, its fringe moves in the wind; blinking lights under it and a glowing sign.
    ctx.fillStyle = '#e6c46a'; ctx.beginPath(); ctx.moveTo(X(1), Y(19.6)); ctx.lineTo(X(5.2), Y(17.6)); ctx.lineTo(X(9.4), Y(19.6)); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(1, zoom * 0.7);
    for (let f = 1.2; f < 9.4; f += 0.3) { ctx.beginPath(); ctx.moveTo(X(f), Y(19.55)); ctx.lineTo(X(f + 0.05 + Math.sin(time * 1.8 + f) * 0.07), Y(19.9)); ctx.stroke(); }
    const wire = (c: number) => 19.75 + 0.3 * Math.sin(((c - 1.4) % 2.5) / 2.5 * Math.PI);
    ctx.strokeStyle = '#3b2a1c'; ctx.lineWidth = Math.max(1, zoom * 0.5); ctx.beginPath(); ctx.moveTo(X(1.4), Y(wire(1.4)));
    for (let c = 1.5; c < 8.9; c += 0.1) ctx.lineTo(X(c), Y(wire(c))); ctx.stroke();
    for (let b = 0; b < 12; b++) {
      const c = 1.7 + b * 0.62, on = (Math.floor(time * 2.5) + b) % 3 !== 0, color = FLOAT_COLORS[b % FLOAT_COLORS.length];
      if (on) { ctx.globalAlpha = 0.3; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(X(c), Y(wire(c) + 0.1), T * 0.22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
      ctx.fillStyle = on ? color : '#8a7a66'; ctx.beginPath(); ctx.arc(X(c), Y(wire(c) + 0.1), T * 0.1, 0, Math.PI * 2); ctx.fill();
    }
    const glow = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = '#3b2a1c'; ctx.fillRect(X(4.2), Y(18.45), T * 2, T * 0.85);
    ctx.strokeStyle = `rgba(255, 123, 84, ${0.5 + glow * 0.5})`; ctx.lineWidth = Math.max(1, zoom * 0.8); ctx.strokeRect(X(4.28), Y(18.53), T * 1.84, T * 0.69);
    ctx.fillStyle = glow > 0.12 ? '#ffe29a' : '#a8905c'; ctx.font = `bold ${zoom * 9}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('БАР', X(5.2), Y(18.9));
  }]);
  for (const n of [0, 1]) { const rise = (time * 0.4 + n * 0.5) % 1; bubbles.push([n ? '♫' : '♪', 9.5 + Math.sin(rise * 6 + n) * 0.25, 20.5 - rise * 1.5]); }
  guests.forEach(({ p, at: [bx, by] }, n) => {
    const drink = drinkOf(n), sip = drink.sipping && !cheers;
    const chat = !sip && !cheers && guests.length > 1 && Math.sin(time * 0.7 + n * 2) > 0.5;
    const dir = cheers ? (n === guests.length - 1 ? Direction.LEFT : Direction.RIGHT) : sip ? Direction.RIGHT : chat ? (n ? Direction.LEFT : Direction.RIGHT) : Direction.UP;
    if (!sip && !cheers) scene.push([22.65, () => cocktail(bx + 0.78, 21.5, drink.color, drink.level)]);
    scene.push([by, () => {
      ctx.fillStyle = '#6b4a2e'; for (const leg of [-0.28, 0.2]) ctx.fillRect(X(bx + leg), Y(by - 0.3), T * 0.1, T * 0.42);
      const hop = cheers ? Math.abs(Math.sin(time * 7 + n)) * 0.1 : 0;
      kneeling(p.palette, bx, by - 0.3 - hop, dir, 5);
      ctx.fillStyle = '#c8553d'; ctx.beginPath(); ctx.ellipse(X(bx), Y(by - 0.27), T * 0.42, T * 0.13, 0, 0, Math.PI * 2); ctx.fill(); // stool
      if (cheers) cocktail(bx + (dir === Direction.LEFT ? -0.75 : 0.75), by - 1.3 - hop, drink.color, drink.level);
      else if (sip) cocktail(bx + 0.66, by - 0.72, drink.color, drink.level, -0.35);
    }]);
    labels.push([p.label, bx, by + 0.15]);
    if (chat && Math.sin(time * 0.7 + n * 2) > 0.8) bubbles.push([n % 2 ? '😂' : '💬', bx, by - 3]);
  });
  if (cheers) bubbles.push(['🥂', (guests[0].at[0] + guests[1].at[0]) / 2, 20.6]);
  // Loungers with umbrellas. Sunbathers lie on them (rotated sprite); the two middle pairs sit on
  // the near ends facing each other and play cards over a small table.
  const umbrella = (cx: number, cy: number, color: string, pole: number) => {
    const ux = X(cx), uy = Y(cy);
    ctx.fillStyle = '#6b4a2e'; ctx.fillRect(ux - zoom, uy, 2 * zoom, T * pole);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(ux - T * 1.4, uy + T * 0.1); ctx.quadraticCurveTo(ux, uy - T * 1.3, ux + T * 1.4, uy + T * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff99'; ctx.beginPath(); ctx.moveTo(ux - T * 0.4, uy + T * 0.1); ctx.quadraticCurveTo(ux, uy - T * 1.15, ux + T * 0.4, uy + T * 0.1); ctx.closePath(); ctx.fill();
  };
  const lying = new Map(list('lounge').map(([p, i]) => [i, p]));
  LOUNGERS.forEach(([lx, ly], i) => {
    scene.push([ly, () => {
      const x = X(lx - 1), y = Y(ly - 0.7);
      ctx.fillStyle = '#8a5a34'; ctx.fillRect(x, y + T * 0.45, T * 2, T * 0.4);
      for (let s2 = 0; s2 < 7; s2++) { ctx.fillStyle = s2 % 2 ? '#f5f1e6' : UMBRELLAS[i % UMBRELLAS.length]; ctx.fillRect(x + T * (0.05 + s2 * 0.27), y + T * 0.3, T * 0.27, T * 0.45); }
      ctx.fillStyle = '#f5f1e6'; ctx.fillRect(x, y + T * 0.15, T * 0.45, T * 0.4);
      const p = lying.get(i);
      if (p && !playsCards(i)) {
        const img = sprite(p.palette, Direction.DOWN, 1);
        ctx.save(); ctx.translate(x + T, y + T * 0.5); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
        labels.push([p.label, lx, ly + 0.1 + (i % 2) * 0.75]);
        const z = (time * 0.5 + i * 0.37) % 3; bubbles.push(['z', lx - 0.6 + z * 0.2, ly - 1.4 - z * 0.25]);
      }
      if (i % 2 === 0 && !playsCards(i)) umbrella(lx + 0.5, ly - 1.6, UMBRELLAS[(i / 2) % UMBRELLAS.length], 1.1);
    }]);
  });
  const SUITS = ['#d33a3a', '#22303a'], TURN = 1.3, TURNS = 12; // the last two turns of a round show who won
  LOUNGERS.forEach(([lx, ly], i) => {
    if (i % 2 || !playsCards(i)) return;
    const mid = (lx + LOUNGERS[i + 1][0]) / 2, top = ly - 0.5; // table centre and its surface line
    scene.push([ly - 1, () => umbrella(mid, ly - 2.3, UMBRELLAS[(i / 2) % UMBRELLAS.length], 2.2)]);
    const players = [lying.get(i), lying.get(i + 1)];
    const clockOf = time + i * 2.3, turn = Math.floor(clockOf / TURN) % TURNS, k = (clockOf % TURN) / TURN, round = Math.floor(clockOf / TURN / TURNS);
    const playing = players.every(Boolean), over = playing && turn >= TURNS - 2; // a partner may still be on the way
    const mover = turn % 2;
    const card = (x: number, y: number, angle: number, face: number) => {
      ctx.save(); ctx.translate(X(x), Y(y)); ctx.rotate(angle);
      ctx.fillStyle = '#5c6b73'; ctx.fillRect(-2.5 * zoom, -3 * zoom, 5 * zoom, 6 * zoom);
      ctx.fillStyle = face < 0 ? '#3565a8' : '#ffffff'; ctx.fillRect(-2 * zoom, -2.5 * zoom, 4 * zoom, 5 * zoom);
      ctx.fillStyle = face < 0 ? '#9fc0ea' : SUITS[face % 2]; ctx.fillRect(-zoom, -zoom, 2 * zoom, 2 * zoom);
      ctx.restore();
    };
    const hand = (side: number) => [mid - side * 0.62, ly - 0.85]; // side 1: left player, -1: right player
    players.forEach((p, n) => {
      if (!p) return;
      const side = n ? -1 : 1, x = mid - side * 1.05, act = playing && !over && mover === n;
      scene.push([ly + 0.02, () => {
        const img = getCachedSprite(getCharacterSprites(p.palette).typing[n ? Direction.LEFT : Direction.RIGHT][act && k < 0.4 ? 1 : 0], zoom);
        const hop = over && round % 2 === n ? Math.abs(Math.sin(time * 6)) * 0.12 : 0;
        ctx.drawImage(img, Math.round(X(x) - img.width / 2), Math.round(Y(ly + 0.15 - hop) - img.height));
        const [hx, hy] = hand(side), left = over || !playing ? 0 : Math.max(1, 4 - Math.floor(turn / 3));
        for (let c = 0; c < left; c++) card(hx + (c - (left - 1) / 2) * 0.13, hy - hop, (c - (left - 1) / 2) * 0.3, -1);
      }]);
      labels.push([p.label, x - side * 0.35, ly + 0.2 + n * 0.75]);
      if (over) bubbles.push([round % 2 === n ? '😎' : '😩', x - side * 0.1, ly - 2.65]);
      else if (act && turn % 5 === 2) bubbles.push(['🤔', x - side * 0.1, ly - 2.65]);
    });
    scene.push([ly + 0.04, () => {
      ctx.fillStyle = '#6b4a2e'; ctx.fillRect(X(mid - 0.07), Y(top), T * 0.14, T * 0.62);
      ctx.fillStyle = '#7a5532'; ctx.beginPath(); ctx.ellipse(X(mid), Y(top + 0.08), T * 0.62, T * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#b98550'; ctx.beginPath(); ctx.ellipse(X(mid), Y(top), T * 0.62, T * 0.3, 0, 0, Math.PI * 2); ctx.fill();
      if (!playing) { card(mid, top, 0.1, -1); return; } // a deck waits for players
      // Played cards pile up, the current one flies from the hand to the table.
      const played = Math.min(turn, TURNS - 2);
      for (let c = Math.max(0, played - 4); c < played; c++) card(mid + Math.sin(c * 2.4) * 0.16, top + Math.cos(c * 1.7) * 0.05, Math.sin(c * 5.1) * 0.6, c);
      if (!over) {
        const f = Math.min(1, k / 0.45), [hx, hy] = hand(mover ? -1 : 1), tx = mid + Math.sin(turn * 2.4) * 0.16, ty = top + Math.cos(turn * 1.7) * 0.05;
        card(hx + (tx - hx) * f, hy + (ty - hy) * f - Math.sin(f * Math.PI) * 0.45, f * Math.PI * 2 + Math.sin(turn * 5.1) * 0.6, f < 0.5 ? -1 : turn);
      }
    }]);
  });
  // Hobbies: frisbee with a dog, a game tent, yoga and a treasure hunter at the water.
  const pixels = (x: number, y: number, side: number, draw: (box: (bx: number, by: number, w: number, h: number, c: string) => void) => void) => {
    ctx.save(); ctx.translate(Math.round(X(x)), Math.round(Y(y))); ctx.scale(side, 1); // sprite pixels around (x, y), mirrored for side -1
    draw((bx, by, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(bx * zoom, by * zoom, w * zoom, h * zoom); }); ctx.restore();
  };
  const disc = (x: number, y: number) => { ctx.fillStyle = '#c92f4b'; ctx.beginPath(); ctx.ellipse(X(x), Y(y), T * 0.3, T * 0.12, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#ff8fa3'; ctx.beginPath(); ctx.ellipse(X(x), Y(y - 0.03), T * 0.17, T * 0.06, 0, 0, Math.PI * 2); ctx.fill(); };
  const dog = (x: number, y: number, side: number, mood: 'run' | 'sit', lift: number, carries: boolean) => {
    shadow(x, y, 0.4);
    pixels(x, y - lift, side, box => {
      const fur = '#d98a3d', light = '#f6dfbd', dark = '#8f5522', wag = Math.sin(time * 16) > 0 ? 1 : 0, gait = lift ? 0 : Math.floor(time * 14) % 2;
      if (mood === 'run') {
        for (const [lx, up] of [[-6, gait], [-3, 1 - gait], [2, gait], [5, 1 - gait]]) box(lx + (up ? 1 : 0), -4, 1.5, 4 - up, dark);
        box(-7, -9, 13, 5, fur); box(-5, -5, 9, 1, light); box(-10, -12 + wag, 4, 2, fur); box(-11, -13 + wag, 2, 2, light);
      } else {
        box(-5, -6, 6, 6, fur); box(0, -10, 5, 10, fur); box(2, -8, 3, 6, light); box(3, -2, 2, 2, dark); box(-5, -1, 5, 1, dark); box(-9 - wag, -3, 4 + wag, 2, fur);
      }
      const hx = mood === 'run' ? 4 : 1, hy = mood === 'run' ? -15 : -17;
      box(hx, hy + 7, 5, 1.5, '#2f7fc1'); box(hx, hy, 7, 7, fur); box(hx, hy - 2, 2, 3, dark); box(hx + 4, hy - 2, 2, 3, dark);
      box(hx + 5, hy + 3, 4, 3, light); box(hx + 8, hy + 3, 1.5, 1.5, '#221a16'); box(hx + 4, hy + 2, 1, 1.5, '#221a16');
      if (!carries && mood === 'sit') box(hx + 6, hy + 6, 1.5, 2, '#ef6f82'); // tongue
      if (carries) { box(hx + 6, hy + 5, 6, 2, '#c92f4b'); box(hx + 7, hy + 5, 4, 1, '#ff8fa3'); }
    });
  };
  // Game tent: a TV with a console, two players on bean bags with their backs to us.
  const seats = list('walk').filter(([, i]) => hobbyOf(i) === 'console'); // hobby index 1 is the left seat, 4 the right one
  const gamers = [1, 4].map(seat => seats.find(([, i]) => i === seat)?.[0] ?? null);
  const playing = gamers.every(Boolean), game = crabGame(time), TEAM = ['#e0574a', '#3a86ff'];
  scene.push([TENT.y - 1.2, () => {
    const cx = TENT.x, floor = TENT.y - 0.9;
    ctx.fillStyle = '#7a5a2a33'; ctx.beginPath(); ctx.ellipse(X(cx), Y(TENT.y - 0.1), T * 3.4, T * 0.65, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#34506b'; ctx.fillRect(X(cx - 2.85), Y(21.16), T * 5.7, (floor - 21.16) * T); // dark inside
    ctx.fillStyle = '#2b4359'; for (const f of [-2.2, -1.75, 1.7, 2.15]) ctx.fillRect(X(cx + f), Y(21.16), T * 0.12, (floor - 21.16) * T);
    ctx.fillStyle = '#b5533c'; ctx.fillRect(X(cx - 2.85), Y(floor), T * 5.7, T * 0.95); // rug
    ctx.fillStyle = '#e9b872'; ctx.fillRect(X(cx - 2.85), Y(floor + 0.12), T * 5.7, T * 0.08); ctx.fillRect(X(cx - 2.85), Y(floor + 0.78), T * 5.7, T * 0.08);
    // TV on a crate, the console with a light and cables to the players.
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(X(cx - 1.1), Y(23.55), T * 2.2, T * 0.75); ctx.fillStyle = '#6d4526'; ctx.fillRect(X(cx - 1.1), Y(23.9), T * 2.2, T * 0.06);
    ctx.fillStyle = '#e9ecef'; ctx.fillRect(X(cx - 0.45), Y(23.62), T * 0.9, T * 0.2); ctx.fillStyle = playing ? '#4ade80' : '#8d99ae'; ctx.fillRect(X(cx + 0.28), Y(23.68), T * 0.08, T * 0.08);
    ctx.strokeStyle = '#1b1f24'; ctx.lineWidth = Math.max(1, zoom * 0.6);
    TENT.seats.forEach((seat, n) => { if (!gamers[n]) return; ctx.beginPath(); ctx.moveTo(X(cx + (n ? 0.3 : -0.3)), Y(23.82)); ctx.quadraticCurveTo(X((cx + seat) / 2), Y(25), X(seat + (n ? -0.35 : 0.35)), Y(24.6)); ctx.stroke(); });
    const sw = 48, sh = 27, u = T * 3.1 / sw, sx = X(cx) - sw * u / 2, sy = Y(21.75); // screen: 48×27 game pixels
    ctx.fillStyle = '#14171c'; ctx.fillRect(sx - T * 0.1, sy - T * 0.1, sw * u + T * 0.2, sh * u + T * 0.22);
    ctx.save(); ctx.beginPath(); ctx.rect(sx, sy, sw * u, sh * u); ctx.clip();
    const dot = (bx: number, by: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(sx + bx * u, sy + by * u, w * u, h * u); };
    dot(0, 0, sw, sh, '#8fd3ff'); dot(0, 14, sw, 6, '#3aa6c9'); dot(0, 20, sw, 7, '#f1d28a');
    for (const c of [0, 1, 2]) dot((c * 19 + time * 1.5) % 60 - 8, 3 + c * 3, 7, 2, '#ffffff');
    if (!playing) { // screensaver
      const bx = Math.abs((time * 7) % 72 - 36), by = Math.abs((time * 5) % 32 - 16); dot(0, 0, sw, sh, '#10151c'); dot(bx + 1, by, 8, 8, '#ffd60a'); dot(bx - 1, by + 2, 12, 4, '#ffd60a');
    } else {
      game.crabs.forEach((c, n) => {
        const x = Math.round(Math.min(44, Math.max(4, c))), win = game.over && game.winner === n, y = 21 - (win ? Math.round(Math.abs(Math.sin(time * 7)) * 5) : 0), leg = Math.floor(time * 10) % 2;
        dot(x - 3, y, 7, 3, TEAM[n]); dot(x - 5, y - 2 + (win ? -1 : 0), 2, 2, TEAM[n]); dot(x + 4, y - 2 + (win ? -1 : 0), 2, 2, TEAM[n]);
        dot(x - 2, y - 1, 1, 1, '#ffffff'); dot(x + 2, y - 1, 1, 1, '#ffffff'); dot(x - 3 + leg, y + 3, 1, 1, TEAM[n]); dot(x + leg, y + 3, 1, 1, TEAM[n]); dot(x + 3 - leg, y + 3, 1, 1, TEAM[n]);
        if (win) { dot(x - 2, y - 5, 5, 2, '#ffd60a'); dot(x - 2, y - 6, 1, 1, '#ffd60a'); dot(x, y - 6, 1, 1, '#ffd60a'); dot(x + 2, y - 6, 1, 1, '#ffd60a'); }
      });
      if (!game.over) {
        const cy = Math.round(-3 + game.k * game.k * 24), x = Math.round(game.x); dot(x - 1, cy, 3, 3, '#7a4a21'); dot(x - 1, cy, 1, 1, '#c08a52');
        if (game.last >= 0 && game.k < 0.25) { const at = Math.round(Math.min(44, Math.max(4, game.crabs[game.last]))); for (const d of [-4, 0, 4]) dot(at + d, 15 - Math.round(game.k * 12), 1, 2, '#ffd60a'); }
      }
      ctx.font = `bold ${u * 7}px ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      if (game.over) { if (Math.floor(time * 4) % 3) { ctx.fillStyle = TEAM[game.winner]; ctx.fillText('ПОБЕДА!', sx + 24 * u, sy + 4 * u); } }
      else [0, 1].forEach(n => { dot(n ? 37 : 1, 1, 10, 7, TEAM[n]); ctx.fillStyle = '#ffffff'; ctx.fillText(String(game.score[n]), sx + (n ? 42 : 6) * u, sy + 1.2 * u); });
    }
    ctx.restore();
    ctx.fillStyle = '#ffffff22'; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 14 * u, sy); ctx.lineTo(sx + 4 * u, sy + sh * u); ctx.lineTo(sx, sy + sh * u); ctx.fill(); // glass
    // Popcorn between the players.
    ctx.fillStyle = '#f5f1e6'; ctx.fillRect(X(cx - 0.3), Y(24.75), T * 0.6, T * 0.4); ctx.fillStyle = '#e0574a'; for (const f of [-0.2, 0.05]) ctx.fillRect(X(cx + f), Y(24.75), T * 0.12, T * 0.4);
    ctx.fillStyle = '#ffe9a8'; for (const [px, py] of [[-0.28, 24.66], [-0.1, 24.6], [0.1, 24.62], [0.2, 24.68]]) ctx.fillRect(X(cx + px), Y(py), T * 0.15, T * 0.13);
    // Striped roof with a wavy edge, poles and a pennant.
    const stripes = 10, left = cx - 3.2, w = 6.4 / stripes;
    for (let n = 0; n < stripes; n++) {
      ctx.fillStyle = n % 2 ? '#f5f1e6' : '#2a9d8f';
      ctx.beginPath(); ctx.moveTo(X(cx - 0.5 + n / stripes), Y(20)); ctx.lineTo(X(cx - 0.5 + (n + 1) / stripes), Y(20)); ctx.lineTo(X(left + (n + 1) * w), Y(21.25)); ctx.lineTo(X(left + n * w), Y(21.25)); ctx.fill();
      ctx.beginPath(); ctx.ellipse(X(left + (n + 0.5) * w), Y(21.23), w * T / 2, T * (0.24 + 0.04 * Math.sin(time * 2 + n)), 0, 0, Math.PI); ctx.fill();
    }
    ctx.fillStyle = '#6b4a2e'; ctx.fillRect(X(cx) - zoom * 0.5, Y(19.45), zoom, T * 0.6);
    ctx.fillStyle = '#ffb703'; ctx.beginPath(); ctx.moveTo(X(cx), Y(19.45)); ctx.lineTo(X(cx + 0.6 + Math.sin(time * 4) * 0.06), Y(19.62)); ctx.lineTo(X(cx), Y(19.8)); ctx.fill();
  }]);
  scene.push([TENT.y + 0.02, () => { // tied curtains in front
    for (const side of [-1, 1]) {
      const edge = TENT.x + side * 3.05; ctx.fillStyle = '#6b4a2e'; ctx.fillRect(X(edge) - zoom, Y(21.3), 2 * zoom, T * 3.8);
      ctx.fillStyle = '#2a9d8f'; ctx.beginPath(); ctx.moveTo(X(edge), Y(21.3)); ctx.lineTo(X(edge - side * 0.85), Y(21.3)); ctx.quadraticCurveTo(X(edge - side * 0.75), Y(22.7), X(edge - side * 0.1), Y(23.1)); ctx.quadraticCurveTo(X(edge - side * 0.5), Y(24), X(edge - side * 0.4), Y(24.9)); ctx.lineTo(X(edge), Y(24.9)); ctx.fill();
      ctx.fillStyle = '#ffb703'; ctx.fillRect(X(edge - 0.16), Y(23), T * 0.32, T * 0.16);
    }
  }]);
  gamers.forEach((p, n) => {
    if (!p) return;
    const seat = TENT.seats[n], won = playing && game.over && game.winner === n, scored = playing && game.last === n && game.k < 0.45 && !game.over, lean = game.over || !playing ? 0 : Math.max(-0.16, Math.min(0.16, (game.x - game.crabs[n]) * 0.012));
    const dir = playing && game.over && !won ? (n ? Direction.LEFT : Direction.RIGHT) : Direction.UP, hop = won ? Math.abs(Math.sin(time * 7)) * 0.3 : scored ? 0.07 : 0;
    scene.push([TENT.y, () => {
      ctx.fillStyle = TEAM[n]; ctx.beginPath(); ctx.ellipse(X(seat), Y(TENT.y - 0.2), T * 0.75, T * 0.36, 0, 0, Math.PI * 2); ctx.fill(); // bean bag
      ctx.fillStyle = '#00000022'; ctx.beginPath(); ctx.ellipse(X(seat), Y(TENT.y - 0.1), T * 0.6, T * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      const frames = getCharacterSprites(p.palette).typing[dir as 0], img = getCachedSprite(frames[game.over || !playing ? 0 : Math.floor(time * 9 + n) % 2], zoom);
      ctx.drawImage(img, Math.round(X(seat + lean) - img.width / 2), Math.round(Y(TENT.y + 0.05 - hop) - img.height));
    }]);
    labels.push([p.label, seat, TENT.y + 0.15]);
    if (playing && game.over) bubbles.push([won ? '🏆' : '😤', seat, TENT.y - 2.65 - hop]);
  });
  for (const [p, i] of list('walk')) {
    const hobby = hobbyOf(i);
    if (hobby === 'frisbee') {
      // 0–0.8 aim, –2.6 the disc flies and the dog chases it, –5 it runs back, –7.5 praise.
      const [hx, hy] = FRISBEE.at, t = time % 7.5, [tx, ty] = FRISBEE.targets[Math.floor(time / 7.5) % FRISBEE.targets.length];
      const home = [hx + 1.5, hy + 0.15], fly = Math.min(1, Math.max(0, (t - 0.8) / 1.8)), chase = Math.min(1, Math.max(0, (t - 1) / 1.6)), back = Math.min(1, Math.max(0, (t - 2.8) / 2.2));
      const k = t < 2.8 ? chase : 1 - back, dx = home[0] + (tx - home[0]) * k, dy = home[1] + (ty - home[1]) * k;
      const lift = t > 2.2 && t < 3 ? Math.sin((t - 2.2) / 0.8 * Math.PI) * 0.8 : 0, resting = t < 1 || t > 5;
      scene.push([hy, () => {
        const throwing = t > 0.6 && t < 1.1;
        person(p.palette, hx - (t < 0.6 ? 0.1 : 0) + (throwing ? 0.15 : 0), hy, Direction.RIGHT, throwing ? 0 : t < 0.6 ? 2 : 1);
        if (t < 0.8) disc(hx + 0.35 - 0.3 * Math.min(1, t / 0.6), hy - 0.75);
      }]);
      scene.push([dy, () => dog(dx, dy, resting || t > 2.8 ? -1 : 1, resting ? 'sit' : 'run', lift, t > 2.6 && t < 5.6)]);
      if (t >= 0.8 && t < 2.6) scene.push([30, () => { const fx = hx + 0.5 + (tx + 0.6 - hx - 0.5) * fly, fy = hy + (ty - hy) * fly; shadow(fx, fy, 0.2); disc(fx, fy - 0.75 - Math.sin(fly * Math.PI) * 1.3 - fly * 0.6); }]);
      labels.push([p.label, hx, hy + 0.15]);
      if (t > 5.4 && t < 7) bubbles.push(['❤️', home[0], home[1] - 1.75 - (t - 5.4) * 0.2]);
    } else if (hobby === 'yoga') {
      const [mx, my] = MATS[i > 2 ? 1 : 0], t = (time + i * 2) % 24, skin = getCharacterSprites(p.palette).walk[Direction.DOWN][1][22]?.[2] || '#E9A384';
      scene.push([my, () => {
        ctx.fillStyle = '#5b3f8c'; ctx.fillRect(X(mx - 1.25), Y(my - 0.3), T * 2.5, T * 0.55); ctx.fillStyle = '#8d6cc7'; ctx.fillRect(X(mx - 1.25), Y(my - 0.3), T * 2.5, T * 0.45);
        ctx.fillStyle = '#b39ae0'; ctx.fillRect(X(mx + 1.1), Y(my - 0.36), T * 0.22, T * 0.56);
        const img = sprite(p.palette, Direction.DOWN, 1), breath = Math.sin(time * 1.6) * 0.04;
        if (t < 7) { // tree: palms together above the head
          const up = Math.min(1, t / 0.8, (7 - t) / 0.8), sway = Math.sin(time * 1.1) * 0.05;
          shadow(mx, my); ctx.save(); ctx.translate(X(mx), Y(my)); ctx.rotate(sway);
          const parts = [[-10, -12 - 13 * up, 3, 13 * up], [7, -12 - 13 * up, 3, 13 * up]];
          if (up === 1) parts.push([-9, -28, 3, 4], [6, -28, 3, 4], [-7, -31, 4, 4], [3, -31, 4, 4], [-4, -33, 8, 3], [-1.5, -36, 3, 4]);
          for (const [grow, color] of [[1, '#5a3426'], [0, skin]] as const) for (const [bx, by, w, h] of parts) { ctx.fillStyle = color; ctx.fillRect((bx - grow) * zoom, (by - grow) * zoom, (w + 2 * grow) * zoom, (h + 2 * grow) * zoom); }
          ctx.drawImage(img, -img.width / 2, -img.height); ctx.restore();
        } else if (t < 14) { // lotus: breathes so deeply that it floats
          const high = Math.sin(Math.min(1, (t - 7) / 7) * Math.PI) * 0.55;
          shadow(mx, my, 0.5 - high * 0.25);
          const top = Math.round(Y(my - high - breath) - img.height + 7 * zoom);
          ctx.save(); ctx.beginPath(); ctx.rect(X(mx) - img.width, top, img.width * 2, 24 * zoom); ctx.clip(); ctx.drawImage(img, Math.round(X(mx) - img.width / 2), top); ctx.restore();
          pixels(mx, my - high - breath, 1, box => { box(-9, -3, 18, 3, '#3d4f63'); box(-6, -2, 12, 1, '#2c3a4a'); box(-10, -5, 3, 2, skin); box(7, -5, 3, 2, skin); });
        } else if (t < 20) { // headstand
          const wobble = Math.sin(time * 5) * 0.04 * (t > 18.8 ? 3 : 1);
          shadow(mx, my); ctx.save(); ctx.translate(X(mx), Y(my - 0.02)); ctx.rotate(wobble); ctx.scale(1, -1); ctx.drawImage(img, -img.width / 2, -3 * zoom); ctx.restore(); // flipped: the head touches the mat
          pixels(mx, my, 1, box => { box(-9, -3, 4, 2, skin); box(5, -3, 4, 2, skin); });
        } else { // rest
          ctx.save(); ctx.translate(X(mx), Y(my - 0.2 - breath)); ctx.rotate(-Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
        }
      }]);
      labels.push([p.label, mx, my + 0.3]);
    } else if (hobby === 'treasure') {
      const hunt = treasureHunt(time + 2), { x, side, stop } = hunt, dir = side > 0 ? Direction.RIGHT : Direction.LEFT, spot = x + side * 1.15;
      const detector = (swing: number, alarm: boolean) => {
        ctx.strokeStyle = '#3d4852'; ctx.lineWidth = Math.max(1, zoom * 1.2); ctx.beginPath(); ctx.moveTo(X(x + side * 0.2), Y(HUNT_Y - 0.85)); ctx.lineTo(X(spot + swing), Y(HUNT_Y - 0.08)); ctx.stroke();
        ctx.lineWidth = Math.max(1, zoom * 1.4); ctx.strokeStyle = '#f2a33a'; ctx.beginPath(); ctx.ellipse(X(spot + swing), Y(HUNT_Y - 0.04), T * 0.3, T * 0.11, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = alarm ? '#ff2d2d' : '#4ade80'; ctx.fillRect(X(x + side * 0.3) - zoom, Y(HUNT_Y - 0.95), 2.5 * zoom, 2.5 * zoom);
        if (alarm) for (const r of [0.45, 0.75]) { ctx.strokeStyle = `rgba(255, 60, 60, ${0.8 - r * 0.6})`; ctx.lineWidth = Math.max(1, zoom * 0.6); ctx.beginPath(); ctx.ellipse(X(spot), Y(HUNT_Y - 0.04), T * r, T * r * 0.4, 0, 0, Math.PI * 2); ctx.stroke(); }
      };
      const hole = (size: number) => { ctx.fillStyle = '#b8914a'; ctx.beginPath(); ctx.ellipse(X(spot), Y(HUNT_Y), T * 0.5 * size, T * 0.2 * size, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#7d5c2a'; ctx.beginPath(); ctx.ellipse(X(spot), Y(HUNT_Y + 0.02), T * 0.34 * size, T * 0.12 * size, 0, 0, Math.PI * 2); ctx.fill(); };
      scene.push([HUNT_Y, () => {
        if (stop < 0) { person(p.palette, x, HUNT_Y, dir, Math.floor(time * 6)); detector(Math.sin(time * 3.5) * 0.35, false); }
        else if (stop < 1.4) { person(p.palette, x, HUNT_Y, dir, 1); detector(0, Math.floor(stop * 6) % 2 === 0); }
        else if (stop < 4.6) {
          const k = (stop * 1.6) % 1; hole(Math.min(1, (stop - 1.4) / 2));
          kneeling(p.palette, x, HUNT_Y, dir, 6 + (k < 0.5 ? 1 : 0));
          pixels(x + side * 0.55, HUNT_Y - 0.65, side, box => { ctx.rotate(-0.4 - Math.sin(k * Math.PI) * 0.8); box(-0.75, -1.5, 1.5, 10, '#8a5a34'); box(-2.5, 7, 5, 5, '#8d99ae'); });
          ctx.fillStyle = '#c79f55'; for (const g of [0, 1, 2, 3]) ctx.fillRect(X(spot - side * k * (0.4 + g * 0.2)), Y(HUNT_Y - Math.sin(k * Math.PI) * (0.5 + g * 0.15)), Math.max(1, zoom), Math.max(1, zoom));
        } else { hole(1); person(p.palette, x, HUNT_Y, stop < 6.6 ? Direction.DOWN : dir, 1, stop < 6.6 ? Math.abs(Math.sin(time * 5)) * 0.2 : 0); }
      }]);
      const note = stop < 0 ? '' : stop < 1.4 ? '❗' : stop > 4.6 && stop < 6.6 ? FINDS[(hunt.n + Math.floor(time / 90)) % FINDS.length] : '';
      if (note) bubbles.push([note, x, HUNT_Y - 2.75]);
      labels.push([p.label, x, HUNT_Y - (note ? 3.6 : 2.6)]); // above the head: does not cover the loungers
    }
  }
  // On the way to another activity; in the sea they wade, only the upper part is above the water.
  for (const w of walkers) scene.push([w.y, () => {
    const deep = Math.min(13, Math.max(0, (SEA_ROWS + 0.3 - w.y) * 9)), frame = Math.floor(time * 8);
    if (!deep) { person(w.palette, w.x, w.y, w.dir, frame); return; }
    const img = sprite(w.palette, w.dir, frame), top = Math.round(Y(w.y) - img.height + deep * zoom);
    ctx.save(); ctx.beginPath(); ctx.rect(X(w.x) - img.width, top, img.width * 2, Y(w.y) - top); ctx.clip(); ctx.drawImage(img, Math.round(X(w.x) - img.width / 2), top); ctx.restore();
    ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = Math.max(1, zoom * 0.7); ctx.beginPath(); ctx.ellipse(X(w.x), Y(w.y), T * 0.5, T * 0.13, 0, 0, Math.PI * 2); ctx.stroke();
  }]);
  for (const w of walkers) labels.push([w.label, w.x, w.y + 0.15]);
  // A crab and palms.
  const crab = 4 + (Math.sin(time * 0.35) + 1) * 13;
  scene.push([8.9, () => {
    const cx = X(crab), cy = Y(8.9);
    ctx.fillStyle = '#e0574a'; ctx.beginPath(); ctx.ellipse(cx, cy, T * 0.22, T * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(cx - T * 0.38, cy - T * 0.12, T * 0.12, T * 0.1); ctx.fillRect(cx + T * 0.26, cy - T * 0.12, T * 0.12, T * 0.1);
    ctx.fillStyle = '#222'; ctx.fillRect(cx - T * 0.08, cy - T * 0.12, zoom, zoom); ctx.fillRect(cx + T * 0.06, cy - T * 0.12, zoom, zoom);
  }]);
  scene.push(...beachWings(ctx, X, Y, zoom, time, wing));
  [...PALMS, ...wingPalms(wing)].forEach(([px, py], n) => scene.push([py, () => {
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
  ctx.restore();
}

// A character on the canvas. `key` is stable across snapshots; `seat` is a chair uid.
export interface OfficePerson {
  key: string; taskId: string; palette: number; seat: string; label: string; tone: 'executor' | 'critic';
  active: boolean; tool: string | null; attention: boolean; icon?: string | null; iconTone?: 'good' | 'bad' | 'info';
  enter?: [number, number]; exit?: [number, number] | null;
}
// An empty chair with the name of a participant who is busy elsewhere.
export interface OfficePlate { key: string; taskId: string; tile: [number, number]; text: string; }

export function mountOffice(canvas: HTMLCanvasElement, selectTask: (id: string) => void, kind: 'work' | 'meet' | 'beach' = 'work', wing = 0) {
  const office = new OfficeState(kind === 'meet' ? createMeetingLayout(wing) : kind === 'beach' ? createBeachLayout(wing) : createOfficeLayout(wing));
  let resting: BeachPerson[] = [], clock = 0, castleSeconds = 6;
  // Beach: who is on the way. A trip ends at the spot's current place, even if that place moves.
  const trips = new Map<string, { spot: number; path: number[][]; start: number; duration: number }>();
  const tripOf = (p: BeachPerson) => { const t = trips.get(p.key); return t && clock < t.start + t.duration ? t : null; };
  const placeOf = (key: string, spot: number) => { // the point and the direction of the current leg
    const t = trips.get(key), to = spotPoint(spot, clock, wing);
    if (!t || clock >= t.start + t.duration) return { at: to, leg: [0, 1] };
    const path = [...t.path.slice(0, -1), to], legs = path.slice(1).map((q, n) => Math.hypot(q[0] - path[n][0], q[1] - path[n][1]));
    let left = legs.reduce((a, b) => a + b, 0) * (clock - t.start) / t.duration, n = 0;
    while (n < legs.length - 1 && left > legs[n]) left -= legs[n++];
    const leg = [path[n + 1][0] - path[n][0], path[n + 1][1] - path[n][1]], k = legs[n] ? Math.min(1, left / legs[n]) : 1;
    return { at: [path[n][0] + leg[0] * k, path[n][1] + leg[1] * k], leg };
  };
  const walkersNow = () => resting.filter(tripOf).map(p => {
    const { at: [x, y], leg: [dx, dy] } = placeOf(p.key, p.spot);
    return { palette: p.palette, label: p.label, x, y, dir: Math.abs(dx) > Math.abs(dy) * 0.7 ? (dx > 0 ? Direction.RIGHT : Direction.LEFT) : (dy > 0 ? Direction.DOWN : Direction.UP) };
  });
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
    update(dt) { if (connected) {
      office.update(dt); clock += dt;
      if (kind === 'beach') castleSeconds = advanceCastle(castleSeconds, dt, resting.filter(p => beachSpot(p.spot).activity === 'castle' && !tripOf(p)).length);
    } },
    render(ctx) {
      // The scene covers the canvas from edge to edge. A tile is a whole number of device pixels, so there are
      // no seams between tiles; the few pixels too many are cut off evenly at the edges.
      zoom = Math.max(1, Math.ceil(Math.max(canvas.width / office.layout.cols, canvas.height / office.layout.rows) - 0.01)) / TILE_SIZE;
      offset = renderFrame(ctx, canvas.width, canvas.height, office.tileMap, office.furniture, office.getCharacters(), zoom, 0, 0,
        { selectedAgentId: office.selectedAgentId, hoveredAgentId: null, hoveredTile: null, seats: office.seats, characters: office.characters },
        undefined, office.layout.tileColors, office.layout.cols, office.layout.rows);
      const ratio = window.devicePixelRatio || 1;
      if (kind === 'beach') drawBeach(ctx, resting.filter(p => !tripOf(p)), walkersNow(), offset.offsetX, offset.offsetY, zoom, clock, ratio, castleSeconds, wing);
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
    // When somebody's spot changes the person walks there; those who come from work enter from the left.
    rest(people: BeachPerson[], online: boolean) {
      const opening = !resting.length && !trips.size, present = new Set(people.map(p => p.key));
      for (const p of people) {
        const old = trips.get(p.key); if (old?.spot === p.spot) continue;
        const path = beachPath(old ? placeOf(p.key, old.spot).at : [-0.8 - wing, 13], spotPoint(p.spot, clock, wing));
        const length = path.slice(1).reduce((sum, q, n) => sum + Math.hypot(q[0] - path[n][0], q[1] - path[n][1]), 0);
        const duration = opening ? 0 : Math.max(0.6, length / 2.8);
        trips.set(p.key, { spot: p.spot, path, start: clock, duration });
      }
      for (const key of trips.keys()) if (!present.has(key)) trips.delete(key);
      connected = online; resting = people; canvas.dataset.agents = String(people.length); canvas.dataset.active = '0'; },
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
        office.characters.get(id!)!.palette = person.palette; // another critic may take the same chair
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
