import test from 'node:test';
import assert from 'node:assert/strict';
import { landmarkAt } from '../src/markers/marker-layer.js';

const manifest = {
  landmarks: [
    {
      id: 'library',
      name: '图书馆',
      hitArea: [
        [0.2, 0.2],
        [0.6, 0.2],
        [0.6, 0.6],
        [0.2, 0.6],
      ],
    },
  ],
};

test('落在 hitArea 内能命中地标', () => {
  assert.equal(landmarkAt(manifest, 0.4, 0.4)?.id, 'library');
});

test('落在外面返回 null', () => {
  assert.equal(landmarkAt(manifest, 0.9, 0.1), null);
});

test('没有 hitArea 的地标不会被命中', () => {
  const empty = { landmarks: [{ id: 'x', name: 'x' }] };
  assert.equal(landmarkAt(empty, 0.4, 0.4), null);
});
