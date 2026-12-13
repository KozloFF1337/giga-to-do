import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { BOY_LOOKS, GIRL_BASE, GIRL_LOOKS, buildStaffCharacters, spriteIndex } from '../src/staff-sprites.js';

const staff = JSON.parse(fs.readFileSync(new URL('../../src/GigaTodo/AgentConfig/staff.json', import.meta.url), 'utf8')).staff;
const assets = JSON.parse(fs.readFileSync(new URL('../public/pixel-agents/assets.json', import.meta.url), 'utf8'));

test('29 looks: 3 girls from the dress sprite, 26 boys from the others', () => {
  assert.equal(GIRL_LOOKS.length, 3); assert.equal(BOY_LOOKS.length, 26);
  assert.ok(GIRL_LOOKS.every(l => l.base === GIRL_BASE)); assert.ok(BOY_LOOKS.every(l => l.base !== GIRL_BASE));
  const characters = buildStaffCharacters(assets.characters);
  assert.equal(characters.length, 29);
  const keys = new Set(characters.map(c => JSON.stringify(c.down[0])));
  assert.equal(keys.size, 29, 'every look is visually distinct');
});
test('every staff name has its own sprite of the matching gender', () => {
  assert.equal(staff.length, 29);
  assert.equal(staff.filter(m => m.gender === 'F').length, 3);
  const sprites = staff.map(m => spriteIndex(m.gender, m.look));
  assert.equal(new Set(sprites).size, staff.length);
  for (const m of staff) {
    assert.ok(m.look < (m.gender === 'F' ? GIRL_LOOKS.length : BOY_LOOKS.length), m.name);
    assert.equal(spriteIndex(m.gender, m.look) < GIRL_LOOKS.length, m.gender === 'F', m.name);
  }
});
