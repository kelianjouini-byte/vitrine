// Boutons « Choisir cette offre » des e-mails de fin d'essai. POST {token} -> { url } (page de paiement Stripe).
// Appelée par la page vitrineappli.fr/payer/ (pas besoin d'être connecté à Vitrine) : le jeton signé dit
// quelle boutique et quelle offre (voir _shared/payLink.ts). Il ne permet rien d'autre que d'ouvrir ce paiement.
// Réponses prévues pour la page : { url } ; sinon { code } parmi expired, already_subscribed, founder_full, bad_plan.
import { env, handler, HttpError, json } from '../_shared/http.ts';
import { admin } from '../_shared/db.ts';
import { readPayLink } from '../_shared/payLink.ts';
import { createCheckout } from '../_shared/checkout.ts';

const SITE = (env('PUBLIC_SITE_URL') ?? 'https://vitrineappli.fr').replace(/\/$/, '');

Deno.serve(handler(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'method', 'Méthode refusée.');
  const body = await req.json().catch(() => ({}));
  // Clé de signature tirée de la clé serveur (jamais envoyée à l'appli ni dans l'e-mail).
  const link = await readPayLink(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, body.token);
  if (!link) return json({ code: 'expired' }, 400);

  const db = admin();
  const { data: business } = await db.from('businesses').select('*').eq('id', link.businessId).is('main_business_id', null).maybeSingle();
  if (!business?.owner_id) return json({ code: 'expired' }, 400);
  const { data: owner } = await db.from('users').select('email').eq('id', business.owner_id).maybeSingle();
  if (!owner?.email) return json({ code: 'expired' }, 400);
  const { data: sub } = await db.from('subscriptions').select('*').eq('business_id', business.id).maybeSingle();
  const { count: extraCount } = await db.from('businesses').select('id', { count: 'exact', head: true }).eq('main_business_id', business.id);

  try {
    const url = await createCheckout(db, {
      business, sub, plan: link.plan, email: owner.email, extraCount: extraCount ?? 0,
      successUrl: `${SITE}/merci/?paiement=ok`, cancelUrl: `${SITE}/merci/?paiement=annule`,
    });
    console.log('[vitrine] paiement ouvert depuis l\'e-mail', business.id, link.plan);
    return json({ url });
  } catch (e) {
    if (e instanceof HttpError && ['already_subscribed', 'founder_full', 'bad_plan'].includes(e.code)) return json({ code: e.code }, 409);
    throw e;
  }
}));
