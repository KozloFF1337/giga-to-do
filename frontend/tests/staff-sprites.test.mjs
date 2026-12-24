import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { BOY_LOOKS, GIRL_LOOKS, buildStaffCharacters, spriteIndex } from '../src/staff-sprites.js';
import { BEARD, EXTRA, GLASSES, HAIR, SKULL } from '../src/portrait-parts.js';
import { renameStaff, STAFF_HOME, staffOf } from '../src/mock/data.js';

const staff = JSON.parse(fs.readFileSync(new URL('../../src/GigaTodo/AgentConfig/staff.json', import.meta.url), 'utf8')).staff;
const assets = JSON.parse(fs.readFileSync(new URL('../public/pixel-agents/assets.json', import.meta.url), 'utf8'));

test('29 looks: 3 girls and 26 boys, all different from every side', () => {
  assert.equal(GIRL_LOOKS.length, 3); assert.equal(BOY_LOOKS.length, 26);
  const characters = buildStaffCharacters(assets.characters);
  assert.equal(characters.length, 29);
  for (const dir of ['down', 'up', 'right']) assert.equal(new Set(characters.map(c => JSON.stringify(c[dir][1]))).size, 29, dir);
});
test('sprites keep the size and the poses the office engine expects', () => {
  for (const c of buildStaffCharacters(assets.characters)) for (const dir of ['down', 'up', 'right']) {
    assert.equal(c[dir].length, 7);
    for (const frame of c[dir]) {
      assert.equal(frame.length, 32);
      for (const row of frame) { assert.equal(row.length, 16); assert.ok(row.every(p => p === '' || /^#[0-9A-F]{6}$/i.test(p))); }
    }
  }
});
test('every drawn part is 16 pixels wide', () => {
  for (const group of [HAIR, BEARD, GLASSES, EXTRA, { SKULL }]) for (const [name, views] of Object.entries(group))
    for (const [dir, part] of Object.entries(views)) part?.rows.forEach(row => assert.equal(row.length, 16, `${name} ${dir}: ${row}`));
});
test('every staff name has its own sprite of the matching gender', () => {
  assert.equal(staff.length, 29);
  assert.equal(staff.filter(m => m.gender === 'F').length, 3);
  const sprites = staff.map(m => spriteIndex(m.gender, m.look));
  assert.equal(new Set(sprites).size, staff.length);
  for (const m of staff) {
    assert.ok(m.look < (m.gender === 'F' ? GIRL_LOOKS.length : BOY_LOOKS.length), m.name);
    assert.equal(spriteIndex(m.gender, m.look) < GIRL_LOOKS.length, m.gender === 'F', m.name);
    assert.equal((m.gender === 'F' ? GIRL_LOOKS : BOY_LOOKS)[m.look].who, m.id, 'the sprite was drawn for this person');
  }
});
test('mock boards know only people of the pool, each at one place; old names move on', () => {
  const ids = new Set(staff.map(m => m.id)), boards = ['analytics', 'backend', 'frontend', 'testing', 'teamlead', 'generalist', 'watch'];
  const placed = boards.flatMap(staffOf);
  assert.equal(placed.length, 29); assert.deepEqual(new Set(placed), ids);
  assert.ok(Object.keys(STAFF_HOME).every(id => ids.has(id)));
  const [card] = renameStaff([{ task: { executorEmployeeId: 'anna' }, runs: [{ employeeId: 'viktor' }, { employeeId: 'egor' }] }]);
  assert.deepEqual([card.task.executorEmployeeId, ...card.runs.map(r => r.employeeId)], ['ekaterina', 'eduard', 'egor']);
});
