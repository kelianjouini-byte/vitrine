/**
 * Tableau de bord privé de Kelian (page vitrineappli.fr/tableau-de-bord/) : règles sans dépendance,
 * testées avec node --test. La fonction admin-dashboard lit la base et passe les lignes brutes ici.
 *
 * Une « entreprise » = la boutique principale (celle qui paie) + ses boutiques ajoutées.
 * Les comptes offerts (status 'free' : Fleure de christelle, Bomarcher, compte de test Meta)
 * sont affichés à part et ne comptent ni dans les clients ni dans l'argent.
 */
import { companyMonthlyCents } from './team.ts';

const DAY = 86_400_000;
export const TRIAL_DAYS = 15;
/** Une boutique qui n'a rien publié depuis 14 jours (et qui a plus de 7 jours) est signalée. */
export const QUIET_DAYS = 14;
export const TRIAL_ALERT_DAYS = 3;
/** Plafond de textes IA par boutique et par mois (offre Vitrine Équipe : 600 pour la boutique principale). */
export const DEFAULT_AI_CAP = 150;
export const TEAM_AI_CAP = 600;
/** Taux de la Banque de France le 18 déc. 2026 : 1 € = 1,0704 $, soit 1 $ ≈ 0,93 €. Réglable par le secret USD_EUR. */
export const DEFAULT_USD_EUR = 0.93;

const LIVE = ['trialing', 'active', 'past_due', 'unpaid', 'paused'];

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export interface DashboardInput {
  now: Date;
  businesses: Row[];
  subscriptions: Row[];
  plans: Row[];
  teamMembers: Row[];
  socialAccounts: Row[];
  /** Posts publiés (published / partially_published) des 60 derniers jours au moins. */
  posts: Row[];
  /** Textes IA comptés ce mois-ci (une ligne par texte : { business_id }). */
  aiTexts: Row[];
  /**
   * Coût de l'IA ce mois-ci (table ai_usage) : { business_id, user_id, cost_usd, billed, tokens_in, tokens_out }.
   * Une ligne sans boutique (recherche faite à l'inscription) compte pour la boutique principale de ce compte.
   */
  aiUsage?: Row[];
  /** 1 dollar = X euros (secret USD_EUR, sinon DEFAULT_USD_EUR). */
  usdToEur?: number;
  /** true quand la facturation de l'IA est activée (secret AI_PAID=1). */
  aiPaid?: boolean;
  /** id du compte -> e-mail */
  emails: Record<string, string | null>;
  /** Début du mois en cours (heure de Paris). */
  monthStart: Date;
}

export type Offer = 'essai' | 'essai_termine' | 'offert' | 'fondateur' | 'mensuel' | 'annuel' | 'equipe' | 'autre';
export type PayState = 'essai' | 'carte_enregistree' | 'paye' | 'paiement_echoue' | 'resilie' | 'termine' | 'offert';

export interface ShopLine {
  id: string;
  name: string;
  trade: string;
  city: string;
  instagram: boolean;
  facebook: boolean;
  postsThisMonth: number;
  lastPostAt: string | null;
  aiTexts: number;
  aiCap: number | null;
  /** Coût de l'IA ce mois-ci, en euros (prix Google, même quand l'IA gratuite est utilisée). */
  aiCostEur: number;
}

export interface CompanyLine {
  id: string;
  name: string;
  ownerFirstName: string;
  email: string | null;
  /** Téléphone donné par le commerçant (facultatif). */
  phone: string | null;
  trade: string;
  city: string;
  createdAt: string;
  offer: Offer;
  offerName: string;
  payState: PayState;
  monthlyCents: number;
  trialEndsAt: string;
  /** Jours restants d'essai (négatif = terminé). */
  trialDaysLeft: number;
  founderNumber: number | null;
  cancelAtPeriodEnd: boolean;
  /** Taille d'équipe déclarée à l'inscription (seul, 2-5, 6-10, 11+). */
  declaredTeam: string | null;
  /** Comptes employés et patrons ajoutés dans l'appli (le créateur du compte n'est pas compté). */
  teamAccounts: number;
  employees: number;
  shopCount: number;
  shops: ShopLine[];
  instagram: boolean;
  facebook: boolean;
  postsThisMonth: number;
  lastPostAt: string | null;
  aiTexts: number;
  /** Coût de l'IA ce mois-ci pour toutes ses boutiques, en euros (prix Google). */
  aiCostEur: number;
  /** Part réellement payée (appels faits avec la facturation activée). */
  aiBilledEur: number;
  /** Nombre d'appels à l'IA ce mois-ci. */
  aiCalls: number;
  /** Ce qu'il paie par mois moins le coût de l'IA (null s'il ne paie pas). */
  marginEur: number | null;
  free: boolean;
}

export interface Alert {
  kind: 'fin_essai' | 'paiement_echoue' | 'ne_poste_plus' | 'resiliation';
  companyId: string;
  name: string;
  text: string;
}

export interface Dashboard {
  generatedAt: string;
  kpis: {
    payingClients: number;
    mrrCents: number;
    cardOnFile: number;
    trials: number;
    expiredTrials: number;
    founderPlaces: number;
    founderLeft: number;
    founderOpen: boolean;
    totalShops: number;
    postsThisMonth: number;
    freeAccounts: number;
    /** Coût de l'IA ce mois-ci, tous les comptes (offerts compris), en euros. */
    aiCostEur: number;
    aiBilledEur: number;
    aiCalls: number;
    /** Coût moyen de l'IA par client payant, en euros (null sans client payant). */
    aiCostPerPayingEur: number | null;
    aiPaid: boolean;
  };
  offers: Record<string, number>;
  companies: CompanyLine[];
  alerts: Alert[];
}

function offerOf(planId: string | null | undefined): Offer {
  switch (planId) {
    case 'founder': return 'fondateur';
    case 'monthly': return 'mensuel';
    case 'annual': return 'annuel';
    case 'team': return 'equipe';
    default: return 'autre';
  }
}

export function aiCapFor(planId: string | null | undefined, plans: Row[], isMainShop: boolean, free: boolean): number | null {
  if (free) return null;
  if (planId === 'team' && isMainShop) {
    const limit = Number(plans.find((p) => p.id === 'team')?.limits?.ai_generations_per_month);
    return Number.isFinite(limit) && limit > 0 ? limit : TEAM_AI_CAP;
  }
  const limit = Number(plans.find((p) => p.id === planId)?.limits?.ai_generations_per_month);
  return Number.isFinite(limit) && limit > 0 && planId !== 'team' ? limit : DEFAULT_AI_CAP;
}

function plural(n: number, one: string, many: string) {
  return `${n} ${n > 1 ? many : one}`;
}

export function buildDashboard(input: DashboardInput): Dashboard {
  const { now, plans } = input;
  const mains = input.businesses.filter((b) => !b.main_business_id);
  const subBy = new Map(input.subscriptions.map((s) => [s.business_id, s]));
  const planBy = new Map(plans.map((p) => [p.id, p]));
  const rate = input.usdToEur && input.usdToEur > 0 ? input.usdToEur : DEFAULT_USD_EUR;
  // Coût IA par boutique : les lignes sans boutique vont à la boutique principale du compte.
  const mainByOwner = new Map(mains.map((b) => [b.owner_id, b.id]));
  const aiBy = new Map<string, { usd: number; billedUsd: number; calls: number }>();
  for (const u of input.aiUsage ?? []) {
    const shopId = u.business_id ?? mainByOwner.get(u.user_id);
    if (!shopId) continue;
    const cur = aiBy.get(shopId) ?? { usd: 0, billedUsd: 0, calls: 0 };
    const usd = Number(u.cost_usd) || 0;
    cur.usd += usd;
    if (u.billed) cur.billedUsd += usd;
    cur.calls += 1;
    aiBy.set(shopId, cur);
  }
  const eur = (usd: number) => Math.round(usd * rate * 10_000) / 10_000;

  const shopLine = (b: Row, planId: string | null, isMain: boolean, free: boolean): ShopLine => {
    const social = input.socialAccounts.filter((a) => a.business_id === b.id && a.connection_status === 'connected');
    const posts = input.posts.filter((p) => p.business_id === b.id && p.published_at);
    const month = posts.filter((p) => new Date(p.published_at) >= input.monthStart);
    const last = posts.map((p) => p.published_at as string).sort().pop() ?? null;
    return {
      id: b.id,
      name: b.business_name,
      trade: b.business_type,
      city: b.city,
      instagram: social.some((a) => a.platform === 'instagram'),
      facebook: social.some((a) => a.platform === 'facebook'),
      postsThisMonth: month.length,
      lastPostAt: last,
      aiTexts: input.aiTexts.filter((t) => t.business_id === b.id).length,
      aiCap: aiCapFor(planId, plans, isMain, free),
      aiCostEur: eur(aiBy.get(b.id)?.usd ?? 0),
    };
  };

  const companies: CompanyLine[] = mains.map((b) => {
    const sub: Row | undefined = subBy.get(b.id);
    const free = sub?.status === 'free';
    const live = Boolean(sub?.stripe_subscription_id) && LIVE.includes(sub?.status);
    const s: Row = sub ?? {};
    const planId: string | null = live ? s.plan : null;
    const trialEnd = new Date(new Date(b.created_at).getTime() + TRIAL_DAYS * DAY);
    const trialDaysLeft = Math.ceil((trialEnd.getTime() - now.getTime()) / DAY);

    let offer: Offer;
    let payState: PayState;
    if (free) { offer = 'offert'; payState = 'offert'; }
    else if (live) {
      offer = offerOf(planId);
      payState = s.status === 'trialing' ? 'carte_enregistree'
        : s.status === 'past_due' || s.status === 'unpaid' ? 'paiement_echoue'
        : s.status === 'paused' ? 'resilie' : 'paye';
    } else if (sub?.stripe_subscription_id && sub.status === 'canceled') { offer = trialDaysLeft > 0 ? 'essai' : 'essai_termine'; payState = 'resilie'; }
    else if (trialDaysLeft > 0) { offer = 'essai'; payState = 'essai'; }
    else { offer = 'essai_termine'; payState = 'termine'; }

    const extra = input.businesses.filter((x) => x.main_business_id === b.id)
      .sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)));
    const shops = [shopLine(b, planId, true, free), ...extra.map((x) => shopLine(x, planId, false, free))];
    const team = input.teamMembers.filter((m) => m.company_id === b.id);
    const plan = planId ? planBy.get(planId) : null;
    const monthlyCents = live && plan ? companyMonthlyCents(plan.monthly_price_cents, plan.extra_shop_price_cents ?? 0, shops.length) : 0;
    const lastPostAt = shops.map((s) => s.lastPostAt).filter(Boolean).sort().pop() ?? null;

    return {
      id: b.id,
      name: b.business_name,
      ownerFirstName: b.owner_first_name,
      email: input.emails[b.owner_id] ?? null,
      phone: b.phone ?? null,
      trade: b.business_type,
      city: b.city,
      createdAt: b.created_at,
      offer,
      offerName: plan?.name ?? (offer === 'offert' ? 'Offert' : offer === 'essai' ? 'Essai gratuit' : 'Essai terminé'),
      payState,
      monthlyCents,
      trialEndsAt: trialEnd.toISOString(),
      trialDaysLeft,
      founderNumber: sub?.founder_number ?? null,
      cancelAtPeriodEnd: Boolean(sub?.cancel_at_period_end),
      declaredTeam: b.employee_count ?? null,
      teamAccounts: team.length,
      employees: team.filter((m) => m.role === 'employe').length,
      shopCount: shops.length,
      shops,
      instagram: shops.some((s) => s.instagram),
      facebook: shops.some((s) => s.facebook),
      postsThisMonth: shops.reduce((n, s) => n + s.postsThisMonth, 0),
      lastPostAt,
      aiTexts: shops.reduce((n, s) => n + s.aiTexts, 0),
      aiCostEur: eur(shops.reduce((n, s) => n + (aiBy.get(s.id)?.usd ?? 0), 0)),
      aiBilledEur: eur(shops.reduce((n, s) => n + (aiBy.get(s.id)?.billedUsd ?? 0), 0)),
      aiCalls: shops.reduce((n, s) => n + (aiBy.get(s.id)?.calls ?? 0), 0),
      marginEur: null,
      free,
    };
  });

  // Ordre : payants, cartes enregistrées, essais, puis le reste ; les plus récents d'abord.
  const rank: Record<PayState, number> = { paiement_echoue: 0, paye: 1, carte_enregistree: 2, essai: 3, resilie: 4, termine: 5, offert: 6 };
  companies.sort((a, b) => rank[a.payState] - rank[b.payState] || b.createdAt.localeCompare(a.createdAt));

  const alerts: Alert[] = [];
  for (const c of companies) {
    if (c.payState === 'paiement_echoue') {
      alerts.push({ kind: 'paiement_echoue', companyId: c.id, name: c.name, text: 'Le paiement a échoué. Stripe réessaie tout seul ; un petit appel peut aider.' });
    }
    if (c.payState === 'essai' && c.trialDaysLeft <= TRIAL_ALERT_DAYS) {
      alerts.push({ kind: 'fin_essai', companyId: c.id, name: c.name, text: c.trialDaysLeft <= 1 ? "L'essai gratuit se termine aujourd'hui ou demain, sans offre choisie." : `L'essai gratuit se termine dans ${c.trialDaysLeft} jours, sans offre choisie.` });
    }
    if (c.cancelAtPeriodEnd && (c.payState === 'paye' || c.payState === 'carte_enregistree')) {
      alerts.push({ kind: 'resiliation', companyId: c.id, name: c.name, text: "A demandé l'arrêt de son abonnement à la fin du mois." });
    }
    const ageDays = (now.getTime() - new Date(c.createdAt).getTime()) / DAY;
    const active = c.payState === 'paye' || c.payState === 'carte_enregistree' || c.payState === 'essai' || c.payState === 'paiement_echoue';
    if (active && ageDays > 7) {
      const quiet = c.lastPostAt ? Math.floor((now.getTime() - new Date(c.lastPostAt).getTime()) / DAY) : null;
      if (quiet === null) alerts.push({ kind: 'ne_poste_plus', companyId: c.id, name: c.name, text: ageDays > 60 ? 'Ne publie plus depuis plus de 2 mois.' : "N'a encore rien publié." });
      else if (quiet >= QUIET_DAYS) alerts.push({ kind: 'ne_poste_plus', companyId: c.id, name: c.name, text: `Ne publie plus depuis ${plural(quiet, 'jour', 'jours')}.` });
    }
  }
  const alertRank = { paiement_echoue: 0, fin_essai: 1, resiliation: 2, ne_poste_plus: 3 };
  alerts.sort((a, b) => alertRank[a.kind] - alertRank[b.kind]);

  const paying = companies.filter((c) => c.payState === 'paye' || c.payState === 'paiement_echoue');
  for (const c of companies) {
    if (c.monthlyCents > 0) c.marginEur = Math.round((c.monthlyCents / 100 - c.aiCostEur) * 100) / 100;
  }
  const aiCostEur = companies.reduce((n, c) => n + c.aiCostEur, 0);
  const founderPlan = planBy.get('founder');
  const founderTaken = companies.filter((c) => c.offer === 'fondateur').length;
  const founderPlaces = Number(founderPlan?.places ?? 0);
  const founderOpen = Boolean(founderPlan?.active) && founderPlaces > 0;
  const offers: Record<string, number> = {};
  for (const c of companies) offers[c.offer] = (offers[c.offer] ?? 0) + 1;

  return {
    generatedAt: now.toISOString(),
    kpis: {
      payingClients: paying.length,
      mrrCents: paying.reduce((n, c) => n + c.monthlyCents, 0),
      cardOnFile: companies.filter((c) => c.payState === 'carte_enregistree').length,
      trials: companies.filter((c) => c.payState === 'essai').length,
      expiredTrials: companies.filter((c) => c.payState === 'termine').length,
      founderPlaces,
      founderLeft: founderOpen ? Math.max(0, founderPlaces - founderTaken) : 0,
      founderOpen,
      totalShops: companies.filter((c) => !c.free).reduce((n, c) => n + c.shopCount, 0),
      postsThisMonth: companies.filter((c) => !c.free).reduce((n, c) => n + c.postsThisMonth, 0),
      freeAccounts: companies.filter((c) => c.free).length,
      aiCostEur: Math.round(aiCostEur * 10_000) / 10_000,
      aiBilledEur: Math.round(companies.reduce((n, c) => n + c.aiBilledEur, 0) * 10_000) / 10_000,
      aiCalls: companies.reduce((n, c) => n + c.aiCalls, 0),
      aiCostPerPayingEur: paying.length ? Math.round(paying.reduce((n, c) => n + c.aiCostEur, 0) / paying.length * 10_000) / 10_000 : null,
      aiPaid: Boolean(input.aiPaid),
    },
    offers,
    companies,
    alerts,
  };
}

/** Minuit le 1er du mois, heure de Paris, pour une date donnée. */
export function parisMonthStart(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).formatToParts(now);
  const y = Number(parts.find((p) => p.type === 'year')!.value);
  const m = Number(parts.find((p) => p.type === 'month')!.value);
  // Décalage de Paris ce jour-là (1 h en hiver, 2 h en été).
  const guess = new Date(Date.UTC(y, m - 1, 1));
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(guess));
  return new Date(guess.getTime() - h * 3_600_000);
}

/** Seuls ces comptes ouvrent le tableau de bord (Kelian). Réglable par le secret ADMIN_USER_IDS (ids séparés par des virgules). */
export const DEFAULT_ADMIN_IDS = ['760ce6fd-d0da-41c9-9b7b-9a97b6df2a0e'];

export function isAdmin(userId: string | null | undefined, configured: string | undefined): boolean {
  if (!userId) return false;
  const ids = configured ? configured.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ADMIN_IDS;
  return ids.includes(userId);
}
