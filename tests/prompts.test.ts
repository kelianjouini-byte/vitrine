import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPostSystemPrompt, countEmojis, DEFAULT_TONE, findAdWords, findUnstatedClaims, MAIN_PROMPT, TONE_PROMPTS, tooFewEmojis, toTone } from '../supabase/functions/_shared/prompts.ts';

/** Les 7 tons de l'appli (src/lib/types.ts, Tone). */
const TONES = ['premium', 'elegant', 'chaleureux', 'dynamique', 'humoristique', 'familial', 'traditionnel'].map((id) => ({ id }));

test('chaque ton de l\'appli a sa petite consigne', () => {
  for (const t of TONES) assert.ok(TONE_PROMPTS[t.id as keyof typeof TONE_PROMPTS], t.id);
  assert.equal(Object.keys(TONE_PROMPTS).length, TONES.length);
});

test('la consigne = principale + le ton choisi seulement + format JSON', () => {
  const p = buildPostSystemPrompt('elegant');
  assert.ok(p.startsWith(MAIN_PROMPT));
  assert.ok(p.includes('TON : ÉLÉGANT.'));
  assert.ok(!p.includes('TON : PREMIUM.'));
  assert.ok(p.includes('JSON'));
});

test('ton inconnu ou absent = Chaleureux (choix de Kelian, 22 déc. 2026)', () => {
  assert.equal(DEFAULT_TONE, 'chaleureux');
  assert.equal(toTone(undefined), 'chaleureux');
  assert.equal(toTone('nimporte'), 'chaleureux');
  assert.equal(toTone('constructor'), 'chaleureux');
  assert.equal(toTone('familial'), 'familial');
  assert.equal(toTone('premium'), 'premium');
  assert.ok(buildPostSystemPrompt(null).includes('TON : CHALEUREUX.'));
});

test('l\'humour reste une seule touche légère', () => {
  assert.match(TONE_PROMPTS.humoristique, /UNE seule touche/);
  for (const t of ['premium', 'elegant', 'traditionnel'] as const) assert.match(TONE_PROMPTS[t], /Aucun humour/);
});

test('mots « pub » repérés', () => {
  assert.deepEqual(findAdWords('Découvrez nos sublimes bouquets ! N\'attendez plus.'), ['découvrez', 'sublimes', "n'attendez plus"]);
  assert.deepEqual(findAdWords('Une pépite incontournable, lien en bio'), ['pépite', 'incontournable', 'lien en bio']);
  assert.deepEqual(findAdWords('Un rose poudré, des pétales qui s\'ouvrent lentement. Venez les voir de près.'), []);
  // « découvrir » au milieu d'une phrase reste permis
  assert.deepEqual(findAdWords('Un vin à découvrir sur place.'), []);
});

test('« sublimer » et ses variantes sont repérés', () => {
  assert.deepEqual(findAdWords('Le geste artisanal pour sublimer chaque bouchée.'), ['sublimer']);
  assert.deepEqual(findAdWords('Une tarte sublimée par les fruits.'), ['sublimée']);
});

test('chaque ton demande 2 à 4 emojis (Kelian, 22 déc. 2026)', () => {
  for (const [id, p] of Object.entries(TONE_PROMPTS)) {
    assert.doesNotMatch(p, /0 à 1 emoji|1 à 2 emojis/, id);
    assert.match(p, /[234] (à 4 )?emojis/, id);
  }
  assert.match(MAIN_PROMPT, /TOUJOURS entre 2 et 4/);
});

test('l\'invitation à venir varie et s\'adapte au métier', () => {
  assert.match(MAIN_PROMPT, /Venez goûter/);
  assert.match(MAIN_PROMPT, /N'hésitez pas à passer/);
  assert.match(MAIN_PROMPT, /jamais « en boutique » pour un lieu où l'on s'installe/);
  assert.doesNotMatch(MAIN_PROMPT, /Poussez la porte, on vous conseille avec plaisir/);
});

test('emojis comptés', () => {
  assert.equal(countEmojis('Nos croissants 🥐 sont prêts. On vous attend ☀️'), 2);
  assert.equal(countEmojis('Un bon bain 🧔🏻‍♂️'), 1);
  assert.equal(tooFewEmojis('Une seule 🥖 ici.'), true);
  assert.equal(tooFewEmojis('Deux 🥖 ici 🌾'), false);
  assert.equal(tooFewEmojis('Aucun emoji.'), true);
});

test('rien d\'inventé : AOP, pur beurre, local... seulement si le commerçant l\'a dit (Kelian, 22 déc. 2026)', () => {
  assert.deepEqual(findUnstatedClaims('Nos croissants au beurre AOP 🥐', 'Croissants, pains au chocolat'), ['AOP']);
  assert.deepEqual(findUnstatedClaims('Nos croissants au beurre AOP 🥐', 'Croissants au beurre AOP'), []);
  assert.deepEqual(findUnstatedClaims('Une pâte pur beurre et des fruits soigneusement sélectionnés', 'Tartes de saison'), ['pur beurre', 'sélectionné']);
  assert.deepEqual(findUnstatedClaims('Le bœuf vient de la région', 'Viande de la région'), []);
  assert.deepEqual(findUnstatedClaims('Nos farines locales', 'Producteurs locaux'), []);
  assert.deepEqual(findUnstatedClaims('#fromagefermier #faitmaison', 'Reblochon'), ['fait maison', 'fermier']);
  assert.deepEqual(findUnstatedClaims('Une table vous attend', ''), []);
  assert.deepEqual(findUnstatedClaims('Le mobilier ne bouge pas', ''), []);
});
