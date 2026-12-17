import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trialEmail, trialEmailDue } from '../supabase/functions/_shared/trialEmails.ts';

const created = '2026-11-01T10:00:00Z'; // fin de l'essai : 16 nov. 10 h UTC
const at = (iso: string) => new Date(iso);

test("rappel : seulement quand il reste 3 jours ou moins (et plus de 12 h)", () => {
  assert.equal(trialEmailDue(created, 'trial', at('2026-11-13T09:00:00Z')), null); // 3 j 1 h : trop tôt
  assert.equal(trialEmailDue(created, 'trial', at('2026-11-14T09:00:00Z')), 'reminder'); // 2 j 1 h : « dans 3 jours »
  assert.equal(trialEmailDue(created, 'trial', at('2026-11-15T09:00:00Z')), 'reminder'); // 25 h
  assert.equal(trialEmailDue(created, 'trial', at('2026-11-16T02:00:00Z')), null); // 8 h : l'autre e-mail arrive
});

test("essai terminé : les 3 premiers jours seulement, jamais pour un compte payé ou offert", () => {
  assert.equal(trialEmailDue(created, 'expired', at('2026-11-17T09:00:00Z')), 'ended');
  assert.equal(trialEmailDue(created, 'expired', at('2026-11-25T09:00:00Z')), null);
  assert.equal(trialEmailDue(created, 'paid', at('2026-11-13T09:00:00Z')), null);
  assert.equal(trialEmailDue(created, 'free', at('2026-11-17T09:00:00Z')), null);
});

const offers = [
  { id: 'monthly' as const, priceCents: 3900, extraShopCents: 1900, payUrl: 'https://vitrineappli.fr/payer/?l=m' },
  { id: 'annual' as const, priceCents: 2900, extraShopCents: 1500, payUrl: 'https://vitrineappli.fr/payer/?l=a' },
  { id: 'founder' as const, priceCents: 2900, extraShopCents: 1500, payUrl: 'https://vitrineappli.fr/payer/?l=f' },
];
const data = { firstName: 'Julie', businessName: 'Fleurs <de> Julie', businessCreatedAt: created, published: 4, views: 1250, founderLeft: 0, extraShops: 0, offers, appUrl: 'https://vitrineappli.fr/app/' };

test("e-mail de rappel : date, résultats, prix exacts, un bouton de paiement par offre, sans HTML injecté", () => {
  const m = trialEmail('reminder', data, at('2026-11-14T09:00:00Z'));
  assert.equal(m.subject, 'Votre essai Vitrine se termine dans 3 jours');
  assert.match(m.text, /se termine le lundi 16 novembre/);
  assert.match(m.text, /Rien ne sera prélevé avant le lundi 16 novembre/);
  assert.match(m.text, /4 publications, vues 1\s250 fois/);
  assert.match(m.text, /Mensuel : 39 € par mois/);
  assert.match(m.text, /Annuel : 29 € par mois/);
  assert.match(m.text, /Engagement d'un an/);
  assert.doesNotMatch(m.text, /fondateur :/i);
  assert.match(m.html, /Fleurs &lt;de&gt; Julie/);
  assert.match(m.html, /href="https:\/\/vitrineappli\.fr\/payer\/\?l=m"/);
  assert.match(m.html, /href="https:\/\/vitrineappli\.fr\/payer\/\?l=a"/);
  assert.doesNotMatch(m.html, /\?l=f/);
});

test("chaque e-mail rassure : Stripe, sans engagement, contact, mentions légales, aucun emoji", () => {
  for (const kind of ['reminder', 'ended'] as const) {
    const m = trialEmail(kind, { ...data, founderLeft: 3 }, at(kind === 'reminder' ? '2026-11-14T09:00:00Z' : '2026-11-17T09:00:00Z'));
    for (const out of [m.text, m.html]) {
      assert.match(out, /Stripe/);
      assert.match(out, /Sans engagement/);
      assert.match(out, /contact@vitrineappli\.fr/);
      assert.match(out, /SIREN 132 540 014/);
      assert.match(out, /TVA non applicable, art\. 293 B du CGI/);
      assert.match(out, /aucun prélèvement/);
      assert.doesNotMatch(out, /\p{Extended_Pictographic}/u);
    }
  }
});

test("e-mail de fin : publications gardées, offre fondateur en premier si des places restent, rien d'inventé sans publication", () => {
  const m = trialEmail('ended', { ...data, published: 0, views: 0, founderLeft: 1 }, at('2026-11-17T09:00:00Z'));
  assert.equal(m.subject, 'Votre essai Vitrine est terminé');
  assert.match(m.text, /réglages sont gardés/);
  assert.match(m.text, /Plus que 1 place\./);
  assert.match(m.text, /se débloque toute seule/);
  assert.ok(m.text.indexOf('Offre fondateur') < m.text.indexOf('Mensuel'));
  assert.match(m.html, /\?l=f/);
  assert.doesNotMatch(m.text, /Pendant votre essai/);
});

test("boutiques en plus : leur prix est annoncé", () => {
  const m = trialEmail('ended', { ...data, extraShops: 2 }, at('2026-11-17T09:00:00Z'));
  assert.match(m.text, /2 boutiques en plus : 19 € par mois avec Mensuel, 15 € avec les autres offres/);
});

test("Vitrine Équipe : proposée seulement aux grandes équipes, avec son propre bouton ; 150 textes annoncés à tous", () => {
  const withTeam = [...offers, { id: 'team' as const, priceCents: 6900, extraShopCents: 1900, payUrl: 'https://vitrineappli.fr/payer/?l=t' }];
  const small = trialEmail('reminder', { ...data, offers: withTeam }, at('2026-11-14T09:00:00Z'));
  assert.doesNotMatch(small.text, /Vitrine Équipe/);
  assert.match(small.text, /150 textes écrits par l'IA chaque mois/);
  const big = trialEmail('reminder', { ...data, offers: withTeam, bigTeam: true }, at('2026-11-14T09:00:00Z'));
  assert.match(big.text, /Une grande équipe \? Vitrine Équipe : 69 € par mois/);
  assert.match(big.text, /600 textes/);
  assert.match(big.html, /href="https:\/\/vitrineappli\.fr\/payer\/\?l=t"/);
});
