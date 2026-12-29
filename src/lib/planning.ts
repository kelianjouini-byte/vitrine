/**
 * Planning de la semaine : ce que Vitrine conseille de publier chaque jour (post, story ou repos),
 * avec une idée précise, et les posts que le commerçant a préparés à l'avance.
 * Fichier « pur » (aucune dépendance React Native) : testé avec node --test.
 */
import type { CommercialEvent } from './events';
import type { Business, Post, PostIdea, PublicationResult, PostStatus } from './types';

/** « both » : un post ET une story (jours de fête). */
export type DayKind = 'post' | 'story' | 'both' | 'rest';

/** Ce que le commerçant a changé sur un jour : son propre choix, ou « une autre idée ». */
export interface DayChoice {
  kind?: DayKind;
  /** Nombre d'appuis sur « Une autre idée ». */
  shift?: number;
}
/** Choix du commerçant, rangés par jour (« 2026-11-06 »). */
export type PlanChoices = Record<string, DayChoice>;

export interface PlanDay {
  /** « 2026-11-06 » */
  key: string;
  date: Date;
  /** Le conseil de Vitrine pour ce jour. */
  advice: DayKind;
  /** Ce qui est retenu : le choix du commerçant, sinon le conseil. */
  kind: DayKind;
  /** Boutique fermée ce jour-là (réglage « Jours de fermeture »). */
  closed: boolean;
  /** L'idée du jour (l'idée de post quand c'est « Post + Story »). */
  idea: PostIdea | null;
  /** L'idée de story d'un jour « Post + Story ». */
  storyIdea: PostIdea | null;
  /** Fête du jour, ou fête à préparer (le dernier post avant elle). */
  occasion: CommercialEvent | null;
  /** C'est le jour même de la fête : Vitrine conseille un post et une story. */
  feteDay: boolean;
  /** Jour férié ce jour-là. */
  holiday: CommercialEvent | null;
  /** Jour férié à annoncer avec le post de ce jour (1 ou 2 jours avant). */
  announce: CommercialEvent | null;
  /** Dates utiles qui commencent ce jour-là : vacances scolaires, pont, changement d'heure... */
  dates: CommercialEvent[];
}

/** « 11 novembre », « Lundi de Pâques » (sans « Jour férié : »). */
export const holidayName = (h: CommercialEvent) => h.name.replace(/^Jour férié : /, '');
/** Réponse du commerçant pour un jour férié : ouvert, fermé, ou pas encore dit. */
export const holidayAnswer = (b: Business, h: CommercialEvent) => b.holidays?.[h.id];

/** Le texte à glisser dans le post qui annonce un jour férié (repris tel quel par l'IA, jamais inventé). */
export function holidayNote(b: Business, h: CommercialEvent): string | undefined {
  const a = holidayAnswer(b, h);
  if (!a) return undefined;
  const when = dayLabel(h.date).toLowerCase();
  if (!a.open) return `Fermé le ${when} (jour férié).`;
  return `Ouvert le ${when} (jour férié)${a.hours?.trim() ? `, ${a.hours.trim()}` : ''}.`;
}

/** Le jour où prévenir les clients : la veille du férié, sinon l'avant-veille si la boutique est fermée la veille. */
export function announceDate(b: Business, h: CommercialEvent): Date {
  const before = [1, 2].map((n) => new Date(h.date.getFullYear(), h.date.getMonth(), h.date.getDate() - n));
  return before.find((x) => !(b.closedDays ?? []).includes(weekday(x))) ?? before[0];
}

/** Idée du post qui prévient les clients, selon la réponse du commerçant. */
function announceIdea(b: Business, h: CommercialEvent): PostIdea {
  const name = holidayName(h);
  const a = holidayAnswer(b, h);
  if (!a) return { title: `Ouvert ou fermé le ${name} ?`, photo: 'Dites-le à Vitrine : on vous prépare le post pour prévenir vos clients.', why: 'Un jour férié, beaucoup de clients pensent que les commerces sont fermés.' };
  if (a.open) return { title: `Ouvert le ${name}`, photo: 'Votre devanture porte ouverte, ou vous souriant derrière le comptoir.', why: 'Un jour férié, beaucoup de clients pensent que les commerces sont fermés : dites-leur que vous êtes là.' };
  return { title: `Fermé le ${name}`, photo: 'Votre vitrine, ou un petit mot écrit à la main sur la porte.', why: 'Vos clients ne trouveront pas porte close, et reviendront un autre jour.' };
}

/** Noms des jours, du lundi (0) au dimanche (6). */
export const DAY_NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

/** Rythme conseillé : 3 posts et 2 stories par semaine. */
export const WEEK_GOAL = { post: 3, story: 2 } as const;
// Jours préférés, du meilleur au moins bon (0 = lundi) : le samedi pour les posts, le vendredi pour les stories.
const POST_DAYS = [5, 1, 3, 4, 2, 6, 0];
const STORY_DAYS = [4, 2, 6, 0, 1, 3, 5];

const pad = (n: number) => String(n).padStart(2, '0');
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}
/** Jour de la semaine avec lundi = 0. */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;

/** Lundi de la semaine de `d`, décalé de `offset` semaines. */
export function weekStart(d: Date, offset = 0): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekday(d) + offset * 7);
}

/** « Du 2 au 8 novembre », « Du 30 novembre au 6 décembre ». */
export function weekLabel(start: Date): string {
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
  const from = start.getMonth() === end.getMonth() ? `${start.getDate()}` : `${start.getDate()} ${MONTHS[start.getMonth()]}`;
  return `Du ${from} au ${end.getDate()} ${MONTHS[end.getMonth()]}`;
}

/** « Vendredi 6 novembre » */
export function dayLabel(d: Date): string {
  return `${DAY_NAMES[weekday(d)]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** Conseil de base de la semaine : 3 posts, 2 stories, les autres jours au repos. Les jours de fermeture restent au repos. */
export function weekRhythm(closedDays: number[] = [], sundayOpen = false): DayKind[] {
  const out: DayKind[] = Array(7).fill('rest');
  const open = (i: number) => !closedDays.includes(i) && out[i] === 'rest';
  for (const i of POST_DAYS.filter((i) => !closedDays.includes(i)).slice(0, WEEK_GOAL.post)) out[i] = 'post';
  // Commerces ouverts le dimanche matin (boulangerie, boucherie...) : une story le dimanche, leur grand jour.
  const storyDays = sundayOpen ? [6, ...STORY_DAYS.filter((i) => i !== 6)] : STORY_DAYS;
  for (const i of storyDays.filter(open).slice(0, WEEK_GOAL.story)) out[i] = 'story';
  return out;
}

/** Métiers souvent ouverts le dimanche matin (sauf si le commerçant a coché le dimanche comme jour de fermeture). */
const SUNDAY_TRADES: Business['businessType'][] = ['boulangerie', 'patisserie', 'chocolatier', 'boucherie', 'poissonnerie', 'fromagerie', 'primeur', 'restaurant'];

/** Idées de posts : simples, sans prix ni promotion inventés. */
function postIdeas(products: string[]): PostIdea[] {
  const p = (i: number) => products[i % Math.max(products.length, 1)]?.toLowerCase();
  return [
    { title: p(0) ? `À l'honneur : ${p(0)}` : 'Votre produit du moment', photo: p(0) ? `${products[0]}, de près, à la lumière du jour.` : 'Le produit que vous aimez le plus en ce moment, de près, à la lumière du jour.', why: 'Un beau produit en gros plan donne envie de passer vous voir.' },
    { title: 'Votre vitrine aujourd\'hui', photo: 'La devanture ou la vitrine, prise depuis le trottoir.', why: 'Les gens du quartier reconnaîtront la boutique en passant devant.' },
    { title: 'Votre savoir-faire', photo: 'Vos mains au travail : une préparation, un geste précis.', why: 'Les clients adorent voir le travail derrière ce qu\'ils achètent.' },
    { title: p(1) ? `Zoom sur ${p(1)}` : 'Un détail qui fait la différence', photo: p(1) ? `${products[1 % products.length]}, joliment présenté sur le comptoir.` : 'Un détail de la boutique que vos clients ne remarquent pas toujours.', why: 'Montrer la variété de la boutique donne des idées à vos clients.' },
    { title: 'La saison dans la boutique', photo: 'Ce qui change en ce moment chez vous avec la saison.', why: 'Vos clients voient que la boutique vit au rythme de l\'année.' },
    { title: 'L\'équipe', photo: 'Vous ou votre équipe, souriants, derrière le comptoir.', why: 'On fait plus facilement confiance à un visage qu\'on connaît.' },
  ];
}

/** Idées de stories : sur le vif, quelques secondes, se font le jour même. */
const STORY_IDEAS: PostIdea[] = [
  { title: 'Les coulisses du matin', photo: 'Filmez 5 secondes de la préparation avant l\'ouverture.', why: 'Les stories montrent la vie de la boutique, au jour le jour.' },
  { title: 'Une commande prête', photo: 'Une commande joliment emballée, juste avant qu\'elle parte.', why: 'Juste avant le week-end, beaucoup de monde regarde les stories.' },
  { title: 'Un nouvel arrivage', photo: 'Les produits qui viennent d\'arriver, en sortant du carton.', why: 'Vos clients aiment être les premiers au courant.' },
  { title: 'La boutique ouvre', photo: 'La porte qui s\'ouvre ou les lumières qui s\'allument.', why: 'Un petit bonjour du matin rappelle que vous êtes là.' },
  { title: 'Un geste de votre métier', photo: 'Filmez vos mains pendant 5 secondes, en plein travail.', why: 'C\'est court, vrai, et ça donne envie de vous rendre visite.' },
];

const splitProducts = (s?: string) => (s ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
/** Numéro de la semaine depuis 1970 : fait tourner les idées d'une semaine à l'autre. */
const weekIndex = (start: Date) => Math.floor(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) / (7 * 86_400_000));

/**
 * Les 7 jours de la semaine qui commence le lundi `start`, avec le conseil, l'idée et les choix du commerçant.
 * `events` : les fêtes à venir du commerce (upcomingEvents), pour préparer la prochaine.
 * `holidays` : les jours fériés (upcomingHolidays), annoncés aux clients 1 ou 2 jours avant.
 * `dates` : les dates utiles (usefulDates), montrées le jour où elles commencent.
 */
export function buildWeek(b: Business, start: Date, choices: PlanChoices, events: CommercialEvent[], holidays: CommercialEvent[] = [], dates: CommercialEvent[] = []): PlanDay[] {
  const closedDays = b.closedDays ?? [];
  const rhythm = weekRhythm(closedDays, SUNDAY_TRADES.includes(b.businessType));
  const pIdeas = postIdeas(splitProducts(b.specialties));
  const w = weekIndex(start);
  const days: PlanDay[] = rhythm.map((advice, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = dayKey(date);
    const choice = choices[key] ?? {};
    return { key, date, advice, kind: choice.kind ?? advice, closed: closedDays.includes(i), idea: null, storyIdea: null, occasion: null, feteDay: false, holiday: null, announce: null, dates: dates.filter((e) => dayKey(e.date) === key) };
  });

  // Le jour même d'une fête : un post ET une story, même si la boutique est fermée (le commerçant peut changer).
  for (const d of days) {
    const today = events.find((e) => dayKey(e.date) === d.key);
    if (!today) continue;
    const choice = choices[d.key] ?? {};
    d.advice = 'both';
    d.kind = choice.kind ?? 'both';
    d.occasion = today;
    d.feteDay = true;
    const post = { title: `C'est ${today.name} aujourd'hui`, photo: today.strategy, why: today.description };
    const story = { title: `${today.name} en direct`, photo: `Filmez 5 secondes de la boutique le jour de ${today.name}.`, why: 'Le jour même, vos clients regardent les stories pour savoir ce qui se passe près de chez eux.' };
    d.idea = d.kind === 'rest' ? null : d.kind === 'story' ? story : post;
    d.storyIdea = d.kind === 'both' ? story : null;
  }

  // Jours fériés : fermé ce jour-là (si le commerçant l'a dit), et un post 1 ou 2 jours avant pour prévenir les clients.
  for (const h of holidays) {
    const hk = dayKey(h.date);
    const day = days.find((d) => d.key === hk);
    if (day) {
      day.holiday = h;
      if (holidayAnswer(b, h)?.open === false && !day.feteDay && !choices[hk]?.kind) {
        day.advice = 'rest';
        day.kind = 'rest';
        day.idea = null;
      }
    }
    const target = days.find((d) => d.key === dayKey(announceDate(b, h)));
    if (!target || target.feteDay) continue;
    target.announce = h;
    target.advice = 'post';
    target.kind = choices[target.key]?.kind ?? 'post';
    target.idea = target.kind === 'rest' ? null : announceIdea(b, h);
  }

  // Fête dans les 3 semaines : on la prépare avec le dernier post de la semaine qui tombe avant elle.
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7 + 14);
  const isPrep = (d: PlanDay, e: CommercialEvent) => d.kind === 'post' && !d.feteDay && !d.announce && d.key < dayKey(e.date);
  const fete = events.find((e) => e.date >= start && e.date < end && days.some((d) => isPrep(d, e)));
  if (fete) {
    const target = [...days].reverse().find((d) => isPrep(d, fete));
    if (target && !(choices[target.key]?.shift)) {
      target.occasion = fete;
      target.idea = { title: `Préparer ${fete.name}`, photo: fete.strategy, why: fete.description };
    }
  }

  let nPost = 0;
  let nStory = 0;
  for (const d of days) {
    if (d.idea || d.kind === 'rest') continue;
    const shift = choices[d.key]?.shift ?? 0;
    if (d.kind === 'post' || d.kind === 'both') d.idea = pIdeas[(w * WEEK_GOAL.post + nPost++ + shift) % pIdeas.length];
    else d.idea = STORY_IDEAS[(w * WEEK_GOAL.story + nStory++ + shift) % STORY_IDEAS.length];
    if (d.kind === 'both') d.storyIdea = STORY_IDEAS[(w * WEEK_GOAL.story + nStory++ + shift) % STORY_IDEAS.length];
  }
  return days;
}

/** Posts et stories rangés sur un jour : prévus pour ce jour, ou publiés ce jour-là. */
export function postsOfDay(posts: Post[], key: string): Post[] {
  return posts.filter((p) =>
    (p.status === 'scheduled' && p.scheduledFor && dayKey(new Date(p.scheduledFor)) === key) ||
    ((p.status === 'published' || p.status === 'partially_published') && p.publishedAt && dayKey(new Date(p.publishedAt)) === key));
}

/** Combien de posts et de stories sont prêts ou publiés cette semaine. */
export function weekCount(posts: Post[], days: PlanDay[]): { post: number; story: number } {
  const list = days.flatMap((d) => postsOfDay(posts, d.key));
  return { post: list.filter((p) => p.kind !== 'story').length, story: list.filter((p) => p.kind === 'story').length };
}

/** Statut d'un post après une tentative de publication (Instagram et/ou Facebook). */
export function statusAfterPublish(publications: PublicationResult[]): PostStatus {
  // Envoi en cours en arrière-plan : le résultat arrivera du serveur.
  if (publications.some((x) => x.status === 'pending')) return 'publishing';
  const ok = publications.filter((x) => x.status === 'published').length;
  if (ok === publications.length) return 'published';
  if (ok > 0) return 'partially_published';
  return publications.every((x) => x.status === 'not_configured') ? 'draft' : 'failed';
}

/** Date et heure du rappel pour un jour du planning (à l'heure choisie dans les réglages). */
export function reminderDate(key: string, hour: number): Date {
  const d = parseDayKey(key);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, 0);
}

/** Heure prévue d'un post programmé : l'heure du rappel ; aujourd'hui, si elle est passée, tout de suite. */
export function scheduledTime(key: string, hour: number, now = new Date()): Date {
  const when = reminderDate(key, hour);
  return key === dayKey(now) && when < now ? now : when;
}

/** Les heures proposées quand on programme : le matin (l'heure des rappels, 9 h si elle est l'après-midi), midi, le soir. */
export function scheduleSlots(prefHour: number): { label: string; hour: number }[] {
  return [
    { label: 'Matin', hour: prefHour >= 6 && prefHour < 12 ? prefHour : 9 },
    { label: 'Midi', hour: 12 },
    { label: 'Soir', hour: 18 },
  ];
}

/**
 * Les heures encore possibles ce jour-là : toutes pour un jour à venir ; aujourd'hui, seulement
 * celles qui ne sont pas passées (au moins 10 minutes d'avance : photo le matin, post à midi ou le soir).
 */
export function slotsLeft<T extends { hour: number }>(slots: T[], key: string, now: Date = new Date(), marginMinutes = 10): T[] {
  if (key !== dayKey(now)) return slots;
  const minutes = now.getHours() * 60 + now.getMinutes() + marginMinutes;
  return slots.filter((s) => s.hour * 60 > minutes);
}

/** L'heure d'un post programmé, en clair : « 12 h », « 9 h 30 ». */
export function hourLabel(d: Date): string {
  return d.getMinutes() ? `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}` : `${d.getHours()} h`;
}

/**
 * Le rappel d'un post programmé.
 * - « Il part tout seul » : un petit mot avant (à l'heure des rappels, ou 1 h avant s'il part plus tôt), rien à faire ;
 * - « Je le publie moi-même » : à l'heure prévue, « appuyez sur Publier ».
 */
export function readyReminder(p: Post, key: string, hour: number, now: Date = new Date()): PlanReminder | null {
  const at = p.scheduledFor ? new Date(p.scheduledFor) : reminderDate(key, hour);
  const what = p.mediaType === 'video' ? 'Reel' : 'post';
  if (p.autoPublish) {
    const morning = reminderDate(key, hour);
    const oneHourBefore = new Date(at.getTime() - 3_600_000);
    const date = morning < oneHourBefore ? morning : oneHourBefore;
    if (date <= now) return null;
    return { date, day: key, title: `Votre ${what} part tout seul à ${hourLabel(at)}`, body: 'Rien à faire. Pour le changer ou le publier vous-même, ouvrez Vitrine.' };
  }
  if (at <= now) return null;
  return { date: at, day: key, title: `Votre ${what} du jour est prêt`, body: 'Il ne reste qu\'à appuyer sur « Publier ». Ouvrez Vitrine.' };
}

export interface PlanReminder {
  date: Date;
  title: string;
  body: string;
  day: string;
}

/**
 * Rappels du planning pour les `days` prochains jours, un par jour au plus :
 * « Votre post est prêt » quand un post a été préparé, sinon l'idée du jour (post ou story).
 */
export function planReminders(b: Business, posts: Post[], choices: PlanChoices, events: CommercialEvent[], hour: number, now: Date = new Date(), days = 14, holidays: CommercialEvent[] = []): PlanReminder[] {
  const out: PlanReminder[] = [];
  const first = weekStart(now);
  const weeks = [0, 1, 2].flatMap((w) => buildWeek(b, weekStart(first, w), choices, events, holidays));
  const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  for (const d of weeks) {
    const date = reminderDate(d.key, hour);
    const mine = postsOfDay(posts, d.key);
    const ready = mine.find((p) => p.status === 'scheduled');
    if (ready) {
      const r = readyReminder(ready, d.key, hour, now);
      if (r && r.date < limit) out.push(r);
      continue;
    }
    if (date <= now || date >= limit) continue;
    if (d.kind !== 'rest' && d.idea && !mine.length) {
      const title = d.announce
        ? (holidayAnswer(b, d.announce) ? `Prévenez vos clients pour le ${holidayName(d.announce)}` : `Le ${holidayName(d.announce)} est férié : êtes-vous ouvert ?`)
        : d.kind === 'both'
        ? (d.occasion ? `C'est ${d.occasion.name} : un post et une story` : 'Aujourd\'hui : un post et une story')
        : d.kind === 'story' ? 'Idée de story du jour' : 'Idée de post du jour';
      out.push({ date, day: d.key, title, body: `${d.idea.title} : ${d.idea.photo}` });
    }
  }
  // Une semaine avant chaque jour férié sans réponse : « Êtes-vous ouvert ? » (un seul rappel par jour).
  for (const h of holidays) {
    if (holidayAnswer(b, h)) continue;
    const date = new Date(h.date.getFullYear(), h.date.getMonth(), h.date.getDate() - 7, hour, 0);
    if (date <= now) continue;
    // La question passe avant l'idée du jour, mais jamais avant « Votre post est prêt ».
    const same = out.findIndex((r) => dayKey(r.date) === dayKey(date));
    if (same >= 0 && out[same].title.startsWith('Votre ')) continue;
    if (same >= 0) out.splice(same, 1);
    out.push({ date, day: dayKey(h.date), title: `Le ${holidayName(h)} est férié`, body: 'Êtes-vous ouvert ce jour-là ? Dites-le à Vitrine : on prévient vos clients.' });
  }
  return out;
}
