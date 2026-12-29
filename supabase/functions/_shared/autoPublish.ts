// Posts programmés qui partent tout seuls : règles pures (aucune dépendance Deno), testées avec node --test.
// Le commerçant choisit, post par post, « Il part tout seul » ou « Je le publie moi-même ».

/** Le serveur réessaie une fois (10 minutes plus tard), puis rend la main au commerçant. */
export const AUTO_MAX_ATTEMPTS = 2;
export const AUTO_RETRY_MINUTES = 10;
/** Un post en retard de plus de 6 h (serveur arrêté) ne part plus tout seul : il ne serait plus d'actualité. */
export const AUTO_LATE_HOURS = 6;

export interface AutoRow {
  scheduled_at: string;
  updated_at: string;
  auto_attempts: number;
}

/** Ce post doit-il partir maintenant ? (heure arrivée, et 10 minutes passées depuis un premier essai raté) */
export function autoDue(row: AutoRow, now = new Date()): boolean {
  if (new Date(row.scheduled_at) > now) return false;
  if (row.auto_attempts <= 0) return true;
  return new Date(row.updated_at).getTime() <= now.getTime() - AUTO_RETRY_MINUTES * 60_000;
}

/** Trop en retard pour partir tout seul. */
export function autoTooLate(row: Pick<AutoRow, 'scheduled_at'>, now = new Date()): boolean {
  return new Date(row.scheduled_at).getTime() < now.getTime() - AUTO_LATE_HOURS * 3_600_000;
}

const NAMES = { instagram: 'Instagram', facebook: 'Facebook' } as const;

/** La raison, en clair : « Facebook : votre compte doit être reconnecté. » */
export function autoReason(results: { platform: 'instagram' | 'facebook'; status: string; error?: string | null }[]): string {
  const failed = results.filter((r) => r.status === 'failed');
  if (!failed.length) return 'La publication a échoué.';
  const same = failed.every((r) => r.error === failed[0].error);
  if (same && failed.length === results.length) return failed[0].error || 'La publication a échoué.';
  return failed.map((r) => `${NAMES[r.platform]} : ${r.error || 'la publication a échoué.'}`).join(' ');
}

/**
 * Après un essai : ce qu'on enregistre sur le post, et s'il faut prévenir le commerçant par e-mail.
 * - publié : c'est fini ;
 * - raté au 1er essai : il reste programmé, le serveur réessaie dans 10 minutes ;
 * - raté au 2e essai : il reste dans le planning, « tout seul » est coupé, l'appli dit pourquoi
 *   et le commerçant le publie en un appui quand il veut (ce qui est déjà parti ne repart jamais).
 */
export function autoAfterTry(status: string, attemptsBefore: number, reason: string): { update: Record<string, unknown>; tellMerchant: boolean } {
  const attempts = attemptsBefore + 1;
  if (status === 'published') return { update: { auto_attempts: attempts, auto_error: null }, tellMerchant: false };
  if (attempts < AUTO_MAX_ATTEMPTS) return { update: { status: 'scheduled', auto_attempts: attempts, auto_error: null }, tellMerchant: false };
  return {
    update: {
      // À moitié parti (Instagram oui, Facebook non) : il reste « publié en partie », comme après un appui.
      ...(status === 'partially_published' ? {} : { status: 'scheduled' }),
      auto_publish: false, auto_attempts: attempts, auto_error: reason,
    },
    tellMerchant: true,
  };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** E-mail « Votre post n'est pas parti » (le serveur ne peut pas envoyer de notification au téléphone). */
export function autoFailEmail(firstName: string, when: string, reason: string, partly: boolean): { subject: string; html: string; text: string } {
  const hello = firstName ? `Bonjour ${firstName},` : 'Bonjour,';
  const what = partly ? `Votre post prévu ${when} n'est parti qu'en partie.` : `Votre post prévu ${when} n'est pas parti.`;
  const next = partly
    ? 'Ouvrez Vitrine : le post vous attend dans le planning. Un appui sur « Publier maintenant » et il part sur le réseau qui manque.'
    : 'Ouvrez Vitrine : il vous attend dans le planning. Un appui sur « Publier maintenant » et il part.';
  const text = `${hello}\n\n${what}\nLa raison : ${reason}\n\n${next}\n\nhttps://vitrineappli.fr/app/\n\nL'équipe Vitrine`;
  const html = `<div style="font-family:Arial,sans-serif;font-size:17px;line-height:1.5;color:#24332B;max-width:520px">
<p>${esc(hello)}</p>
<p><strong>${esc(what)}</strong><br>La raison : ${esc(reason)}</p>
<p>${esc(next)}</p>
<p><a href="https://vitrineappli.fr/app/" style="display:inline-block;background:#2F7658;color:#fff;text-decoration:none;font-weight:bold;padding:14px 22px;border-radius:12px">Ouvrir Vitrine</a></p>
<p style="color:#758078">L'équipe Vitrine</p>
</div>`;
  return { subject: partly ? 'Votre post n\'est parti qu\'en partie' : 'Votre post n\'est pas parti', html, text };
}

/**
 * Un post programmé dont l'heure n'est pas encore là (plus d'une minute d'avance) : publish-post le refuse
 * sans confirmation explicite (« Oui, maintenant »), pour qu'un appui distrait ne l'envoie pas en avance.
 */
export function tooEarly(post: { status?: string | null; scheduled_at?: string | null } | null, now: Date): boolean {
  if (!post || post.status !== 'scheduled' || !post.scheduled_at) return false;
  return new Date(post.scheduled_at).getTime() > now.getTime() + 60_000;
}
