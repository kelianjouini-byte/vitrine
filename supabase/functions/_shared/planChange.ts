// Changer d'offre en cours d'abonnement (ex. Mensuel -> Vitrine Équipe), sans repasser par la page de paiement.
// Stripe garde la même carte et calcule seul le prorata. La table subscriptions est mise à jour tout de suite
// (le webhook Stripe confirme ensuite la même chose).
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { HttpError } from './http.ts';
import { canSwitchPlan, isLive, type PlanId, type StripeSubscription, subscriptionRow } from './billing.ts';
import { extraShopPriceFor, priceFor, stripe } from './stripe.ts';

// deno-lint-ignore no-explicit-any
type Row = any;

type Item = { id: string; quantity: number; price: { id: string; lookup_key?: string | null } };
type Sub = Omit<StripeSubscription, 'items'> & { items: { data: Item[] } };

export async function switchPlan(db: SupabaseClient, companyId: string, sub: Row | null, to: PlanId): Promise<void> {
  if (!sub?.stripe_subscription_id || !isLive(sub.status)) throw new HttpError(400, 'no_subscription', "Vous n'avez pas encore d'abonnement.");
  if (sub.plan === to) return;
  if (!canSwitchPlan(sub.plan, to)) throw new HttpError(400, 'bad_switch', 'Pour ce changement, écrivez-nous à contact@vitrineappli.fr.');
  const { data: plan } = await db.from('plans').select('monthly_price_cents, extra_shop_price_cents, active').eq('id', to).single();
  if (!plan || !plan.active) throw new HttpError(400, 'bad_plan', "Cette offre n'est plus proposée.");

  const current = await stripe<Sub>('GET', `subscriptions/${sub.stripe_subscription_id}`);
  const extra = current.items.data.find((i) => (i.price.lookup_key ?? '').startsWith('vitrine_boutique_'));
  const main = current.items.data.find((i) => i !== extra);
  if (!main) throw new HttpError(500, 'stripe_items', "L'abonnement n'a pas pu être modifié. Écrivez-nous à contact@vitrineappli.fr.");
  const items: Record<string, unknown>[] = [{ id: main.id, price: await priceFor(to, plan.monthly_price_cents), quantity: 1 }];
  if (extra) items.push({ id: extra.id, price: await extraShopPriceFor(to, plan.extra_shop_price_cents), quantity: extra.quantity });

  const updated = await stripe<StripeSubscription>('POST', `subscriptions/${current.id}`, {
    items,
    proration_behavior: 'create_prorations',
    // Le webhook lit l'offre ici : elle doit suivre le changement.
    metadata: { ...(current.metadata ?? {}), plan: to },
  });
  const { error } = await db.from('subscriptions').upsert({ business_id: companyId, ...subscriptionRow(updated) }, { onConflict: 'business_id' });
  if (error) throw new HttpError(500, 'db', "L'offre a changé chez Stripe mais pas encore ici. Rouvrez l'appli dans une minute.");
  console.log('[vitrine] changement d\'offre', companyId, sub.plan, '->', to);
}
