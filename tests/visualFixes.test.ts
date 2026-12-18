import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frenchTypography, normalizePost } from '../supabase/functions/_shared/post.ts';
import { eventsForYear, inDaysLabel, upcomingEvents } from '../src/lib/events.ts';
import { noteExample } from '../src/lib/trades.ts';

test("typographie française : espace avant « ! ? : » mais pas dans les heures ni les adresses", () => {
  assert.equal(frenchTypography('À commander avant le 22!'), 'À commander avant le 22\u202F!');
  assert.equal(frenchTypography('Horaires: ouvert'), 'Horaires\u00A0: ouvert');
  assert.equal(frenchTypography('Dès 8:30'), 'Dès 8:30');
  assert.equal(frenchTypography('https://vitrineappli.fr'), 'https://vitrineappli.fr');
  assert.equal(frenchTypography('Déjà prêt ?'), 'Déjà prêt\u202F?');
});

test("les hashtags anglais sont retirés, et 8 au maximum", () => {
  const out = normalizePost(JSON.stringify({ instagram_caption: 'Nos bûches sont prêtes!', hashtags: ['#AixenProvence', '#Christmas', 'bakery', '#buchedenoel', '#a1', '#a2', '#a3', '#a4', '#a5', '#a6', '#a7'] }))!;
  assert.ok(!out.hashtags.some((h) => /christmas|bakery/i.test(h)));
  assert.ok(out.hashtags.length <= 8);
  assert.equal(out.instagram_caption, 'Nos bûches sont prêtes\u202F!');
});

test('une boulangerie a la Saint-Valentin, les fêtes des mères et des pères', () => {
  const names = eventsForYear(2027).filter((e) => e.relevantFor === 'all' || e.relevantFor.includes('boulangerie')).map((e) => e.name);
  for (const n of ['Saint-Valentin', 'Fête des mères', 'Fête des pères', 'Fête des grands-mères']) assert.ok(names.includes(n), n);
});

test("la galette des rois reste « en ce moment » tout le mois de janvier", () => {
  const next = upcomingEvents('boulangerie', new Date(2027, 0, 5))[0];
  assert.equal(next.name, 'Épiphanie');
  assert.equal(inDaysLabel(-2), 'En ce moment');
  assert.equal(inDaysLabel(0), "Aujourd'hui");
});

test("l'exemple de texte dépend du métier (pas de pivoines chez la boulangère)", () => {
  assert.ok(!/pivoine/.test(noteExample('boulangerie')));
  assert.match(noteExample('fleuriste'), /pivoines/);
  assert.match(noteExample(null), /^Ex\. : /);
});
