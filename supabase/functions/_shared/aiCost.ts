/**
 * Prix de l'IA (sans dépendance, testé avec node --test).
 * Chaque appel à une IA renvoie un nombre de « tokens » (morceaux de texte) lus et écrits.
 * Le fournisseur facture au million de tokens : on calcule ici ce que coûte un appel, en dollars.
 *
 * Prix par défaut relevés le 21 déc. 2026 (dollars pour 1 million de tokens, entrée / sortie) :
 * - gemini-3.5-flash : 1,50 / 9,00 (page officielle ai.google.dev/gemini-api/docs/pricing) ;
 * - gemini-3.8-flash : 1,50 / 7,50 à partir du 1er janv. 2027 (0,75 / 3,75 jusqu'au 31 déc. 2026),
 *   et gemini-3.5-flash-lite : 0,30 / 2,50 — sources non officielles, à vérifier sur la page de Google ;
 * - Groq (offre gratuite) : 0.
 * Pour corriger ou ajouter un prix sans toucher au code : secret AI_PRICES, par exemple
 *   {"gemini-3.8-flash": [1.5, 7.5], "gemini-3.5-flash-lite": [0.3, 2.5]}
 */

export interface AiCall {
  provider: string;
  model: string;
  tokensIn: number;
  tokensOut: number;
  /** Recherches Google faites par l'IA (recherche de la boutique à l'inscription). */
  searches?: number;
}

/** [entrée, sortie] en dollars pour 1 million de tokens. */
export type PriceTable = Record<string, [number, number]>;

export const DEFAULT_PRICES: PriceTable = {
  'gemini-3.8-flash': [1.5, 7.5],
  'gemini-3.5-flash': [1.5, 9],
  'gemini-3.5-flash-lite': [0.3, 2.5],
};

/** Prix d'une recherche Google au-delà des 5 000 gratuites par mois (14 $ les 1 000). Compté à 0 : quota gratuit largement suffisant. */
export const SEARCH_PRICE_USD = 0;

/** Lit le secret AI_PRICES (JSON). Un secret mal écrit est ignoré (on garde les prix par défaut). */
export function priceTable(configured: string | undefined): PriceTable {
  const table: PriceTable = { ...DEFAULT_PRICES };
  if (!configured) return table;
  try {
    const raw = JSON.parse(configured);
    for (const [model, v] of Object.entries(raw ?? {})) {
      if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && n >= 0 && Number.isFinite(n))) {
        table[model.toLowerCase()] = [v[0], v[1]];
      }
    }
  } catch { /* secret illisible : prix par défaut */ }
  return table;
}

/** Prix d'un modèle : nom exact, sinon le plus long nom connu qui le commence (« gemini-3.8-flash-001 » → gemini-3.8-flash). */
export function priceOf(model: string, provider: string, table: PriceTable): [number, number] | null {
  if (provider === 'groq') return table[model.toLowerCase()] ?? [0, 0];
  const m = model.toLowerCase().replace(/^models\//, '');
  if (table[m]) return table[m];
  const key = Object.keys(table).filter((k) => m.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return key ? table[key] : null;
}

/** Coût d'un appel en dollars (null = prix du modèle inconnu). */
export function costUsd(call: AiCall, table: PriceTable): number | null {
  const price = priceOf(call.model, call.provider, table);
  if (!price) return null;
  return (call.tokensIn * price[0] + call.tokensOut * price[1]) / 1_000_000 + (call.searches ?? 0) * SEARCH_PRICE_USD;
}

/**
 * Tokens d'une réponse « compatible OpenAI ». Chez Gemini, la réflexion (« thinking ») est facturée
 * comme du texte écrit : on prend total - entrée quand le total est donné.
 */
export function usageFromOpenAI(usage: unknown): { tokensIn: number; tokensOut: number } | null {
  if (!usage || typeof usage !== 'object') return null;
  const u = usage as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const tokensIn = n(u.prompt_tokens);
  const completion = n(u.completion_tokens);
  const total = n(u.total_tokens);
  const tokensOut = Math.max(completion, total - tokensIn);
  if (!tokensIn && !tokensOut) return null;
  return { tokensIn, tokensOut };
}

/** Tokens d'une réponse Gemini « native » (usageMetadata). */
export function usageFromGemini(meta: unknown): { tokensIn: number; tokensOut: number } | null {
  if (!meta || typeof meta !== 'object') return null;
  const u = meta as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const tokensIn = n(u.promptTokenCount) + n(u.toolUsePromptTokenCount);
  const tokensOut = n(u.candidatesTokenCount) + n(u.thoughtsTokenCount);
  if (!tokensIn && !tokensOut) return null;
  return { tokensIn, tokensOut };
}
