/**
 * Liens de paiement des e-mails de fin d'essai, sans dépendance (testés avec node --test).
 * Le commerçant touche « Choisir Mensuel » dans l'e-mail et arrive directement sur la page de paiement Stripe,
 * sans avoir à se reconnecter à Vitrine.
 *
 * Le lien porte la boutique, l'offre et une date limite, signés (HMAC) avec une clé que seul le serveur connaît :
 * personne ne peut fabriquer un lien pour une autre boutique ou changer l'offre. Le lien ne donne accès à rien
 * d'autre qu'à la page de paiement de cette boutique (aucune donnée, aucune action dans l'appli).
 */
import { hmacHex, isPlanId, type PlanId, safeEqual } from './billing.ts';

/** Durée de validité d'un lien : bien au-delà de l'e-mail « essai terminé » (envoyé dans les 3 jours). */
export const PAY_LINK_DAYS = 30;
const LABEL = 'vitrine-pay-link-v1';

export interface PayLink {
  businessId: string;
  plan: PlanId;
}

const payload = (businessId: string, plan: PlanId, exp: number) => `${businessId}.${plan}.${exp}`;

/** Jeton à mettre dans l'adresse : « boutique.offre.expiration.signature ». */
export async function payLinkToken(secret: string, businessId: string, plan: PlanId, now = new Date()): Promise<string> {
  const exp = Math.floor(now.getTime() / 1000) + PAY_LINK_DAYS * 86_400;
  const p = payload(businessId, plan, exp);
  return `${p}.${await hmacHex(secret, `${LABEL}|${p}`)}`;
}

/** Vérifie un jeton. null : abîmé, falsifié ou trop vieux. */
export async function readPayLink(secret: string, token: unknown, now = new Date()): Promise<PayLink | null> {
  if (typeof token !== 'string' || token.length > 300) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [businessId, plan, expRaw, sig] = parts;
  const exp = Number(expRaw);
  if (!/^[0-9a-f-]{36}$/i.test(businessId) || !isPlanId(plan) || !Number.isInteger(exp)) return null;
  if (exp * 1000 < now.getTime()) return null;
  const expected = await hmacHex(secret, `${LABEL}|${payload(businessId, plan, exp)}`);
  return safeEqual(sig, expected) ? { businessId, plan } : null;
}
