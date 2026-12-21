/**
 * E-mails de fin d'essai (décision de Kelian, 27 nov. 2026), sans dépendance (testés avec node --test).
 * - « reminder » : quelques jours avant la fin des 15 jours gratuits ;
 * - « ended »    : le jour où l'essai se termine.
 * Envoyés au créateur du compte (le patron), jamais aux employés, ni aux comptes payés ou offerts.
 * Chaque offre a son bouton, qui ouvre directement la page de paiement Stripe (lien signé, voir payLink.ts).
 */
import { type Access, type PlanId, trialEndsAt } from './billing.ts';

export type TrialEmailKind = 'reminder' | 'ended';

const DAY = 86_400_000;
/** Rappel envoyé quand il reste 3 jours ou moins (la tâche tourne une fois par jour). */
export const REMINDER_DAYS = 3;
/** Pas de rappel s'il reste moins de 12 h : l'e-mail « essai terminé » arrive juste après. */
const REMINDER_MIN_LEFT = DAY / 2;
/** « Essai terminé » : seulement les 3 premiers jours, pour ne pas écrire aux vieux comptes oubliés. */
const ENDED_WINDOW = 3 * DAY;

/** Quel e-mail envoyer aujourd'hui à cette boutique (null = aucun). Les doublons sont bloqués par la table trial_emails. */
export function trialEmailDue(businessCreatedAt: string, access: Access, now = new Date()): TrialEmailKind | null {
  const left = trialEndsAt(businessCreatedAt).getTime() - now.getTime();
  if (access === 'trial') return left <= REMINDER_DAYS * DAY && left >= REMINDER_MIN_LEFT ? 'reminder' : null;
  if (access === 'expired') return -left <= ENDED_WINDOW ? 'ended' : null;
  return null; // payé ou offert
}

/** Une offre telle que l'e-mail la présente (prix lus dans la table plans). */
export interface EmailOffer {
  id: PlanId;
  priceCents: number;
  /** Prix d'une boutique en plus avec cette offre. */
  extraShopCents: number;
  /** Lien de paiement direct (page vitrineappli.fr/payer/ puis Stripe). */
  payUrl: string;
}

export interface TrialEmailData {
  firstName: string;
  businessName: string;
  businessCreatedAt: string;
  /** Posts et stories publiés pendant l'essai. */
  published: number;
  /** Vues sur Instagram + Facebook (0 si inconnues). */
  views: number;
  /** Offre fondateur encore ouverte avec des places (0 : pas montrée). */
  founderLeft: number;
  /** Boutiques en plus dans le compte (en plus de la principale). */
  extraShops: number;
  offers: EmailOffer[];
  appUrl: string;
  /** Grande équipe déclarée (6 personnes ou plus) : on lui présente aussi Vitrine Équipe. */
  bigTeam?: boolean;
}

export interface TrialEmail {
  subject: string;
  html: string;
  text: string;
}

/** Mentions légales en bas de chaque e-mail (identique au site, page Mentions légales). */
export const LEGAL = 'Vitrine · Kelian Jouini, entrepreneur individuel · 2245 route de Berre, 13510 Éguilles · SIREN 132 540 014 · TVA non applicable, art. 293 B du CGI';
export const CONTACT = 'contact@vitrineappli.fr';

/** Ce que comprend chaque offre (même phrase que l'appli et le site). */
export const INCLUDED = 'Tout est compris dans chaque offre : jusqu\'à 5 employés, 150 textes écrits par l\'IA chaque mois (environ 5 par jour, et vous pouvez toujours écrire vous-même), la publication sur Instagram et Facebook, le planning, les fêtes de votre métier et le bilan du mois.';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const nb = (n: number) => n.toLocaleString('fr-FR');
/** 3900 -> « 39 € », 2950 -> « 29,50 € ». */
export const euros = (cents: number) => `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0 })} €`;

/** « lundi 30 novembre » (heure de Paris). */
export function frenchDay(d: Date): string {
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' });
}

export function daysLeft(businessCreatedAt: string, now = new Date()): number {
  return Math.max(1, Math.ceil((trialEndsAt(businessCreatedAt).getTime() - now.getTime()) / DAY));
}

interface OfferText { name: string; price: string; lines: string[]; button: string; url: string; highlight: boolean }

/** Les offres dans l'ordre de l'appli : fondateur (s'il reste des places), Mensuel, Annuel. */
function offerTexts(d: TrialEmailData): OfferText[] {
  const out: OfferText[] = [];
  const by = (id: PlanId) => d.offers.find((o) => o.id === id);
  const founder = by('founder');
  if (founder && d.founderLeft > 0) {
    out.push({
      name: 'Offre fondateur', price: euros(founder.priceCents), highlight: true, url: founder.payUrl,
      lines: [
        'Sans engagement : vous arrêtez quand vous voulez.',
        `Prix gardé tant que vous restez abonné. Plus que ${d.founderLeft} place${d.founderLeft > 1 ? 's' : ''}.`,
      ],
      button: 'Choisir l\'offre fondateur',
    });
  }
  const monthly = by('monthly');
  if (monthly) out.push({ name: 'Mensuel', price: euros(monthly.priceCents), highlight: false, url: monthly.payUrl, lines: ['Sans engagement : vous arrêtez quand vous voulez.'], button: 'Choisir Mensuel' });
  const annual = by('annual');
  if (annual) out.push({ name: 'Annuel', price: euros(annual.priceCents), highlight: false, url: annual.payUrl, lines: ['Engagement d\'un an, payé chaque mois.'], button: 'Choisir Annuel' });
  return out;
}

/** Vitrine Équipe, présentée seulement aux boutiques avec une grande équipe (pas une 4e colonne pour tout le monde). */
function teamOffer(d: TrialEmailData): OfferText | null {
  const team = d.offers.find((o) => o.id === 'team');
  if (!team || !d.bigTeam) return null;
  return {
    name: 'Vitrine Équipe', price: euros(team.priceCents), highlight: false, url: team.payUrl,
    lines: ['Pour une boutique avec une grande équipe : employés illimités et 600 textes écrits par l\'IA chaque mois. Sans engagement.'],
    button: 'Choisir Vitrine Équipe',
  };
}

function results(d: TrialEmailData): string | null {
  if (d.published <= 0) return null;
  const posts = `${nb(d.published)} publication${d.published > 1 ? 's' : ''}`;
  return d.views > 0 ? `Pendant votre essai : ${posts}, vues ${nb(d.views)} fois.` : `Pendant votre essai : ${posts}.`;
}

/** Boutiques en plus : leur prix, offre par offre. */
function extraShopsLine(d: TrialEmailData): string | null {
  if (d.extraShops <= 0) return null;
  const prices = [...new Set(d.offers.map((o) => o.extraShopCents))].sort((a, b) => b - a).map(euros);
  const each = prices.length > 1 ? `${prices[0]} par mois avec Mensuel, ${prices.slice(1).join(' ou ')} avec les autres offres` : `${prices[0]} par mois`;
  return `Votre compte a ${d.extraShops === 1 ? 'une boutique' : `${d.extraShops} boutiques`} en plus : ${each} pour chacune. Le total s'affiche sur la page de paiement.`;
}

/**
 * Texte des deux e-mails : phrases courtes, vouvoiement, aucune formule de vendeur, aucun emoji.
 * Chaque offre a son propre bouton : il ouvre directement la page de paiement Stripe de la boutique.
 */
export function trialEmail(kind: TrialEmailKind, d: TrialEmailData, now = new Date()): TrialEmail {
  const hello = `Bonjour ${d.firstName.trim() || ''}`.trim() + ',';
  const end = frenchDay(trialEndsAt(d.businessCreatedAt));
  const n = daysLeft(d.businessCreatedAt, now);
  const subject = kind === 'reminder'
    ? `Votre essai Vitrine se termine dans ${n} jour${n > 1 ? 's' : ''}`
    : 'Votre essai Vitrine est terminé';
  const preheader = kind === 'reminder'
    ? `Choisissez votre offre en deux minutes. Rien n'est prélevé avant le ${end}.`
    : 'Vos publications sont gardées. Choisissez votre offre pour continuer.';
  const intro = kind === 'reminder'
    ? [`Votre essai gratuit de Vitrine pour ${d.businessName} se termine le ${end}.`]
    : [`Votre essai gratuit de 15 jours pour ${d.businessName} est terminé.`, 'Vos publications et vos réglages sont gardés.'];
  const res = results(d);
  if (res) intro.push(res);
  intro.push(kind === 'reminder'
    ? `Pour continuer sans interruption, choisissez votre offre. Rien ne sera prélevé avant le ${end}.`
    : 'Pour continuer, choisissez votre offre :');
  const offers = offerTexts(d);
  const team = teamOffer(d);
  const extra = extraShopsLine(d);
  const steps = [
    'Choisissez l\'offre qui vous convient et appuyez sur son bouton.',
    'Entrez votre carte bancaire sur la page de paiement sécurisée.',
    kind === 'reminder'
      ? 'C\'est tout : Vitrine continue sans interruption. Le premier paiement a lieu à la fin de votre essai gratuit.'
      : 'C\'est tout : Vitrine se débloque toute seule en quelques secondes.',
  ];
  const safety = [
    'Le paiement passe par Stripe, le service de paiement utilisé par des millions d\'entreprises. Vitrine ne voit jamais votre numéro de carte.',
    'Vos factures et votre carte se gèrent dans l\'appli : Réglages, puis Mon abonnement.',
  ];
  const nothing = 'Vous ne souhaitez pas continuer ? Vous n\'avez rien à faire : aucun prélèvement n\'aura lieu.';
  const sign = 'Kelian Jouini, fondateur de Vitrine';
  const why = 'Vous recevez cet e-mail car vous avez créé un compte Vitrine.';

  const text = [
    hello, '', ...intro, '',
    ...offers.flatMap((o) => [`${o.name} : ${o.price} par mois`, ...o.lines.map((l) => `  ${l}`), `  ${o.button} : ${o.url}`, '']),
    ...(team ? [`Une grande équipe ? ${team.name} : ${team.price} par mois`, ...team.lines.map((l) => `  ${l}`), `  ${team.button} : ${team.url}`, ''] : []),
    ...(extra ? [extra, ''] : []),
    INCLUDED, '',
    'Comment ça se passe :', ...steps.map((s, i) => `${i + 1}. ${s}`), '',
    'Paiement sécurisé', ...safety, '',
    nothing, '', `Une question ? Répondez simplement à cet e-mail, ou écrivez à ${CONTACT}. Je vous réponds moi-même.`, '', sign, '', `Vous préférez passer par l'appli ? ${d.appUrl} (Réglages, puis Mon abonnement)`, '',
    '--', LEGAL, why,
  ].join('\n');

  const html = emailHtml(kind, d, { subject, preheader, hello, intro, offers, team, extra, steps, nothing, sign, why, end, n });
  return { subject, html, text };
}

interface Parts {
  subject: string; preheader: string; hello: string; intro: string[]; offers: OfferText[]; team: OfferText | null; extra: string | null;
  steps: string[]; nothing: string; sign: string; why: string; end: string; n: number;
}

const C = { green: '#2F7658', greenSoft: '#DCEFE3', bg: '#EEF3EF', text: '#24332B', soft: '#758078', orange: '#F2B66D', orangeSoft: '#FFF6EA', orangeText: '#9A5B12', line: '#E3EAE5' };
const SERIF = "Georgia,'Times New Roman',serif";
const SANS = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SITE = 'https://vitrineappli.fr';

/**
 * Mise en page de l'e-mail : tableaux (lus correctement par Outlook, Gmail, Apple Mail), 640 px sur ordinateur.
 * Sur téléphone (moins de 620 px), les colonnes passent l'une sous l'autre.
 */
function emailHtml(kind: TrialEmailKind, d: TrialEmailData, x: Parts): string {
  const ended = kind === 'ended';
  const eyebrow = ended ? 'Votre essai gratuit' : `Plus que ${x.n} jour${x.n > 1 ? 's' : ''} d'essai gratuit`;
  const title = ended ? 'Votre essai est terminé' : `Votre essai se termine le ${x.end}`;
  const p = (t: string, st = '') => `<p style="margin:0 0 14px;font-family:${SANS};font-size:16px;line-height:1.6;color:${C.text};${st}">${esc(t)}</p>`;
  const cols = x.offers.length;
  const colW = Math.floor(100 / Math.max(1, cols));

  // La carte remplit toute la hauteur de la colonne et le bouton reste en bas : les trois boutons sont alignés.
  const offerCol = (o: OfferText, i: number) => `<td class="col" width="${colW}%" valign="top" height="100%" style="height:100%;padding:0 ${i < cols - 1 ? 6 : 0}px 12px ${i > 0 ? 6 : 0}px">
<table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" border="0" style="height:100%;border:${o.highlight ? `2px solid ${C.orange}` : `1px solid ${C.line}`};border-radius:14px;background:${o.highlight ? C.orangeSoft : '#FFFFFF'}">
<tr><td valign="top" style="padding:18px 16px 4px;font-family:${SANS}">
<p style="margin:0 0 10px;height:22px">${o.highlight ? `<span style="display:inline-block;background:${C.orange};color:#3A2A10;font-size:12px;font-weight:bold;border-radius:20px;padding:3px 10px">Places limitées</span>` : '&nbsp;'}</p>
<p style="margin:0 0 6px;font-size:17px;font-weight:bold;color:${C.text}">${esc(o.name)}</p>
<p style="margin:0 0 12px;color:${C.green}"><span style="font-family:${SERIF};font-size:34px;font-weight:bold">${esc(o.price)}</span><span style="font-size:14px;color:${C.soft}">&nbsp;/&nbsp;mois</span></p>
${o.lines.map((l) => `<p style="margin:0 0 6px;font-size:14px;line-height:1.45;color:${C.text}">${esc(l)}</p>`).join('')}
</td></tr>
<tr><td valign="bottom" style="padding:10px 16px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:${C.green};border-radius:10px">
<a href="${esc(o.url)}" style="display:block;padding:13px 10px;font-family:${SANS};font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none">${esc(o.button)}</a>
</td></tr></table>
</td></tr></table>
</td>`;

  const stats = d.published > 0 ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 26px"><tr>
${[[nb(d.published), `publication${d.published > 1 ? 's' : ''} pendant l'essai`], ...(d.views > 0 ? [[nb(d.views), 'vues sur Instagram et Facebook']] : [])].map(([big, small], i, all) => `<td class="col" width="${Math.floor(100 / all.length)}%" style="padding:0 ${i < all.length - 1 ? 6 : 0}px 10px ${i > 0 ? 6 : 0}px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.greenSoft};border-radius:12px"><tr><td style="padding:16px 18px;font-family:${SANS}"><p style="margin:0;font-family:${SERIF};font-size:30px;font-weight:bold;color:${C.green}">${esc(big)}</p><p style="margin:2px 0 0;font-size:14px;color:${C.text}">${esc(small)}</p></td></tr></table></td>`).join('')}
</tr></table>` : '';

  const trust = [
    ['Paiement sécurisé', 'Par Stripe, utilisé par des millions d\'entreprises. Vitrine ne voit jamais votre carte.'],
    ['Vous gardez la main', 'Factures et carte bancaire dans l\'appli, à tout moment : Réglages, Mon abonnement.'],
    ['Une vraie personne', `Une question ? Répondez à cet e-mail ou écrivez à ${CONTACT}.`],
  ];
  const trustRow = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
${trust.map(([t, l], i) => `<td class="col" width="33%" valign="top" style="padding:0 ${i < 2 ? 10 : 0}px 14px ${i > 0 ? 10 : 0}px;font-family:${SANS}">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="34" height="34" align="center" valign="middle" style="background:${C.green};border-radius:17px;color:#FFFFFF;font-size:15px;font-weight:bold;font-family:${SANS}">&#10003;</td></tr></table>
<p style="margin:10px 0 4px;font-size:15px;font-weight:bold;color:${C.text}">${esc(t)}</p>
<p style="margin:0;font-size:14px;line-height:1.5;color:${C.soft}">${esc(l)}</p></td>`).join('')}
</tr></table>`;

  const stepsRow = x.steps.map((s, i) => `<tr><td width="40" valign="top" style="padding:0 0 12px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" valign="middle" style="background:${C.greenSoft};border-radius:14px;color:${C.green};font-family:${SANS};font-size:14px;font-weight:bold">${i + 1}</td></tr></table></td><td valign="top" style="padding:3px 0 12px;font-family:${SANS};font-size:15px;line-height:1.5;color:${C.text}">${esc(s)}</td></tr>`).join('');

  const link = (href: string, label: string) => `<a href="${href}" style="color:${C.soft};text-decoration:underline">${label}</a>`;

  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(x.subject)}</title>
<style>
@media (max-width:620px){
  .wrap{width:100%!important}
  .pad{padding-left:20px!important;padding-right:20px!important}
  .col{display:block!important;width:100%!important;padding-left:0!important;padding-right:0!important}
  .h1{font-size:28px!important}
}
</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(x.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.bg}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" class="wrap" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px;background:#FFFFFF;border-radius:18px;overflow:hidden">

<tr><td class="pad" style="background:${C.green};padding:22px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="middle"><img src="${SITE}/icon-192.png" width="38" height="38" alt="" style="display:inline-block;vertical-align:middle;border-radius:10px;border:0"><span style="display:inline-block;vertical-align:middle;margin-left:12px;font-family:${SERIF};font-size:26px;font-weight:bold;color:#FFFFFF">Vitrine</span></td>
<td align="right" valign="middle" style="font-family:${SANS};font-size:13px;color:#DCEFE3">vitrineappli.fr</td>
</tr></table></td></tr>

<tr><td class="pad" style="padding:36px 40px 8px">
<p style="margin:0 0 10px;font-family:${SANS};font-size:13px;font-weight:bold;letter-spacing:0.06em;text-transform:uppercase;color:${ended ? C.orangeText : C.green}">${esc(eyebrow)}</p>
<h1 class="h1" style="margin:0 0 20px;font-family:${SERIF};font-size:32px;line-height:1.2;font-weight:bold;color:${C.text}">${esc(title)}</h1>
${p(x.hello)}${x.intro.filter((l) => !l.startsWith('Pendant votre essai') && l !== 'Pour continuer, choisissez votre offre :').map((l) => p(l)).join('')}
${stats}
</td></tr>

<tr><td class="pad" style="padding:0 40px 6px">
<p style="margin:0 0 14px;font-family:${SERIF};font-size:22px;font-weight:bold;color:${C.text}">Choisissez votre offre</p>
<table role="presentation" width="100%" height="100%" cellpadding="0" cellspacing="0" border="0"><tr>${x.offers.map(offerCol).join('')}</tr></table>
${x.team ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px;border:1px solid ${C.line};border-radius:14px;background:${C.greenSoft}"><tr>
<td class="col" valign="middle" style="padding:16px 18px;font-family:${SANS}">
<p style="margin:0 0 4px;font-size:13px;font-weight:bold;letter-spacing:0.04em;text-transform:uppercase;color:${C.green}">Une grande équipe ?</p>
<p style="margin:0 0 4px;font-size:17px;font-weight:bold;color:${C.text}">${esc(x.team.name)} · ${esc(x.team.price)} / mois</p>
${x.team.lines.map((l) => `<p style="margin:0;font-size:14px;line-height:1.45;color:${C.text}">${esc(l)}</p>`).join('')}
</td>
<td class="col" width="200" valign="middle" style="padding:16px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:${C.green};border-radius:10px">
<a href="${esc(x.team.url)}" style="display:block;padding:13px 10px;font-family:${SANS};font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none">${esc(x.team.button)}</a>
</td></tr></table></td></tr></table>` : ''}
${x.extra ? p(x.extra, `font-size:14px;color:${C.soft}`) : ''}
<p style="margin:4px 0 0;font-family:${SANS};font-size:14px;color:${C.soft}">${esc(INCLUDED)}</p>
</td></tr>

<tr><td class="pad" style="padding:30px 40px 10px">
<p style="margin:0 0 14px;font-family:${SERIF};font-size:22px;font-weight:bold;color:${C.text}">Comment ça se passe</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${stepsRow}</table>
</td></tr>

<tr><td class="pad" style="padding:8px 40px 6px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line}"><tr><td style="padding-top:24px">${trustRow}</td></tr></table></td></tr>

<tr><td class="pad" style="padding:10px 40px 34px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F6F9F7;border-radius:12px"><tr><td style="padding:18px 20px">
${p(x.nothing, 'margin:0 0 12px')}
<p style="margin:0;font-family:${SANS};font-size:16px;line-height:1.5;color:${C.text}">À bientôt,<br><b>${esc(x.sign)}</b><br><span style="font-size:14px;color:${C.soft}">Éguilles, près d'Aix-en-Provence · <a href="mailto:${CONTACT}" style="color:${C.green}">${CONTACT}</a></span></p>
</td></tr></table>
</td></tr>

</table>

<table role="presentation" class="wrap" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:640px"><tr><td class="pad" style="padding:20px 40px 8px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.soft};text-align:center">
<p style="margin:0 0 6px">Vous préférez passer par l'appli ? <a href="${esc(d.appUrl)}" style="color:${C.green}">Ouvrez Vitrine</a>, puis Réglages et Mon abonnement.</p>
<p style="margin:0 0 6px">${esc(LEGAL)}</p>
<p style="margin:0 0 6px">${link(`${SITE}/conditions/`, 'Conditions')} · ${link(`${SITE}/confidentialite/`, 'Confidentialité')} · ${link(`${SITE}/mentions-legales/`, 'Mentions légales')}</p>
<p style="margin:0">${esc(x.why)}</p>
</td></tr></table>

</td></tr></table>
</body></html>`;
}
