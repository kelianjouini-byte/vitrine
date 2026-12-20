import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergePosts, type RemotePost } from '../src/lib/sync.ts';
import { scheduledTime } from '../src/lib/planning.ts';

const scheduled = (o: Partial<RemotePost> = {}): RemotePost => ({
  id: 'e1', status: 'scheduled', kind: 'post', media_type: 'video', instagram_caption: 'Notre bûche', hashtags: ['#aix'],
  image_urls: ['u/cover.jpg'], created_at: '2026-12-20T10:00:00Z', published_at: null, scheduled_at: '2026-12-22T09:00:00Z',
  platforms: ['instagram', 'facebook'], review_state: 'approved', publications: [], imageUrl: 'https://signed/cover.jpg', ...o,
});

test("le post d'un employé programmé par le patron arrive dans le planning du patron", () => {
  const out = mergePosts([], [scheduled()], { patron: true });
  assert.equal(out.length, 1);
  assert.equal(out[0].status, 'scheduled');
  assert.equal(out[0].scheduledFor, '2026-12-22T09:00:00Z');
  assert.equal(out[0].reviewState, 'approved');
  assert.equal(out[0].mediaType, 'video');
  assert.deepEqual(out[0].platforms, ['instagram', 'facebook']);
});

test("un employé ne reçoit pas le post programmé dans son planning (c'est le patron qui publie)", () => {
  assert.equal(mergePosts([], [scheduled()], { patron: false }).length, 0);
  assert.equal(mergePosts([], [scheduled({ review_state: null })], { patron: true }).length, 0);
});

test('aujourd’hui, après l’heure du rappel, le post programmé est prêt tout de suite', () => {
  const now = new Date(2026, 11, 20, 17, 0);
  assert.equal(scheduledTime('2026-12-20', 10, now).getTime(), now.getTime());
  assert.equal(scheduledTime('2026-12-22', 10, now).getTime(), new Date(2026, 11, 22, 10, 0).getTime());
});
