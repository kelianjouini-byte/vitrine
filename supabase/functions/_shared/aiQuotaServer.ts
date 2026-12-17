// Compteur des textes écrits par l'IA ce mois-ci, pour la boutique ouverte (règles dans aiQuota.ts).
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { accessState } from './billing.ts';
import { aiTextLimit, aiTexts, type AiTexts, parisMonthStart } from './aiQuota.ts';

// deno-lint-ignore no-explicit-any
type Row = any;

/**
 * shop = la boutique ouverte · company = la boutique principale (celle qui porte l'abonnement).
 * team = l'entreprise a déjà Vitrine Équipe (on ne le lui propose pas une 2e fois).
 */
export async function aiTextsFor(db: SupabaseClient, shop: Row, company: Row, now = new Date()): Promise<{ texts: AiTexts; team: boolean }> {
  const { data: sub } = await db.from('subscriptions').select('plan, status, stripe_subscription_id').eq('business_id', company.id).maybeSingle();
  const access = accessState(company.created_at, sub, now);
  let planLimit: number | null = null;
  if (access === 'paid' && sub?.plan) {
    const { data: plan } = await db.from('plans').select('limits').eq('id', sub.plan).maybeSingle();
    planLimit = Number(plan?.limits?.ai_generations_per_month) || null;
  }
  const limit = aiTextLimit({ access, plan: sub?.plan, planLimit, isMainShop: shop.id === company.id });
  // Textes de publication réussis (post_id rempli), « Refaire » compris ; le petit texte des stories et Reels n'a pas de post_id.
  const { count } = await db.from('ai_generations').select('id', { count: 'exact', head: true })
    .eq('business_id', shop.id).is('error', null).not('post_id', 'is', null).gte('created_at', parisMonthStart(now).toISOString());
  return { texts: aiTexts(count ?? 0, limit, now), team: access === 'paid' && sub?.plan === 'team' };
}
