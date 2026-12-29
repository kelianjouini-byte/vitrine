import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newsBadge, newsSince, seenOf, viewsTrend, type StatsMap } from '../src/lib/stats.ts';

const s = (likes: number | null, comments: number | null, views: number | null) => ({ likes, comments, views, reach: null });

test('newsSince : rien la 1re fois, puis seulement ce qui a bougé', () => {
  const before: StatsMap = { a: { instagram: s(3, 0, 20), facebook: s(null, null, 5) } };
  assert.deepEqual(newsSince(before, null), { likes: 0, comments: 0, views: 0 });
  const seen = seenOf(before);
  const after: StatsMap = { a: { instagram: s(7, 1, 50), facebook: s(null, null, 9) }, b: { instagram: s(2, 0, 10) } };
  const n = newsSince(after, seen);
  assert.deepEqual(n, { likes: 6, comments: 1, views: 44 });
  assert.equal(newsBadge(n), 7);
  assert.deepEqual(newsSince(after, seenOf(after)), { likes: 0, comments: 0, views: 0 });
});

test('newsSince : un j\'aime retiré ne donne jamais un chiffre négatif', () => {
  const seen = seenOf({ a: { instagram: s(5, 2, 30) } });
  assert.deepEqual(newsSince({ a: { instagram: s(4, 2, 30) } }, seen), { likes: 0, comments: 0, views: 0 });
});

test('seenOf ignore les posts sans aucun chiffre', () => {
  assert.deepEqual(seenOf({ a: { facebook: s(null, null, null) } }), {});
});

test('viewsTrend : seulement une hausse réelle', () => {
  assert.equal(viewsTrend(412, 349), '+18\u00a0%');
  assert.equal(viewsTrend(300, 349), null);
  assert.equal(viewsTrend(300, 0), null);
  assert.equal(viewsTrend(null, 100), null);
});
