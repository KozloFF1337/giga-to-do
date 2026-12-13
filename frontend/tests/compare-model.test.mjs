import test from 'node:test';
import assert from 'node:assert/strict';
import { modelCycle, modelColors, bestIndex, MODEL_COLORS } from '../src/compare-model.js';

test('weighted cycle matches the backend order', () => {
  assert.deepEqual(modelCycle([{ model: 'A', weight: 1 }, { model: 'B', weight: 1 }]), ['A', 'B']);
  assert.deepEqual(modelCycle([{ model: 'A', weight: 2 }, { model: 'B', weight: 1 }]), ['A', 'B', 'A']);
  const three = modelCycle([{ model: 'A', weight: 3 }, { model: 'B', weight: 2 }, { model: 'C', weight: 1 }]);
  assert.deepEqual(['A', 'B', 'C'].map(m => three.filter(x => x === m).length), [3, 2, 1]);
  assert.deepEqual(modelCycle([{ model: '', weight: 1 }]), []);
});

test('colors follow configuration order and best ignores ties', () => {
  assert.equal(modelColors(['x', 'y']).y, MODEL_COLORS[1]);
  assert.equal(bestIndex([{ v: 50 }, { v: 70 }], 'v', 'high'), 1);
  assert.equal(bestIndex([{ v: 50 }, { v: 70 }], 'v', 'low'), 0);
  assert.equal(bestIndex([{ v: 50 }, { v: 50 }], 'v', 'high'), -1);
  assert.equal(bestIndex([{ v: null }, { v: 50 }], 'v', 'high'), -1);
  assert.equal(bestIndex([{ v: 1 }, { v: 2 }], 'v', null), -1);
});
