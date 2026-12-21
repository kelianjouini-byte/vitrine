// Enregistre ce que chaque appel à l'IA a coûté (table ai_usage), pour le tableau de bord de Kelian.
// N'interrompt jamais la demande du commerçant : une erreur d'enregistrement est seulement écrite dans les journaux.
import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import { env } from './http.ts';
import { costUsd, priceTable, type AiCall } from './aiCost.ts';

export type { AiCall } from './aiCost.ts';

export async function saveAiUsage(
  db: SupabaseClient,
  who: { businessId?: string | null; userId?: string | null; feature: string },
  calls: AiCall[],
): Promise<void> {
  if (!calls.length) return;
  const table = priceTable(env('AI_PRICES'));
  // Tant que la facturation n'est pas activée chez Google, le coût est « théorique » (IA gratuite).
  const billed = env('AI_PAID') === '1';
  const rows = calls.map((c) => {
    const cost = costUsd(c, table);
    if (cost === null) console.warn('[vitrine] prix inconnu pour le modèle', c.model, '(secret AI_PRICES)');
    return {
      business_id: who.businessId ?? null,
      user_id: who.userId ?? null,
      feature: who.feature,
      provider: c.provider,
      model: c.model,
      tokens_in: c.tokensIn,
      tokens_out: c.tokensOut,
      searches: c.searches ?? 0,
      cost_usd: cost ?? 0,
      billed: billed && c.provider !== 'groq',
    };
  });
  const { error } = await db.from('ai_usage').insert(rows);
  if (error) console.error('[vitrine] coût IA non enregistré', error.message);
}
