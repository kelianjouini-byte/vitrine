import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AI_TEXTS_PER_MONTH, AI_TEXTS_TEAM, aiTextLimit, aiTexts, isOverLimit, limitMessage, parisMonthStart, parisNextMonthStart, resetLabel,
} from '../supabase/functions/_shared/aiQuota.ts';
import { canSwitchPlan, isPlanId } from '../supabase/functions/_shared/billing.ts';

test('150 textes par mois pendant l\'essai et avec Mensuel, Annuel, Fondateur', () => {
  assert.equal(aiTextLimit({ access: 'trial', isMainShop: true }), 150);
  for (const plan of ['monthly', 'annual', 'founder']) {
    assert.equal(aiTextLimit({ access: 'paid', plan, planLimit: 150, isMainShop: true }), 150);
  }
  assert.equal(AI_TEXTS_PER_MONTH, 150);
});

test('Vitrine Équipe : 600 textes, même si la table plans n\'est pas encore à jour', () => {
  assert.equal(aiTextLimit({ access: 'paid', plan: 'team', planLimit: 600, isMainShop: true }), 600);
  assert.equal(aiTextLimit({ access: 'paid', plan: 'team', planLimit: null, isMainShop: true }), AI_TEXTS_TEAM);
});

test('une boutique en plus garde 150 textes, même avec Vitrine Équipe', () => {
  assert.equal(aiTextLimit({ access: 'paid', plan: 'team', planLimit: 600, isMainShop: false }), 150);
});

test('accès offert par Kelian : pas de limite', () => {
  assert.equal(aiTextLimit({ access: 'free', isMainShop: true }), null);
  const t = aiTexts(900, null);
  assert.equal(t.left, null);
  assert.equal(isOverLimit(t), false);
});

test('le compteur dit combien il en reste, et bloque à la limite', () => {
  assert.deepEqual({ ...aiTexts(37, 150), resetsAt: '' }, { used: 37, limit: 150, left: 113, resetsAt: '' });
  assert.equal(isOverLimit(aiTexts(149, 150)), false);
  assert.equal(isOverLimit(aiTexts(150, 150)), true);
  assert.equal(aiTexts(170, 150).left, 0);
});

test('le mois commence à minuit, heure de Paris (hiver et été)', () => {
  // 17 décembre 2026 : Paris = UTC+1 -> le 1er décembre à minuit = 30 novembre 23 h UTC.
  assert.equal(parisMonthStart(new Date('2026-12-17T12:00:00Z')).toISOString(), '2026-11-30T23:00:00.000Z');
  assert.equal(parisNextMonthStart(new Date('2026-12-17T12:00:00Z')).toISOString(), '2026-12-31T23:00:00.000Z');
  // 31 décembre à 23 h 30 à Paris : on est encore en décembre.
  assert.equal(parisMonthStart(new Date('2026-12-31T22:30:00Z')).toISOString(), '2026-11-30T23:00:00.000Z');
  // 1er janvier à 0 h 30 à Paris : nouveau mois.
  assert.equal(parisMonthStart(new Date('2026-12-31T23:30:00Z')).toISOString(), '2026-12-31T23:00:00.000Z');
  // Juillet : Paris = UTC+2.
  assert.equal(parisMonthStart(new Date('2027-07-10T10:00:00Z')).toISOString(), '2027-06-30T22:00:00.000Z');
  // Mars (passage à l'heure d'été en cours de mois) : le 1er avril est en heure d'été.
  assert.equal(parisNextMonthStart(new Date('2027-03-05T10:00:00Z')).toISOString(), '2027-03-31T22:00:00.000Z');
});

test('le message de limite est simple et propose Vitrine Équipe (sauf si on l\'a déjà)', () => {
  const t = aiTexts(150, 150, new Date('2026-12-17T12:00:00Z'));
  assert.equal(resetLabel(t.resetsAt), 'le 1er janvier');
  const msg = limitMessage(t, false);
  assert.match(msg, /150 textes/);
  assert.match(msg, /écrire le texte vous-même/);
  assert.match(msg, /Vitrine Équipe donne 600 textes/);
  assert.doesNotMatch(limitMessage(aiTexts(600, 600), true), /Vitrine Équipe/);
});

test('Vitrine Équipe est une offre connue, et on peut y passer puis en revenir', () => {
  assert.equal(isPlanId('team'), true);
  assert.equal(canSwitchPlan('monthly', 'team'), true);
  assert.equal(canSwitchPlan('annual', 'team'), true);
  assert.equal(canSwitchPlan('founder', 'team'), true);
  assert.equal(canSwitchPlan('team', 'monthly'), true);
  assert.equal(canSwitchPlan('monthly', 'annual'), false);
  assert.equal(canSwitchPlan('team', 'founder'), false);
  assert.equal(canSwitchPlan(null, 'team'), false);
});
