import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUTO_MAX_ATTEMPTS, autoAfterTry, autoDue, autoFailEmail, autoReason, autoTooLate, tooEarly } from '../supabase/functions/_shared/autoPublish.ts';
import { mergePosts, type RemotePost } from '../src/lib/sync.ts';
import { dayKey, readyReminder, scheduleSlots, scheduledTime, slotsLeft } from '../src/lib/planning.ts';
import type { Post } from '../src/lib/types.ts';

const now = new Date('2026-12-27T11:02:00Z');

test("un post « tout seul » part quand son heure est arrivée, pas avant", () => {
  assert.equal(autoDue({ scheduled_at: '2026-12-27T11:00:00Z', updated_at: '2026-12-26T10:00:00Z', auto_attempts: 0 }, now), true);
  assert.equal(autoDue({ scheduled_at: '2026-12-27T11:05:00Z', updated_at: '2026-12-26T10:00:00Z', auto_attempts: 0 }, now), false);
});

test('après un premier essai raté, le serveur attend 10 minutes avant de réessayer', () => {
  assert.equal(autoDue({ scheduled_at: '2026-12-27T10:50:00Z', updated_at: '2026-12-27T10:55:00Z', auto_attempts: 1 }, now), false);
  assert.equal(autoDue({ scheduled_at: '2026-12-27T10:40:00Z', updated_at: '2026-12-27T10:50:00Z', auto_attempts: 1 }, now), true);
});

test("un post en retard de plus de 6 h ne part plus tout seul (il ne serait plus d'actualité)", () => {
  assert.equal(autoTooLate({ scheduled_at: '2026-12-27T04:00:00Z' }, now), true);
  assert.equal(autoTooLate({ scheduled_at: '2026-12-27T09:00:00Z' }, now), false);
});

test("publié : c'est fini, sans e-mail", () => {
  const r = autoAfterTry('published', 0, '');
  assert.equal(r.tellMerchant, false);
  assert.equal(r.update.auto_error, null);
  assert.equal(r.update.status, undefined);
});

test('raté au 1er essai : il reste programmé, « tout seul », pour un réessai', () => {
  const r = autoAfterTry('failed', 0, 'Votre compte doit être reconnecté.');
  assert.equal(r.update.status, 'scheduled');
  assert.equal(r.update.auto_publish, undefined);
  assert.equal(r.tellMerchant, false);
});

test('raté au 2e essai : il reste dans le planning, « tout seul » coupé, avec la raison, et un e-mail', () => {
  const r = autoAfterTry('failed', AUTO_MAX_ATTEMPTS - 1, 'Votre compte doit être reconnecté.');
  assert.equal(r.update.status, 'scheduled');
  assert.equal(r.update.auto_publish, false);
  assert.equal(r.update.auto_error, 'Votre compte doit être reconnecté.');
  assert.equal(r.tellMerchant, true);
});

test('parti sur un seul réseau au 2e essai : il reste « publié en partie » (jamais de faux « publié »)', () => {
  const r = autoAfterTry('partially_published', AUTO_MAX_ATTEMPTS - 1, 'Facebook : en panne.');
  assert.equal(r.update.status, undefined);
  assert.equal(r.update.auto_publish, false);
  assert.equal(r.tellMerchant, true);
});

test('la raison est dite en clair, réseau par réseau quand elles diffèrent', () => {
  assert.equal(autoReason([
    { platform: 'instagram', status: 'failed', error: 'Votre compte doit être reconnecté.' },
    { platform: 'facebook', status: 'failed', error: 'Votre compte doit être reconnecté.' },
  ]), 'Votre compte doit être reconnecté.');
  assert.equal(autoReason([
    { platform: 'instagram', status: 'published' },
    { platform: 'facebook', status: 'failed', error: 'La photo est introuvable.' },
  ]), 'Facebook : La photo est introuvable.');
});

test("l'e-mail d'échec est simple et n'injecte pas de HTML", () => {
  const m = autoFailEmail('Thomas', 'le samedi 27 décembre à 12 h', '<b>x</b>', false);
  assert.match(m.subject, /pas parti/);
  assert.ok(m.html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(m.text.includes('Bonjour Thomas'));
});

test("les heures proposées : le matin (l'heure des rappels), midi, le soir", () => {
  assert.deepEqual(scheduleSlots(10).map((s) => s.hour), [10, 12, 18]);
  assert.deepEqual(scheduleSlots(14).map((s) => s.hour), [9, 12, 18]);
});

const post = (o: Partial<Post> = {}): Post => ({
  id: 'p1', kind: 'post', imageUri: '', caption: 'x', hashtags: [], platforms: ['instagram', 'facebook'], status: 'scheduled',
  createdAt: '2026-12-26T10:00:00Z', publications: [], ...o,
});

test('rappel « tout seul » : un petit mot avant, rien à faire', () => {
  const at = scheduledTime('2026-12-28', 12, new Date('2026-12-26T10:00:00')).toISOString();
  const r = readyReminder(post({ scheduledFor: at, autoPublish: true }), '2026-12-28', 10, new Date('2026-12-26T10:00:00'));
  assert.ok(r);
  assert.equal(r!.title, 'Votre post part tout seul à 12 h');
  assert.equal(r!.date.getHours(), 10);
});

test('rappel « moi-même » : à l\'heure choisie, « appuyez sur Publier »', () => {
  const at = scheduledTime('2026-12-28', 18, new Date('2026-12-26T10:00:00')).toISOString();
  const r = readyReminder(post({ scheduledFor: at }), '2026-12-28', 10, new Date('2026-12-26T10:00:00'));
  assert.equal(r!.title, 'Votre post du jour est prêt');
  assert.equal(r!.date.getHours(), 18);
});

const remote = (o: Partial<RemotePost> = {}): RemotePost => ({
  id: 'p1', status: 'scheduled', kind: 'post', media_type: 'photo', instagram_caption: 'x', hashtags: [], image_urls: ['a.jpg'],
  created_at: '2026-12-26T10:00:00Z', published_at: null, scheduled_at: '2026-12-28T11:00:00Z', platforms: ['instagram'],
  review_state: 'approved', by_me: true, publications: [], auto_publish: true, auto_error: null, ...o,
});

test('le choix « tout seul » suit sur tous les téléphones, et la raison d\'un échec aussi', () => {
  const mine = post({ plannedOnServer: true, scheduledFor: '2026-12-28T11:00:00Z' });
  assert.equal(mergePosts([mine], [remote()])[0].autoPublish, true);
  const failed = mergePosts([{ ...mine, autoPublish: true }], [remote({ auto_publish: false, auto_error: 'Votre compte doit être reconnecté.' })])[0];
  assert.equal(failed.status, 'scheduled');
  assert.equal(failed.autoPublish, false);
  assert.equal(failed.autoError, 'Votre compte doit être reconnecté.');
});

test("parti tout seul pendant que l'appli était fermée : il passe dans « Mes posts »", () => {
  const mine = post({ plannedOnServer: true, autoPublish: true, scheduledFor: '2026-12-28T11:00:00Z' });
  const out = mergePosts([mine], [remote({ status: 'published', published_at: '2026-12-28T11:03:00Z', publications: [
    { platform: 'instagram', status: 'published', platform_post_url: 'https://instagram.com/p/x', error_message: null, published_at: '2026-12-28T11:03:00Z' },
  ] })])[0];
  assert.equal(out.status, 'published');
  assert.equal(out.publications[0].url, 'https://instagram.com/p/x');
});

test('un échec vu en route (le serveur va réessayer) ne reste pas affiché', () => {
  const mine = post({ plannedOnServer: true, autoPublish: true, status: 'failed', scheduledFor: '2026-12-28T11:00:00Z' });
  assert.equal(mergePosts([mine], [remote()])[0].status, 'scheduled');
});

test("programmer aujourd'hui : seules les heures pas encore passées", () => {
  const slots = scheduleSlots(10);
  const at = (h: number, m = 0) => new Date(2026, 11, 29, h, m);
  const today = dayKey(at(8));
  assert.deepEqual(slotsLeft(slots, today, at(8)).map((s) => s.hour), [10, 12, 18]);
  assert.deepEqual(slotsLeft(slots, today, at(10, 30)).map((s) => s.hour), [12, 18]);
  assert.deepEqual(slotsLeft(slots, today, at(11, 55)).map((s) => s.hour), [18]);
  assert.deepEqual(slotsLeft(slots, today, at(17, 55)).map((s) => s.hour), []);
  assert.deepEqual(slotsLeft(slots, dayKey(new Date(2026, 11, 30)), at(20)).map((s) => s.hour), [10, 12, 18]);
});

test('un post programmé ne part pas en avance sans « Oui, maintenant »', () => {
  const at = new Date('2026-12-29T16:16:56Z');
  assert.equal(tooEarly({ status: 'scheduled', scheduled_at: '2026-12-29T17:00:00Z' }, at), true);
  assert.equal(tooEarly({ status: 'scheduled', scheduled_at: '2026-12-29T16:17:30Z' }, at), false);
  assert.equal(tooEarly({ status: 'draft', scheduled_at: '2026-12-29T17:00:00Z' }, at), false);
  assert.equal(tooEarly({ status: 'scheduled', scheduled_at: null }, at), false);
  assert.equal(tooEarly(null, at), false);
});
