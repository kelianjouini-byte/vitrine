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
}

export interface TrialEmail {
  subject: string;
  html: string;
  text: string;
}

/** Mentions légales en bas de chaque e-mail (identique au site, page Mentions légales). */
export const LEGAL = 'Vitrine · Kelian Jouini, entrepreneur individuel · 2245 route de Berre, 13510 Éguilles · SIREN 132 540 014 · TVA non applicable, art. 293 B du CGI';
export const CONTACT = 'contact@vitrineappli.fr';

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
        `Réservée aux premières boutiques : plus que ${d.founderLeft} place${d.founderLeft > 1 ? 's' : ''}.`,
        'Ce prix reste le vôtre tant que vous restez abonné.',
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
  const extra = extraShopsLine(d);
  const steps = [
    'Touchez le bouton de l\'offre qui vous convient.',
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
  const sign = 'Kelian, fondateur de Vitrine';
  const why = 'Vous recevez cet e-mail car vous avez créé un compte Vitrine.';

  const text = [
    hello, '', ...intro, '',
    ...offers.flatMap((o) => [`${o.name} : ${o.price} par mois`, ...o.lines.map((l) => `  ${l}`), `  ${o.button} : ${o.url}`, '']),
    ...(extra ? [extra, ''] : []),
    'Comment ça se passe :', ...steps.map((s, i) => `${i + 1}. ${s}`), '',
    'Paiement sécurisé', ...safety, '',
    nothing, '', `Une question ? Répondez simplement à cet e-mail, ou écrivez à ${CONTACT}. Je vous réponds moi-même.`, '', sign, '', `Vous préférez passer par l'appli ? ${d.appUrl} (Réglages, puis Mon abonnement)`, '',
    '--', LEGAL, why,
  ].join('\n');

  const GREEN = '#2F7658', TEXT = '#24332B', SOFT = '#758078', ORANGE = '#F2B66D';
  const p = (s: string, style = '') => `<p style="margin:0 0 14px;${style}">${esc(s)}</p>`;
  // Bouton en tableau : s'affiche aussi correctement dans Outlook.
  const button = (label: string, url: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:14px 0 0"><tr><td style="background:${GREEN};border-radius:12px"><a href="${esc(url)}" style="display:inline-block;padding:14px 26px;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:17px">${esc(label)}</a></td></tr></table>`;
  const offerCard = (o: OfferText) => `<div style="border:${o.highlight ? `2px solid ${ORANGE}` : '1px solid #DCEFE3'};${o.highlight ? 'background:#FFF8EE;' : ''}border-radius:14px;padding:18px 18px 20px;margin:0 0 14px">
<p style="margin:0 0 4px;font-weight:bold;font-size:18px">${esc(o.name)}</p>
<p style="margin:0 0 10px;font-size:22px;font-weight:bold;color:${GREEN}">${esc(o.price)} <span style="font-size:15px;font-weight:normal;color:${SOFT}">par mois</span></p>
${o.lines.map((l) => `<p style="margin:0 0 4px;font-size:15px;color:${TEXT}">${esc(l)}</p>`).join('')}
${button(o.button, o.url)}
</div>`;

  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(subject)}</title></head><body style="margin:0;background:#F8FAF7">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<div style="max-width:540px;margin:0 auto;padding:28px 16px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:17px;line-height:1.5;color:${TEXT}">
<p style="margin:0 0 22px;font-family:Georgia,serif;font-size:26px;font-weight:bold;color:${GREEN}">Vitrine</p>
<div style="background:#FFFFFF;border-radius:16px;padding:26px 20px">
${p(hello)}${intro.map((l) => p(l)).join('')}
<div style="margin:8px 0 0">${offers.map(offerCard).join('')}</div>
${extra ? p(extra, `font-size:15px;color:${SOFT}`) : ''}
<p style="margin:22px 0 8px;font-weight:bold">Comment ça se passe</p>
<ol style="margin:0 0 20px;padding-left:22px">${steps.map((s) => `<li style="margin:0 0 6px">${esc(s)}</li>`).join('')}</ol>
<div style="background:#DCEFE3;border-radius:12px;padding:16px 18px;margin:0 0 20px">
<p style="margin:0 0 6px;font-weight:bold;color:${GREEN}">Paiement sécurisé</p>
${safety.map((s) => `<p style="margin:0 0 6px;font-size:15px">${esc(s)}</p>`).join('')}
</div>
${p(nothing)}
<p style="margin:0 0 14px">Une question ? Répondez simplement à cet e-mail, ou écrivez à <a href="mailto:${CONTACT}" style="color:${GREEN}">${CONTACT}</a>. Je vous réponds moi-même.</p>
<p style="margin:0">${esc(sign)}</p>
</div>
<p style="margin:18px 0 6px;color:${SOFT};font-size:14px">Vous préférez passer par l'appli ? <a href="${esc(d.appUrl)}" style="color:${GREEN}">Ouvrez Vitrine</a>, puis Réglages et Mon abonnement.</p>
<p style="margin:0 0 4px;color:${SOFT};font-size:12px;line-height:1.5">${esc(LEGAL)}</p>
<p style="margin:0;color:${SOFT};font-size:12px">${esc(why)}</p>
</div></body></html>`;
  return { subject, html, text };
}
