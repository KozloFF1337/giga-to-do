import { OfficeState } from '../vendor/pixel-agents/webview-ui/src/office/engine/officeState.js';
import { startGameLoop } from '../vendor/pixel-agents/webview-ui/src/office/engine/gameLoop.js';
import { renderFrame } from '../vendor/pixel-agents/webview-ui/src/office/engine/renderer.js';
import { buildDynamicCatalog } from '../vendor/pixel-agents/webview-ui/src/office/layout/furnitureCatalog.js';
import { setCharacterTemplates } from '../vendor/pixel-agents/webview-ui/src/office/sprites/spriteData.js';
import { setFloorSprites } from '../vendor/pixel-agents/webview-ui/src/office/floorTiles.js';
import { setWallSprites } from '../vendor/pixel-agents/webview-ui/src/office/wallTiles.js';
import { setCarpetSprites } from '../vendor/pixel-agents/webview-ui/src/office/sprites/carpetTiles.js';
import { setProviderCapabilities } from '../vendor/pixel-agents/webview-ui/src/office/toolUtils.js';
import { CharacterState, TILE_SIZE, TileType } from '../vendor/pixel-agents/webview-ui/src/office/types.js';
import type { OfficeLayout, PlacedFurniture } from '../vendor/pixel-agents/webview-ui/src/office/types.js';
import { roles, roomGeometry, ROOMS_PER_FLOOR } from './office-model.js';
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

// A character on the canvas. `key` is stable across snapshots; `seat` is a chair uid.
export interface OfficePerson {
  key: string; taskId: string; palette: number; seat: string; label: string; tone: 'executor' | 'critic';
  active: boolean; tool: string | null; attention: boolean; icon?: string | null; iconTone?: 'good' | 'bad' | 'info';
  enter?: [number, number]; exit?: [number, number] | null;
}
// An empty chair with the name of a participant who is busy elsewhere.
export interface OfficePlate { key: string; taskId: string; tile: [number, number]; text: string; }

export function mountOffice(canvas: HTMLCanvasElement, selectTask: (id: string) => void, kind: 'work' | 'meet' = 'work') {
  const office = new OfficeState(kind === 'meet' ? createMeetingLayout() : createOfficeLayout());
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
    update(dt) { if (connected) office.update(dt); },
    render(ctx) {
      zoom = Math.max(0.1, Math.min(canvas.width / (36 * TILE_SIZE), canvas.height / (28 * TILE_SIZE)));
      offset = renderFrame(ctx, canvas.width, canvas.height, office.tileMap, office.furniture, office.getCharacters(), zoom, 0, 0,
        { selectedAgentId: office.selectedAgentId, hoveredAgentId: null, hoveredTile: null, seats: office.seats, characters: office.characters },
        undefined, office.layout.tileColors, office.layout.cols, office.layout.rows);
      const ratio = window.devicePixelRatio || 1;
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
