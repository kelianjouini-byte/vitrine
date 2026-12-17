/**
 * Textes écrits par l'IA chaque mois — règles sans dépendance (testées avec node --test).
 * Décision de Kelian (4 et 17 déc. 2026) :
 *  - employés illimités partout ; ce qu'on limite, ce sont les textes écrits par l'IA ;
 *  - 150 textes par boutique et par mois (environ 5 par jour) avec Mensuel, Annuel, Fondateur et pendant l'essai ;
 *  - Vitrine Équipe (une grande boutique avec beaucoup d'employés) : 600 textes par mois ;
 *  - une boutique en plus (plusieurs boutiques) garde 150 textes, quelle que soit l'offre ;
 *  - « Refaire » compte comme un texte ; le petit texte posé sur une story ou un Reel ne compte pas ;
 *  - le compteur repart à zéro le 1er de chaque mois (heure de Paris) ;
 *  - quand c'est fini, le commerçant peut toujours écrire son texte lui-même et publier.
 */
import type { Access } from './billing.ts';

export const AI_TEXTS_PER_MONTH = 150;
export const AI_TEXTS_TEAM = 600;

/** Ce que l'appli affiche : « 37 textes sur 150 ce mois-ci ». limit null = pas de limite (accès offert par Kelian). */
export interface AiTexts {
  used: number;
  limit: number | null;
  left: number | null;
  /** Date (ISO) où le compteur repart à zéro. */
  resetsAt: string;
}

/** Nombre maximum de textes ce mois-ci pour une boutique, ou null si pas de limite. */
export function aiTextLimit(i: {
  access: Access;
  /** Offre de l'abonnement (monthly, annual, founder, team) quand access = 'paid'. */
  plan?: string | null;
  /** Limite lue dans la table plans pour cette offre (limits.ai_generations_per_month), si elle existe. */
  planLimit?: number | null;
  /** false pour une boutique ajoutée (plusieurs boutiques) : elle garde 150 textes. */
  isMainShop: boolean;
}): number | null {
  if (i.access === 'free') return null;
  if (i.access !== 'paid' || !i.isMainShop) return AI_TEXTS_PER_MONTH;
  const fromDb = Number(i.planLimit);
  if (Number.isFinite(fromDb) && fromDb > 0) return Math.floor(fromDb);
  return i.plan === 'team' ? AI_TEXTS_TEAM : AI_TEXTS_PER_MONTH;
}

/** Heure de Paris décomposée (pour couper les mois au bon moment, été comme hiver). */
function parisParts(now: Date) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).reduce<Record<string, string>>((a, x) => ((a[x.type] = x.value), a), {});
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return { year: +p.year, month: +p.month, offset: asUtc - Math.floor(now.getTime() / 60000) * 60000 };
}

/** Minuit à Paris, le 1er du mois en cours. */
export function parisMonthStart(now: Date): Date {
  const { year, month, offset } = parisParts(now);
  return new Date(Date.UTC(year, month - 1, 1) - offset);
}

/** Minuit à Paris, le 1er du mois suivant (le décalage horaire de ce jour-là est recalculé). */
export function parisNextMonthStart(now: Date): Date {
  const { year, month } = parisParts(now);
  const guess = new Date(Date.UTC(year, month, 1, 12)); // midi UTC le 1er du mois suivant
  return parisMonthStart(guess);
}

export function aiTexts(used: number, limit: number | null, now = new Date()): AiTexts {
  return { used, limit, left: limit == null ? null : Math.max(0, limit - used), resetsAt: parisNextMonthStart(now).toISOString() };
}

/** Le commerçant a utilisé tous ses textes du mois. */
export function isOverLimit(t: Pick<AiTexts, 'used' | 'limit'>): boolean {
  return t.limit != null && t.used >= t.limit;
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** « le 1er janvier » (heure de Paris). */
export function resetLabel(resetsAt: string): string {
  const d = new Date(resetsAt);
  const m = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', month: 'numeric' }).format(d);
  return `le 1er ${MONTHS[Number(m) - 1]}`;
}

/** Message quand les textes du mois sont tous utilisés. team : la boutique a déjà Vitrine Équipe. */
export function limitMessage(t: AiTexts, team: boolean): string {
  const base = `Vos ${t.limit} textes écrits par l'IA de ce mois sont utilisés. Ils reviennent ${resetLabel(t.resetsAt)}. En attendant, vous pouvez écrire le texte vous-même et publier comme d'habitude.`;
  return team ? base : `${base} Besoin de plus ? Vitrine Équipe donne ${AI_TEXTS_TEAM} textes par mois.`;
}
