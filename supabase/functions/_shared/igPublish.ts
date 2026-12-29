// Publication Instagram sans doublon : règles pures (aucune dépendance Deno), testées avec node --test.
// Instagram répond parfois 9007 (« Media ID is not available ») au moment de publier, alors que le conteneur
// est annoncé prêt. On réessaie avec LE MÊME conteneur (un conteneur ne peut être publié qu'une fois),
// et si Instagram l'a en fait déjà mis en ligne, on retrouve la publication au lieu d'en refaire une.

export interface PublishSteps {
  /** media_publish avec le conteneur. */
  publish: () => Promise<{ id: string }>;
  /** Code d'erreur Meta (9007 = pas encore prêt). */
  codeOf: (e: unknown) => number | undefined;
  /** status_code du conteneur : FINISHED, IN_PROGRESS, PUBLISHED, ERROR, EXPIRED (undefined si illisible). */
  status: () => Promise<string | undefined>;
  /** La publication mise en ligne juste avant (si le conteneur est « PUBLISHED »). */
  findPublished: () => Promise<string | null>;
  /** Erreur à lever pour un conteneur refusé (ERROR / EXPIRED) ou publié mais introuvable. */
  fail: (what: 'rejected' | 'lost', status?: string) => Error;
  sleep: (ms: number) => Promise<unknown>;
  tries?: number;
  pause?: number;
}

export const NOT_READY = 9007;

export async function publishWithoutDuplicate(s: PublishSteps): Promise<{ id: string }> {
  const tries = s.tries ?? 6;
  const pause = s.pause ?? 4000;
  for (let i = 0; ; i++) {
    let err: unknown;
    try {
      return await s.publish();
    } catch (e) {
      // 1er essai : seule l'erreur « pas encore prêt » vaut un nouvel essai.
      if (i === 0 && s.codeOf(e) !== NOT_READY) throw e;
      err = e;
    }
    await s.sleep(pause);
    // Après une erreur : Instagram a-t-il quand même mis la publication en ligne ?
    const st = await s.status().catch(() => undefined);
    if (st === 'PUBLISHED') {
      const id = await s.findPublished().catch(() => null);
      if (id) return { id };
      throw s.fail('lost');
    }
    if (st === 'ERROR' || st === 'EXPIRED') throw s.fail('rejected', st);
    if (i >= tries - 1 || s.codeOf(err) !== NOT_READY) throw err;
  }
}

export interface IgItem { id: string; caption?: string; timestamp?: string; permalink?: string }

/** La publication mise en ligne après `since` (ms, 5 s de marge), ou null. */
export function publishedSince(items: IgItem[], since: number): string | null {
  return items.find((m) => m.timestamp && Date.parse(m.timestamp) >= since - 5_000)?.id ?? null;
}

/**
 * Avant de RENVOYER un post ou un Reel déjà tenté : la même légende est-elle déjà en ligne depuis moins de 24 h ?
 * (Meta répond parfois par une erreur alors que la publication est bien partie.)
 */
export function sameCaptionRecently(items: IgItem[], caption: string, now: number): { id: string; url: string | null } | null {
  const norm = (t: string) => t.replace(/\s+/g, ' ').trim();
  const want = norm(caption);
  if (!want) return null;
  const hit = items.find((m) => m.caption && norm(m.caption) === want && m.timestamp && now - Date.parse(m.timestamp) < 24 * 3_600_000);
  return hit ? { id: hit.id, url: hit.permalink ?? null } : null;
}
