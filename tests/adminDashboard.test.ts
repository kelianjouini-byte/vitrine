import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDashboard, isAdmin, parisMonthStart, DEFAULT_ADMIN_IDS } from '../supabase/functions/_shared/adminDashboard.ts';

const now = new Date('2026-12-17T12:00:00Z');
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const plans = [
  { id: 'monthly', name: 'Mensuel', monthly_price_cents: 3900, extra_shop_price_cents: 1900, active: true, limits: {} },
  { id: 'annual', name: 'Annuel', monthly_price_cents: 2900, extra_shop_price_cents: 1500, active: true, limits: {} },
  { id: 'founder', name: 'Fondateur', monthly_price_cents: 2900, extra_shop_price_cents: 1500, places: 15, active: true, limits: {} },
  { id: 'team', name: 'Vitrine Équipe', monthly_price_cents: 6900, extra_shop_price_cents: 1900, active: true, limits: { ai_generations_per_month: 600 } },
];
const shop = (id: string, created: string, extra: Record<string, unknown> = {}) => ({
  id, owner_id: `u-${id}`, main_business_id: null, owner_first_name: 'Jo', business_name: id, business_type: 'boulangerie', city: 'Aix', created_at: created, ...extra,
});

function sample() {
  return buildDashboard({
    now, monthStart: parisMonthStart(now), plans,
    businesses: [
      shop('fondateur', daysAgo(40)),
      shop('equipe', daysAgo(30), { employee_count: '11+' }),
      { ...shop('equipe-2', daysAgo(20)), owner_id: null, main_business_id: 'equipe' },
      shop('essai-fin', daysAgo(13)),
      shop('essai-neuf', daysAgo(1)),
      shop('fini', daysAgo(30)),
      shop('echec', daysAgo(50)),
      shop('offert', daysAgo(60)),
    ],
    subscriptions: [
      { business_id: 'fondateur', plan: 'founder', status: 'active', stripe_subscription_id: 's1', founder_number: 1 },
      { business_id: 'equipe', plan: 'team', status: 'active', stripe_subscription_id: 's2' },
      { business_id: 'echec', plan: 'monthly', status: 'past_due', stripe_subscription_id: 's3' },
      { business_id: 'offert', plan: 'monthly', status: 'free', stripe_subscription_id: null },
    ],
    teamMembers: [
      { company_id: 'equipe', role: 'employe' }, { company_id: 'equipe', role: 'employe' }, { company_id: 'equipe', role: 'patron' },
    ],
    socialAccounts: [
      { business_id: 'fondateur', platform: 'instagram', connection_status: 'connected' },
      { business_id: 'fondateur', platform: 'facebook', connection_status: 'expired' },
    ],
    posts: [
      { business_id: 'fondateur', published_at: daysAgo(2) },
      { business_id: 'equipe-2', published_at: daysAgo(3) },
      { business_id: 'echec', published_at: daysAgo(30) },
    ],
    aiTexts: [{ business_id: 'equipe' }, { business_id: 'equipe' }, { business_id: 'equipe-2' }],
    emails: { 'u-fondateur': 'a@b.fr' },
  });
}

test('chiffres du haut : payants, argent du mois, essais, places fondateur, comptes offerts à part', () => {
  const d = sample();
  assert.equal(d.kpis.payingClients, 3); // fondateur, équipe, paiement échoué
  assert.equal(d.kpis.mrrCents, 2900 + 6900 + 1900 + 3900);
  assert.equal(d.kpis.trials, 2);
  assert.equal(d.kpis.expiredTrials, 1);
  assert.equal(d.kpis.founderLeft, 14);
  assert.equal(d.kpis.freeAccounts, 1);
  assert.equal(d.kpis.totalShops, 7);
});

test('une ligne par entreprise, avec ses boutiques, son équipe et ses textes IA', () => {
  const d = sample();
  const eq = d.companies.find((c) => c.id === 'equipe')!;
  assert.equal(eq.offer, 'equipe');
  assert.equal(eq.shopCount, 2);
  assert.equal(eq.employees, 2);
  assert.equal(eq.teamAccounts, 3);
  assert.equal(eq.declaredTeam, '11+');
  assert.equal(eq.shops[0].aiCap, 600); // boutique principale Équipe
  assert.equal(eq.shops[1].aiCap, 150); // boutique en plus
  assert.equal(eq.aiTexts, 3);
  const f = d.companies.find((c) => c.id === 'fondateur')!;
  assert.equal(f.instagram, true);
  assert.equal(f.facebook, false); // connexion expirée
  assert.equal(f.email, 'a@b.fr');
  assert.equal(d.companies.find((c) => c.id === 'offert')!.shops[0].aiCap, null);
});

test('alertes : paiement échoué, essai qui finit, boutique qui ne publie plus', () => {
  const d = sample();
  const kinds = d.alerts.map((a) => `${a.kind}:${a.companyId}`);
  assert.equal(d.alerts[0].kind, 'paiement_echoue');
  assert.ok(kinds.includes('fin_essai:essai-fin'));
  assert.ok(!kinds.includes('fin_essai:essai-neuf'));
  assert.ok(kinds.includes('ne_poste_plus:echec'));
  assert.ok(!kinds.includes('ne_poste_plus:fondateur'));
  assert.ok(!kinds.some((k) => k.endsWith(':offert')));
});

test('début du mois à minuit heure de Paris', () => {
  assert.equal(parisMonthStart(now).toISOString(), '2026-11-30T23:00:00.000Z');
  assert.equal(parisMonthStart(new Date('2026-07-10T08:00:00Z')).toISOString(), '2026-06-30T22:00:00.000Z');
});

test('seul le compte de Kelian ouvre le tableau de bord', () => {
  assert.equal(isAdmin(DEFAULT_ADMIN_IDS[0], undefined), true);
  assert.equal(isAdmin('quelqu-un', undefined), false);
  assert.equal(isAdmin(null, undefined), false);
  assert.equal(isAdmin('x', 'a, x'), true);
  assert.equal(isAdmin(DEFAULT_ADMIN_IDS[0], 'a'), false);
});

test('coût de l\'IA par client : par boutique, recherche d\'inscription comptée pour la boutique principale, ce qu\'il reste', () => {
  const base = sample();
  const d = buildDashboard({
    now, monthStart: parisMonthStart(now), plans, emails: {},
    businesses: [shop('equipe', daysAgo(30)), { ...shop('equipe-2', daysAgo(20)), owner_id: null, main_business_id: 'equipe' }, shop('essai', daysAgo(2))],
    subscriptions: [{ business_id: 'equipe', plan: 'team', status: 'active', stripe_subscription_id: 's2' }],
    teamMembers: [], socialAccounts: [], posts: [], aiTexts: [],
    usdToEur: 0.9, aiPaid: true,
    aiUsage: [
      { business_id: 'equipe', user_id: 'u-equipe', cost_usd: '1.00', billed: true },
      { business_id: 'equipe-2', user_id: 'u-equipe', cost_usd: 0.5, billed: false },
      { business_id: null, user_id: 'u-equipe', cost_usd: 0.1, billed: true },
      { business_id: null, user_id: 'inconnu', cost_usd: 9, billed: true },
      { business_id: 'essai', user_id: 'u-essai', cost_usd: 0.2, billed: true },
    ],
  });
  const eq = d.companies.find((c) => c.id === 'equipe')!;
  assert.ok(Math.abs(eq.aiCostEur - 1.6 * 0.9) < 1e-9);
  assert.ok(Math.abs(eq.aiBilledEur - 1.1 * 0.9) < 1e-9);
  assert.equal(eq.aiCalls, 3);
  assert.ok(Math.abs(eq.shops[1].aiCostEur - 0.45) < 1e-9);
  assert.ok(Math.abs(eq.marginEur! - (69 + 19 - 1.44)) < 1e-9);
  assert.equal(d.companies.find((c) => c.id === 'essai')!.marginEur, null);
  assert.ok(Math.abs(d.kpis.aiCostEur - 1.8 * 0.9) < 1e-9);
  assert.ok(Math.abs(d.kpis.aiCostPerPayingEur! - 1.44) < 1e-9);
  assert.equal(d.kpis.aiPaid, true);
  // Sans données de coût : tout à 0, rien ne casse.
  assert.equal(base.kpis.aiCostEur, 0);
  assert.equal(base.kpis.aiCostPerPayingEur, 0);
});
