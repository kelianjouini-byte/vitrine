/**
 * Offres Vitrine, côté appli (affichage). Le montant réellement prélevé vient du serveur (table plans).
 * Décision de Kelian (5 nov. 2026) : 15 jours offerts (sans carte), puis Mensuel 39 € ou Annuel 29 € par mois (engagement 1 an, payé chaque mois).
 */
import type { Access, FounderOffer, PlanId } from '../../supabase/functions/_shared/billing';
import type { AiTexts } from '../../supabase/functions/_shared/aiQuota';

export type { Access, AiTexts, FounderOffer, PlanId };
export { AI_TEXTS_PER_MONTH, AI_TEXTS_TEAM, isOverLimit, resetLabel } from '../../supabase/functions/_shared/aiQuota';
import { AI_TEXTS_PER_MONTH, AI_TEXTS_TEAM } from '../../supabase/functions/_shared/aiQuota';
export { TRIAL_DAYS } from '../../supabase/functions/_shared/billing';
export { TRIAL_REPORT_DAYS_BEFORE, trialReminders, trialSummary, type TrialSummary } from './report';
/** Même règle que le serveur (« abonnement en cours »). */
export { isLive as isLiveStatus } from '../../supabase/functions/_shared/billing';
import { isLive as isLiveStatus } from '../../supabase/functions/_shared/billing';

export interface Offer {
  id: PlanId;
  name: string;
  priceCents: number;
  commitmentMonths: number;
  /** Prix d'une boutique en plus (19 € en mensuel, 15 € en annuel). */
  extraShopCents: number;
  /** Textes écrits par l'IA chaque mois (150, ou 600 avec Vitrine Équipe). */
  aiTexts: number;
}

export const OFFERS: Offer[] = [
  { id: 'monthly', name: 'Mensuel', priceCents: 3900, commitmentMonths: 0, extraShopCents: 1900, aiTexts: AI_TEXTS_PER_MONTH },
  { id: 'annual', name: 'Annuel', priceCents: 2900, commitmentMonths: 12, extraShopCents: 1500, aiTexts: AI_TEXTS_PER_MONTH },
  // Offre fondateur (12 nov. 2026) : 29 € sans engagement, réservée aux premières boutiques. Affichée seulement s'il reste des places.
  { id: 'founder', name: 'Fondateur', priceCents: 2900, commitmentMonths: 0, extraShopCents: 1500, aiTexts: AI_TEXTS_PER_MONTH },
  // Vitrine Équipe (17 déc. 2026) : une boutique avec une grande équipe, 600 textes par mois, sans engagement.
  { id: 'team', name: 'Vitrine Équipe', priceCents: 6900, commitmentMonths: 0, extraShopCents: 1900, aiTexts: AI_TEXTS_TEAM },
];

/** Nom affiché d'une offre : « Offre fondateur », « Mensuel », « Annuel », « Vitrine Équipe ». */
export function offerTitle(o: Offer): string {
  return o.id === 'founder' ? 'Offre fondateur' : o.name;
}

/** Texte du bouton : « Choisir l'offre fondateur », « Choisir l'offre Mensuel », « Choisir Vitrine Équipe ». */
export function chooseLabel(o: Offer): string {
  if (o.id === 'founder') return "Choisir l'offre fondateur";
  if (o.id === 'team') return `Choisir ${o.name}`;
  return `Choisir l'offre ${o.name}`;
}

/**
 * Offres à proposer au commerçant. Tant qu'il peut prendre l'offre fondateur, on montre seulement
 * Fondateur et Mensuel (l'Annuel serait au même prix, mais avec engagement). Sinon Mensuel et Annuel.
 */
export function offersToShow(offers: Offer[], founder: FounderOffer | null | undefined): Offer[] {
  const ids: PlanId[] = founder?.eligible ? ['founder', 'monthly'] : ['monthly', 'annual'];
  return ids.map((id) => offers.find((o) => o.id === id)!).filter(Boolean);
}

/** Vitrine Équipe, proposée à part (« Une grande équipe ? »), si le serveur la propose. */
export function teamOffer(offers: Offer[]): Offer | null {
  return offers.find((o) => o.id === 'team') ?? null;
}

/** Taille d'équipe déclarée à l'inscription : 6 personnes ou plus = Vitrine Équipe mise en avant. */
export function isBigTeam(employeeCount: string | null | undefined): boolean {
  return employeeCount === '6-10' || employeeCount === '11+';
}

/** Phrase du compteur : « Plus que 9 places », « Plus qu'une place ». */
export function placesLeftText(left: number): string {
  return left === 1 ? "Plus qu'une place" : `Plus que ${left} places`;
}

export interface BillingStatus {
  /** false : le paiement en ligne n'est pas encore activé sur le serveur. */
  configured: boolean;
  /** Essai en cours, payé, offert, ou essai terminé. */
  access: Access;
  trialStartedAt: string;
  trialEndsAt: string;
  plans: {
    id: PlanId; name: string; monthly_price_cents: number; commitment_months: number; extra_shop_price_cents?: number;
    active?: boolean; limits?: { ai_generations_per_month?: number } | null;
  }[];
  /** Textes écrits par l'IA ce mois-ci pour la boutique ouverte (absent sur un ancien serveur). */
  aiTexts?: AiTexts | null;
  /** Boutiques de l'entreprise (la principale en premier). Vide pour un employé. */
  shops?: { id: string; name: string }[];
  /** Total par mois de l'abonnement en cours (1re boutique + boutiques en plus). */
  monthlyTotalCents?: number | null;
  role?: 'owner' | 'patron' | 'employe';
  /** Offre fondateur : places restantes et droit de la prendre (null pour un employé). */
  founder?: FounderOffer | null;
  subscription: null | {
    plan: PlanId | string;
    status: string;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    trialEnd: string | null;
    commitmentEndsAt: string | null;
    /** Numéro de boutique fondatrice (1, 2, 3…) pour l'offre fondateur. */
    founderNumber?: number | null;
  };
}

/**
 * Offres à afficher : celles du serveur si on les a, sinon celles de l'appli.
 * Une offre que le serveur ne connaît pas (ou a fermée) n'est pas proposée : on ne pourrait pas la payer.
 */
export function offersFrom(status: BillingStatus | null): Offer[] {
  if (!status?.plans.length) return OFFERS;
  return OFFERS.flatMap((o) => {
    const p = status.plans.find((x) => x.id === o.id);
    if (!p) return o.id === 'team' ? [] : [o];
    if (o.id === 'team' && p.active === false) return [];
    return [{
      ...o, name: p.name, priceCents: p.monthly_price_cents, commitmentMonths: p.commitment_months,
      extraShopCents: p.extra_shop_price_cents || o.extraShopCents, aiTexts: Number(p.limits?.ai_generations_per_month) || o.aiTexts,
    }];
  });
}

export function euros(cents: number): string {
  return cents % 100 === 0 ? `${cents / 100} €` : `${(cents / 100).toFixed(2).replace('.', ',')} €`;
}

/** Économie sur un an de l'offre Annuel par rapport au Mensuel. */
export function yearlySaving(offers: Offer[]): number {
  const m = offers.find((o) => o.id === 'monthly');
  const a = offers.find((o) => o.id === 'annual');
  if (!m || !a) return 0;
  return (m.priceCents - a.priceCents) * 12;
}

export function frenchDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function daysLeft(iso: string, now = new Date()): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000));
}

/** Phrase simple qui dit où en est l'abonnement. */
export function statusText(s: NonNullable<BillingStatus['subscription']>, offers: Offer[] = OFFERS): { title: string; text: string; tone: 'green' | 'orange' | 'red' } {
  const offer = offers.find((o) => o.id === s.plan);
  const label = offer?.id === 'founder' ? 'Offre fondateur' : offer?.id === 'team' ? offer.name : `Offre ${offer?.name}`;
  const name = offer ? `${label}, ${euros(offer.priceCents)} par mois` : 'Vitrine';
  const next = s.currentPeriodEnd ? frenchDate(s.currentPeriodEnd) : null;
  if (s.status === 'trialing') {
    return { tone: 'green', title: name, text: `Vos jours gratuits continuent. 1er paiement le ${next ?? frenchDate(s.trialEnd ?? new Date().toISOString())}.` };
  }
  if (s.status === 'active' && s.cancelAtPeriodEnd) {
    return { tone: 'orange', title: name, text: next ? `Résilié : votre abonnement s'arrête le ${next}.` : 'Résilié.' };
  }
  if (s.status === 'active') return { tone: 'green', title: name, text: next ? `Prochain paiement le ${next}.` : 'Abonnement en cours.' };
  if (s.status === 'past_due' || s.status === 'unpaid') {
    return { tone: 'red', title: 'Le dernier paiement n\'est pas passé', text: 'Touchez « Gérer mon paiement » pour changer de carte bancaire.' };
  }
  return { tone: 'orange', title: 'Abonnement terminé', text: 'Choisissez une offre pour continuer avec Vitrine.' };
}

/**
 * Petite phrase sous « Voir les offres » dans les Réglages : elle dit où en est le commerçant
 * (accès offert, abonnement en cours, offre fondateur encore ouverte, ou les deux offres habituelles).
 */
export function subscriptionSummary(status: BillingStatus | null): string {
  const offers = offersFrom(status);
  const price = (id: PlanId) => euros(offers.find((o) => o.id === id)?.priceCents ?? 0);
  if (status?.access === 'free') return 'Accès offert par Vitrine.';
  const sub = status?.subscription;
  if (sub && isLiveStatus(sub.status)) return statusText(sub, offers).title + '.';
  if (status?.founder?.eligible) return `15 jours offerts, puis offre fondateur à ${price('founder')} par mois, sans engagement.`;
  return `15 jours offerts, puis Mensuel ${price('monthly')} ou Annuel ${price('annual')} par mois.`;
}

/** L'appli est bloquée : essai terminé, pas d'abonnement, et le paiement est bien activé (sinon le commerçant ne pourrait pas payer). */
export function isBlocked(status: BillingStatus | null): boolean {
  return Boolean(status?.configured && status.access === 'expired');
}
