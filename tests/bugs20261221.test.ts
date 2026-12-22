// Corrections de la chasse aux bugs du 21 décembre 2026.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergePosts, type RemotePost } from '../src/lib/sync.ts';
import { buildWeek, weekRhythm, weekStart } from '../src/lib/planning.ts';
import { arrondissement, fixLocalTags, normalizePost } from '../supabase/functions/_shared/post.ts';
import type { Business, Post } from '../src/lib/types.ts';

const planned = (o: Partial<RemotePost> = {}): RemotePost => ({
  id: 'p1', status: 'scheduled', kind: 'post', media_type: 'photo', instagram_caption: 'Nos pains', hashtags: ['#aubagne'],
  image_urls: ['me/a.jpg', 'me/b.jpg'], image_url: 'me/a.jpg', created_at: '2026-12-21T10:00:00Z', published_at: null,
  scheduled_at: '2026-12-24T08:00:00Z', platforms: ['instagram'], review_state: 'approved', by_me: true, publications: [],
  imageUrl: 'https://signed/a.jpg', ...o,
});

test('mon propre post programmé me suit sur un autre téléphone, avec ses photos du serveur', () => {
  const [p] = mergePosts([], [planned()], { patron: true });
  assert.equal(p.status, 'scheduled');
  assert.equal(p.reviewState, null, 'publié comme un post normal, pas par la validation');
  assert.deepEqual(p.imagePaths, ['me/a.jpg', 'me/b.jpg']);
  assert.equal(p.plannedOnServer, true);
  // Un employé qui publie seul retrouve aussi le sien.
  assert.equal(mergePosts([], [planned()], { patron: false }).length, 1);
});

test('un Reel programmé garde sa vidéo et son image', () => {
  const [p] = mergePosts([], [planned({ media_type: 'video', image_url: 'me/v.mp4', image_urls: ['me/c.jpg'] })], { patron: true });
  assert.equal(p.videoPath, 'me/v.mp4');
  assert.equal(p.coverPath, 'me/c.jpg');
});

test('retiré du planning sur un autre téléphone : retiré ici aussi (seulement s\'il était gardé sur le serveur)', () => {
  const local = mergePosts([], [planned()], { patron: true });
  const after = mergePosts(local, [planned({ status: 'awaiting_approval', scheduled_at: null })], { patron: true });
  assert.equal(after[0].status, 'draft');
  // Ancien post programmé seulement sur ce téléphone : on n'y touche pas.
  const old: Post = { ...local[0], plannedOnServer: undefined };
  assert.equal(mergePosts([old], [planned({ status: 'awaiting_approval', scheduled_at: null })], { patron: true })[0].status, 'scheduled');
});

test('boulangerie : une story le dimanche (son grand jour) ; fleuriste : repos le dimanche', () => {
  assert.equal(weekRhythm([], true)[6], 'story');
  assert.equal(weekRhythm([], false)[6], 'rest');
  const bakery: Business = { ownerFirstName: 'Martine', businessName: 'Au Pain', businessType: 'boulangerie', city: 'Aix', postalCode: '13100', tone: 'chaleureux' };
  const week = buildWeek(bakery, weekStart(new Date(2026, 11, 7)), {}, []);
  assert.equal(week[6].kind, 'story');
  assert.equal(week.filter((d) => d.kind === 'post').length, 3);
  assert.equal(week.filter((d) => d.kind === 'story').length, 2);
  // Dimanche coché fermé : on respecte.
  assert.equal(buildWeek({ ...bakery, closedDays: [6] }, weekStart(new Date(2026, 11, 7)), {}, [])[6].kind, 'rest');
});

test('arrondissement exact d\'après le code postal', () => {
  assert.deepEqual(arrondissement('13006'), { city: 'Marseille', n: 6 });
  assert.deepEqual(arrondissement('75011'), { city: 'Paris', n: 11 });
  assert.deepEqual(arrondissement('69003'), { city: 'Lyon', n: 3 });
  assert.equal(arrondissement('13100'), null);
});

test('hashtags : pas de faux arrondissement ni de code postal', () => {
  assert.deepEqual(fixLocalTags(['#Marseille', '#13e', '#Marseille13e', '#13006', '#marseille6e', '#boulangerie'], '13006'), ['#Marseille', '#marseille6e', '#boulangerie']);
  assert.deepEqual(fixLocalTags(['#Aubagne', '#13e'], '13400'), ['#Aubagne']);
});

test("texte avec un mot anglais ou qui commente la photo : refusé, l'IA réécrit", () => {
  const ok = (caption: string) => normalizePost(JSON.stringify({ instagram_caption: caption, hashtags: ['#aix'] }));
  assert.equal(ok('Venez nous render une petite visite.'), null);
  assert.equal(ok('Il manque quelque chose à cette photo : le pain.'), null);
  assert.ok(ok('Nos éclairs au chocolat vous attendent au comptoir. Passez nous voir.'));
});

test('hashtags : minuscules sauf la ville, pas deux fois le même quartier (22 déc. 2026)', async () => {
  const { normalizePost, fixLocalTags } = await import('../supabase/functions/_shared/post.ts');
  const out = normalizePost(JSON.stringify({ instagram_caption: 'Une belle monture dorée 👓 Venez l\'essayer ✨', hashtags: ['#Tours', '#indreEtloire', '#opticien'] }));
  assert.deepEqual(out?.hashtags, ['#Tours', '#indreetloire', '#opticien']);
  assert.deepEqual(fixLocalTags(['#Paris', '#paris11', '#paris11e', '#coiffure'], '75011'), ['#Paris', '#paris11', '#coiffure']);
});

test('pas de point juste après un emoji (22 déc. 2026)', async () => {
  const { frenchTypography } = await import('../supabase/functions/_shared/post.ts');
  assert.equal(frenchTypography('Une part 😉. Le fromage 🍕. On vous attend 🍽️.'), 'Une part 😉 Le fromage 🍕 On vous attend 🍽️');
  assert.equal(frenchTypography('Fin de phrase. Suite'), 'Fin de phrase. Suite');
});
