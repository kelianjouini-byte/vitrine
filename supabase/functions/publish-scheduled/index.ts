// POST (appelée toutes les 5 minutes par pg_cron, en-tête x-cron-secret = app_secrets 'publish_scheduled_cron')
// -> { done, retry, failed, skipped }
// Publie les posts et Reels programmés pour lesquels le commerçant a choisi « Il part tout seul »,
// quand leur heure est arrivée, même si son téléphone est éteint.
// Sécurité : seulement les posts « scheduled » + auto_publish ; la personne qui a donné l'accord doit encore
// avoir le droit de publier dans cette boutique, et l'abonnement (ou l'essai) doit être actif.
// Jamais deux fois : verrou + clé anti-doublon de publishSavedPost (ce qui est déjà parti ne repart pas).
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { env, handler, HttpError, json } from '../_shared/http.ts';
import { requireAccess } from '../_shared/access.ts';
import { companyOf, userEmail } from '../_shared/db.ts';
import { sameText } from '../_shared/crypto.ts';
import { metaConfig } from '../_shared/meta.ts';
import { readPlatforms } from '../_shared/publish.ts';
import { publishSavedPost } from '../_shared/publishCore.ts';
import { autoAfterTry, autoDue, autoFailEmail, autoReason, autoTooLate } from '../_shared/autoPublish.ts';

const SENDER = { name: 'Vitrine', email: 'contact@vitrineappli.fr' };
/** Au plus 10 posts par passage (les suivants partent 5 minutes plus tard). */
const BATCH = 10;

// deno-lint-ignore no-explicit-any
type Row = any;

Deno.serve(handler(async (req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  const { data: secret } = await db.from('app_secrets').select('value').eq('name', 'publish_scheduled_cron').maybeSingle();
  if (!secret?.value || !sameText(req.headers.get('x-cron-secret') ?? '', secret.value)) throw new HttpError(401, 'unauthorized', 'Accès refusé.');
  metaConfig(); // Meta pas configuré : rien ne part (et rien n'est marqué comme publié)

  const now = new Date();
  const { data: rows } = await db.from('posts')
    .select('id, business_id, kind, status, scheduled_at, updated_at, auto_attempts, auto_publish_by, idempotency_key, platforms, instagram_caption, hashtags')
    .eq('status', 'scheduled').eq('auto_publish', true).eq('kind', 'post')
    .lte('scheduled_at', now.toISOString())
    .order('scheduled_at').limit(BATCH * 3);
  const due = (rows ?? []).filter((r: Row) => autoDue(r, now)).slice(0, BATCH);

  const counts = { done: 0, retry: 0, failed: 0, skipped: 0 };
  // Le commerçant garde la main : on coupe « tout seul » et on lui dit pourquoi (le post reste dans son planning).
  const stop = async (post: Row, reason: string) => {
    await db.from('posts').update({ auto_publish: false, auto_error: reason }).eq('id', post.id).eq('status', 'scheduled');
    await tell(db, post, reason, false);
    counts.skipped++;
  };

  await Promise.all(due.map(async (post: Row) => {
    try {
      if (autoTooLate(post, now)) return stop(post, 'Vitrine n\'a pas pu le publier à l\'heure prévue.');
      // La personne qui a dit « il part tout seul » peut-elle encore publier dans cette boutique ?
      const who = post.auto_publish_by ? await companyOf(db, post.auto_publish_by) : null;
      if (!who || !who.member.canPublish || !who.member.shopIds.includes(post.business_id)) {
        return stop(post, 'La personne qui l\'a programmé n\'a plus le droit de publier.');
      }
      try {
        await requireAccess(db, who.company);
      } catch (e) {
        return stop(post, e instanceof HttpError ? e.message : 'Votre abonnement n\'est pas actif.');
      }
      const platforms = readPlatforms(post.platforms);
      if (!platforms.length) return stop(post, 'Aucun réseau choisi pour ce post.');

      const results = await publishSavedPost({
        db, businessId: post.business_id, postId: post.id, platforms, paths: [],
        key: post.idempotency_key ?? crypto.randomUUID(),
        caption: post.instagram_caption ?? '', hashtags: post.hashtags ?? [],
      });
      const ok = results.filter((r) => r.status === 'published').length;
      const status = ok === results.length ? 'published' : ok > 0 ? 'partially_published' : 'failed';
      const reason = autoReason(results);
      const next = autoAfterTry(status, post.auto_attempts ?? 0, reason);
      await db.from('posts').update(next.update).eq('id', post.id);
      await db.from('post_events').insert({ post_id: post.id, kind: 'auto_publish', detail: { status, attempt: (post.auto_attempts ?? 0) + 1 } });
      if (status === 'published') counts.done++;
      else if (next.tellMerchant) { counts.failed++; await tell(db, post, reason, status === 'partially_published'); }
      else counts.retry++;
    } catch (e) {
      // Déjà en cours (un appui « Publier » au même moment) : rien à faire, l'autre envoi s'en occupe.
      if (e instanceof HttpError && e.code === 'in_progress') { counts.skipped++; return; }
      console.error('[vitrine] publication programmée', post.id, e instanceof Error ? e.message : String(e));
      const next = autoAfterTry('failed', post.auto_attempts ?? 0, 'La publication a échoué.');
      await db.from('posts').update(next.update).eq('id', post.id).in('status', ['scheduled', 'publishing', 'failed']);
      if (next.tellMerchant) { counts.failed++; await tell(db, post, 'La publication a échoué.', false); } else counts.retry++;
    }
  }));
  return json(counts);
}));

/** E-mail à la personne qui a programmé le post (le serveur ne peut pas sonner sur son téléphone). */
async function tell(db: Row, post: Row, reason: string, partly: boolean) {
  const apiKey = env('BREVO_API_KEY');
  if (!apiKey || !post.auto_publish_by) return;
  try {
    const to = await userEmail(db, post.auto_publish_by);
    if (!to) return;
    const { data: shop } = await db.from('businesses').select('owner_id, owner_first_name').eq('id', post.business_id).maybeSingle();
    const { data: tm } = await db.from('team_members').select('first_name').eq('user_id', post.auto_publish_by).maybeSingle();
    const firstName = tm?.first_name ?? (shop?.owner_id === post.auto_publish_by ? shop?.owner_first_name : '') ?? '';
    // « dimanche 27 décembre à 12 h » (heure de Paris).
    const when = new Date(post.scheduled_at).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric' });
    const mail = autoFailEmail(firstName, `le ${when}`, reason, partly);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ sender: SENDER, replyTo: SENDER, to: [{ email: to }], subject: mail.subject, htmlContent: mail.html, textContent: mail.text, tags: ['post-programme-rate'] }),
    });
    if (!res.ok) console.error('[vitrine] e-mail post raté', res.status);
  } catch (e) {
    console.error('[vitrine] e-mail post raté', e instanceof Error ? e.message : String(e));
  }
}
