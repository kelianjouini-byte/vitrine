import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publishedSince, publishWithoutDuplicate, sameCaptionRecently, type PublishSteps } from '../supabase/functions/_shared/igPublish.ts';

class Meta extends Error { code: number; constructor(code: number) { super(`meta ${code}`); this.code = code; } }

/** Faux Instagram : `answers` = réponses successives de media_publish, `statuses` = status_code du conteneur. */
function fake(answers: (string | number)[], statuses: (string | undefined)[], found: string | null = null) {
  const calls = { publish: 0, status: 0 };
  const steps: PublishSteps = {
    publish: async () => {
      const a = answers[calls.publish++];
      if (typeof a === 'number') throw new Meta(a);
      return { id: a };
    },
    codeOf: (e) => (e instanceof Meta ? e.code : undefined),
    status: async () => statuses[calls.status++],
    findPublished: async () => found,
    fail: (what) => new Error(what),
    sleep: async () => {},
  };
  return { steps, calls };
}

test('Instagram « pas encore prêt » (9007) : nouvel essai avec le même conteneur, et ça passe', async () => {
  const { steps, calls } = fake([9007, 'ig_1'], ['FINISHED']);
  assert.deepEqual(await publishWithoutDuplicate(steps), { id: 'ig_1' });
  assert.equal(calls.publish, 2);
});

test('9007 mais Instagram l\'a quand même mis en ligne : on le retrouve, on ne republie pas', async () => {
  const { steps, calls } = fake([9007], ['PUBLISHED'], 'ig_deja');
  assert.deepEqual(await publishWithoutDuplicate(steps), { id: 'ig_deja' });
  assert.equal(calls.publish, 1);
});

test('une autre erreur au premier essai (ex. permission) : pas de nouvel essai', async () => {
  const { steps, calls } = fake([10], []);
  await assert.rejects(publishWithoutDuplicate(steps), /meta 10/);
  assert.equal(calls.publish, 1);
});

test('toujours 9007 : on s\'arrête après le nombre d\'essais prévu', async () => {
  const { steps, calls } = fake([9007, 9007, 9007], ['IN_PROGRESS', 'IN_PROGRESS', 'IN_PROGRESS']);
  await assert.rejects(publishWithoutDuplicate({ ...steps, tries: 3 }), /meta 9007/);
  assert.equal(calls.publish, 3);
});

test('conteneur refusé par Instagram : erreur claire, pas de nouvel essai', async () => {
  const { steps, calls } = fake([9007], ['ERROR']);
  await assert.rejects(publishWithoutDuplicate(steps), /rejected/);
  assert.equal(calls.publish, 1);
});

test('au 2e essai une autre erreur, mais le conteneur est en ligne : on le retrouve', async () => {
  const { steps } = fake([9007, 2], ['FINISHED', 'PUBLISHED'], 'ig_2');
  assert.deepEqual(await publishWithoutDuplicate(steps), { id: 'ig_2' });
});

test('publication retrouvée seulement si elle est plus récente que l\'envoi', () => {
  const since = Date.parse('2026-12-29T15:39:15Z');
  assert.equal(publishedSince([{ id: 'vieux', timestamp: '2026-12-28T10:00:00+0000' }], since), null);
  assert.equal(publishedSince([{ id: 'neuf', timestamp: '2026-12-29T15:39:20+0000' }, { id: 'vieux', timestamp: '2026-12-28T10:00:00+0000' }], since), 'neuf');
});

test('avant de renvoyer : même légende en ligne depuis moins de 24 h = déjà publié', () => {
  const now = Date.parse('2026-12-29T16:00:00Z');
  const items = [{ id: 'a', caption: 'Bonjour  Aix !\n\n#aix', timestamp: '2026-12-29T15:39:21+0000', permalink: 'https://instagram.com/p/a' }];
  assert.deepEqual(sameCaptionRecently(items, 'Bonjour Aix ! #aix', now), { id: 'a', url: 'https://instagram.com/p/a' });
  assert.equal(sameCaptionRecently(items, 'Autre texte', now), null);
  assert.equal(sameCaptionRecently(items, 'Bonjour Aix ! #aix', now + 25 * 3_600_000), null);
});
