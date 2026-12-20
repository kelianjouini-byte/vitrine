/**
 * Calendrier commercial français.
 *
 * Toutes les dates mobiles sont CALCULÉES pour chaque année (Pâques, fête des mères,
 * soldes...). Aucune date n'est codée en dur pour une année précise.
 * Ce fichier est volontairement « pur » (aucune dépendance React Native) pour être
 * testé facilement et réutilisé côté serveur (Edge Functions).
 */
import type { BusinessType, MyDate } from './types';

export type EventCategory = 'fete' | 'religieux' | 'commercial' | 'saison' | 'soldes' | 'ferie' | 'perso' | 'vacances' | 'pont' | 'repere';

export interface CommercialEvent {
  /** Identifiant unique : clé + année (ex. « noel-2026 »). */
  id: string;
  /** Clé stable d'une année sur l'autre (ex. « noel »). */
  key: string;
  name: string;
  date: Date;
  /** Dernier jour pour les événements qui durent (soldes). */
  endDate?: Date;
  category: EventCategory;
  emoji: string;
  description: string;
  /** Combien de jours avant faut-il prévenir le commerçant. */
  notifyDaysBefore: number;
  /** Idée de publication proposée au commerçant. */
  strategy: string;
  /** Métiers pour lesquels l'occasion est pertinente. 'all' = tout le monde. */
  relevantFor: BusinessType[] | 'all';
  /** Remarque éventuelle (exceptions territoriales...). */
  note?: string;
}

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** Dimanche de Pâques (algorithme de Meeus / Jones / Butcher, calendrier grégorien). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const dd = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - dd - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return d(year, month, day);
}

/** n-ième jour de semaine (0 = dimanche) d'un mois. n = -1 pour le dernier. */
export function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  if (n > 0) {
    const first = d(year, month, 1);
    const offset = (weekday - first.getDay() + 7) % 7;
    return d(year, month, 1 + offset + (n - 1) * 7);
  }
  const last = d(year, month + 1, 0);
  const offset = (last.getDay() - weekday + 7) % 7;
  return addDays(last, -offset);
}

/** Fête des mères : dernier dimanche de mai, décalée au 1er dimanche de juin si c'est la Pentecôte. */
export function mothersDay(year: number): Date {
  const lastSundayMay = nthWeekday(year, 5, 0, -1);
  const pentecost = addDays(easterSunday(year), 49);
  return sameDay(lastSundayMay, pentecost) ? nthWeekday(year, 6, 0, 1) : lastSundayMay;
}

/** Fête des pères : 3e dimanche de juin. */
export function fathersDay(year: number): Date {
  return nthWeekday(year, 6, 0, 3);
}

/** Black Friday : le lendemain du 4e jeudi de novembre. */
export function blackFriday(year: number): Date {
  return addDays(nthWeekday(year, 11, 4, 4), 1);
}

/** Épiphanie en France : dimanche entre le 2 et le 8 janvier. */
export function epiphany(year: number): Date {
  return nthWeekday(year, 1, 0, 1).getDate() === 1 ? d(year, 1, 8) : nthWeekday(year, 1, 0, 1);
}

/**
 * Soldes d'hiver (règle nationale depuis 2020, Code de commerce art. D310-15-2) :
 * 2e mercredi de janvier, avancé au 1er mercredi si le 2e tombe après le 12. Durée : 4 semaines.
 */
export function winterSales(year: number): { start: Date; end: Date } {
  let start = nthWeekday(year, 1, 3, 2);
  if (start.getDate() > 12) start = nthWeekday(year, 1, 3, 1);
  return { start, end: addDays(start, 27) };
}

/**
 * Soldes d'été : dernier mercredi de juin, avancé à l'avant-dernier si après le 28. Durée : 4 semaines.
 */
export function summerSales(year: number): { start: Date; end: Date } {
  let start = nthWeekday(year, 6, 3, -1);
  if (start.getDate() > 28) start = addDays(start, -7);
  return { start, end: addDays(start, 27) };
}

/**
 * Exceptions territoriales connues pour les soldes. Elles changent parfois par arrêté :
 * à vérifier chaque année (et à déplacer dans la table `commercial_events` côté serveur).
 */
const SALES_TERRITORY_NOTES: { prefixes: string[]; note: string }[] = [
  { prefixes: ['06'], note: "Alpes-Maritimes : les soldes d'été commencent en général début juillet." },
  { prefixes: ['20'], note: "Corse : les soldes d'été commencent en général mi-juillet." },
  { prefixes: ['54', '55', '57', '88'], note: "Lorraine : les soldes d'hiver commencent en général le 2 janvier." },
  { prefixes: ['971', '972', '973', '974', '975', '976'], note: "Outre-mer : les dates des soldes sont fixées localement." },
];

export function salesNoteFor(postalCode?: string): string | undefined {
  if (!postalCode) return undefined;
  return SALES_TERRITORY_NOTES.find((t) => t.prefixes.some((p) => postalCode.startsWith(p)))?.note;
}

export function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const FOOD: BusinessType[] = ['boulangerie', 'patisserie', 'chocolatier', 'epicerie', 'restaurant', 'caviste', 'traiteur'];
const FRESH: BusinessType[] = ['boucherie', 'poissonnerie', 'fromagerie', 'primeur'];
const GIFTS: BusinessType[] = ['fleuriste', 'chocolatier', 'patisserie', 'beaute', 'vetements', 'artisan', 'caviste', 'coiffure', 'bijouterie', 'cadeaux', 'chaussures', 'onglerie', 'librairie', 'epicerie'];
const RETAIL: BusinessType[] = ['vetements', 'chaussures', 'artisan', 'epicerie', 'beaute', 'bijouterie', 'cadeaux', 'jouets', 'opticien', 'jardinerie', 'autre'];
const SALES: BusinessType[] = ['vetements', 'chaussures', 'artisan', 'beaute', 'bijouterie', 'cadeaux'];
const BOOKINGS: BusinessType[] = ['coiffure', 'barbier', 'beaute', 'onglerie'];

/** Toutes les occasions d'une année civile. */
export function eventsForYear(year: number, postalCode?: string): CommercialEvent[] {
  const easter = easterSunday(year);
  const winter = winterSales(year);
  const summer = summerSales(year);
  const bf = blackFriday(year);
  const salesNote = salesNoteFor(postalCode);

  const list: Omit<CommercialEvent, 'id' | 'key'>[] = [
    { name: 'Nouvel An', date: d(year, 1, 1), category: 'fete', emoji: '🥂', description: 'Souhaitez une belle année à vos clients.', notifyDaysBefore: 3, strategy: 'Une photo de votre boutique et un mot de remerciement.', relevantFor: 'all' },
    { name: 'Épiphanie', date: epiphany(year), endDate: d(year, 1, 31), category: 'religieux', emoji: '👑', description: 'Le temps des galettes des rois, tout le mois de janvier.', notifyDaysBefore: 7, strategy: 'Montrez vos galettes et vos fèves.', relevantFor: ['boulangerie', 'patisserie', 'traiteur'] },
    { name: "Soldes d'hiver", date: winter.start, endDate: winter.end, category: 'soldes', emoji: '🏷️', description: '4 semaines de soldes.', notifyDaysBefore: 5, strategy: 'Annoncez vos soldes (avec vos vrais pourcentages).', relevantFor: SALES, note: salesNote },
    { name: 'Chandeleur', date: d(year, 2, 2), category: 'fete', emoji: '🥞', description: "C'est le jour des crêpes.", notifyDaysBefore: 5, strategy: 'Une photo de crêpes ou de vos produits pour les crêpes.', relevantFor: ['boulangerie', 'patisserie', 'epicerie', 'restaurant', 'fromagerie', 'bar'] },
    { name: 'Saint-Valentin', date: d(year, 2, 14), category: 'fete', emoji: '❤️', description: 'La fête des amoureux.', notifyDaysBefore: 10, strategy: 'Vos plus belles idées cadeaux.', relevantFor: [...GIFTS, 'restaurant', 'barbier', 'boulangerie'] },
    { name: 'Mardi Gras', date: addDays(easter, -47), category: 'fete', emoji: '🎭', description: 'Beignets et déguisements.', notifyDaysBefore: 5, strategy: 'Vos beignets ou une touche festive.', relevantFor: ['boulangerie', 'patisserie', 'restaurant', 'jouets'] },
    { name: 'Fête des grands-mères', date: nthWeekday(year, 3, 0, 1), category: 'fete', emoji: '👵', description: 'Le premier dimanche de mars : un cadeau pour mamie.', notifyDaysBefore: 7, strategy: 'Une idée cadeau douce et simple.', relevantFor: ['fleuriste', 'chocolatier', 'patisserie', 'boulangerie', 'beaute', 'bijouterie', 'cadeaux', 'onglerie', 'jardinerie'] },
    { name: 'Journée des droits des femmes', date: d(year, 3, 8), category: 'fete', emoji: '💜', description: 'Le 8 mars.', notifyDaysBefore: 5, strategy: 'Mettez en avant les femmes de votre équipe ou de vos producteurs.', relevantFor: ['fleuriste', 'beaute', 'onglerie', 'librairie'] },
    { name: 'Saint-Patrick', date: d(year, 3, 17), category: 'fete', emoji: '☘️', description: 'La fête irlandaise du 17 mars.', notifyDaysBefore: 5, strategy: 'Une ambiance verte et festive.', relevantFor: ['bar', 'restaurant'] },
    { name: 'Arrivée du printemps', date: d(year, 3, 20), category: 'saison', emoji: '🌷', description: 'Le printemps commence autour du 20 mars.', notifyDaysBefore: 5, strategy: 'Vos nouveautés de printemps.', relevantFor: ['fleuriste', 'jardinerie', 'vetements', 'chaussures', 'primeur', 'toilettage', 'opticien', 'pressing', 'cadeaux'] },
    { name: "Poisson d'avril", date: d(year, 4, 1), category: 'fete', emoji: '🐠', description: 'Le 1er avril.', notifyDaysBefore: 5, strategy: 'Vos poissons en chocolat ou un clin d\'œil amusant.', relevantFor: ['chocolatier', 'patisserie', 'boulangerie', 'poissonnerie'] },
    { name: 'Pâques', date: easter, category: 'religieux', emoji: '🐣', description: 'Chocolats et repas de famille.', notifyDaysBefore: 10, strategy: 'Vos créations de Pâques.', relevantFor: [...FOOD, ...FRESH, 'fleuriste', 'jouets'] },
    { name: 'Journée mondiale du livre', date: d(year, 4, 23), category: 'fete', emoji: '📖', description: 'Le 23 avril.', notifyDaysBefore: 5, strategy: 'Un coup de cœur de lecture.', relevantFor: ['librairie'] },
    { name: 'Fête du Travail', date: d(year, 5, 1), category: 'fete', emoji: '🌿', description: 'Le muguet porte-bonheur.', notifyDaysBefore: 5, strategy: 'Vos brins de muguet (ou un mot sur vos horaires si vous les avez précisés).', relevantFor: ['fleuriste', 'jardinerie'] },
    { name: 'Saint-Honoré', date: d(year, 5, 16), category: 'fete', emoji: '🥐', description: 'Le 16 mai, la fête des boulangers et pâtissiers.', notifyDaysBefore: 5, strategy: 'Montrez votre fournil et votre équipe.', relevantFor: ['boulangerie', 'patisserie'] },
    { name: 'Fête des mères', date: mothersDay(year), category: 'fete', emoji: '🌸', description: 'Gâtez toutes les mamans.', notifyDaysBefore: 12, strategy: 'Vos plus belles créations pour les mamans.', relevantFor: [...GIFTS, 'restaurant', 'jardinerie', 'traiteur', 'boulangerie'] },
    { name: 'Fête des pères', date: fathersDay(year), category: 'fete', emoji: '👔', description: 'Un cadeau pour papa.', notifyDaysBefore: 10, strategy: 'Une idée cadeau pour les papas.', relevantFor: ['caviste', 'chocolatier', 'patisserie', 'boulangerie', 'vetements', 'chaussures', 'coiffure', 'barbier', 'artisan', 'restaurant', 'epicerie', 'boucherie', 'fromagerie', 'bijouterie', 'cadeaux', 'librairie'] },
    { name: 'Fête de la musique', date: d(year, 6, 21), category: 'saison', emoji: '🎶', description: "Le premier soir de l'été.", notifyDaysBefore: 5, strategy: "Une ambiance d'été dans votre boutique.", relevantFor: ['restaurant', 'caviste', 'epicerie', 'bar'] },
    { name: "Soldes d'été", date: summer.start, endDate: summer.end, category: 'soldes', emoji: '☀️', description: '4 semaines de soldes.', notifyDaysBefore: 5, strategy: 'Annoncez vos soldes (avec vos vrais pourcentages).', relevantFor: SALES, note: salesNote },
    { name: 'Saint-Fiacre', date: d(year, 8, 30), category: 'fete', emoji: '🌻', description: 'Le 30 août, la fête des jardiniers.', notifyDaysBefore: 5, strategy: 'Vos plantes et vos conseils de fin d\'été.', relevantFor: ['jardinerie', 'fleuriste'] },
    { name: 'Rentrée', date: d(year, 9, 1), category: 'saison', emoji: '🎒', description: 'Nouvelle saison, nouvelles envies.', notifyDaysBefore: 7, strategy: 'Un nouveau look, une nouvelle collection.', relevantFor: [...BOOKINGS, 'vetements', 'chaussures', 'librairie', 'opticien', 'jouets', 'cordonnerie', 'pressing', 'tatoueur', 'autre'] },
    { name: 'Retour des huîtres', date: d(year, 9, 1), category: 'saison', emoji: '🦪', description: 'Les mois en « r » sont de retour.', notifyDaysBefore: 5, strategy: 'Votre premier arrivage de la saison.', relevantFor: ['poissonnerie', 'restaurant', 'caviste', 'traiteur'] },
    { name: 'Fête des grands-pères', date: nthWeekday(year, 10, 0, 1), category: 'fete', emoji: '👴', description: "Le premier dimanche d'octobre : un cadeau pour papi.", notifyDaysBefore: 7, strategy: 'Une idée cadeau pour les grands-pères.', relevantFor: ['caviste', 'chocolatier', 'librairie', 'cadeaux', 'fromagerie', 'epicerie', 'barbier'] },
    { name: 'Halloween', date: d(year, 10, 31), category: 'fete', emoji: '🎃', description: 'Citrouilles et bonbons.', notifyDaysBefore: 7, strategy: 'Une vitrine ou une création aux couleurs d\'Halloween.', relevantFor: ['patisserie', 'chocolatier', 'boulangerie', 'epicerie', 'primeur', 'jouets', 'onglerie', 'tatoueur', 'bar'] },
    { name: 'Toussaint', date: d(year, 11, 1), category: 'religieux', emoji: '🌼', description: 'Chrysanthèmes et compositions.', notifyDaysBefore: 10, strategy: 'Vos compositions pour la Toussaint.', relevantFor: ['fleuriste', 'jardinerie'] },
    { name: 'Movember', date: d(year, 11, 1), endDate: d(year, 11, 30), category: 'saison', emoji: '🥸', description: 'Le mois de la moustache.', notifyDaysBefore: 5, strategy: 'Vos plus belles moustaches et barbes.', relevantFor: ['barbier'] },
    { name: 'Beaujolais nouveau', date: nthWeekday(year, 11, 4, 3), category: 'saison', emoji: '🍇', description: 'Le 3e jeudi de novembre.', notifyDaysBefore: 7, strategy: 'Vos bouteilles et une idée d\'accord.', relevantFor: ['caviste', 'restaurant', 'epicerie', 'bar', 'fromagerie'] },
    { name: 'Black Friday', date: bf, category: 'commercial', emoji: '🛍️', description: 'Le grand jour des bonnes affaires.', notifyDaysBefore: 10, strategy: 'Seulement si vous faites une vraie offre : annoncez-la.', relevantFor: RETAIL },
    { name: 'Cyber Monday', date: addDays(bf, 3), category: 'commercial', emoji: '💻', description: 'Le lundi après le Black Friday.', notifyDaysBefore: 5, strategy: 'Rappelez vos offres si vous en avez.', relevantFor: ['vetements', 'artisan'] },
    { name: 'Saint-Nicolas', date: d(year, 12, 6), category: 'fete', emoji: '🎅', description: "Le 6 décembre, fêté surtout dans l'Est et le Nord.", notifyDaysBefore: 7, strategy: 'Vos pains d\'épices, chocolats ou cadeaux pour les enfants.', relevantFor: ['chocolatier', 'boulangerie', 'patisserie', 'jouets'] },
    { name: 'Noël', date: d(year, 12, 25), category: 'fete', emoji: '🎄', description: 'La période la plus importante de l\'année.', notifyDaysBefore: 21, strategy: 'Vos idées cadeaux et vos créations de fêtes.', relevantFor: 'all' },
    { name: 'Réveillon', date: d(year, 12, 31), category: 'fete', emoji: '🎉', description: 'La dernière soirée de l\'année.', notifyDaysBefore: 7, strategy: 'Tout pour une belle soirée.', relevantFor: [...FOOD, ...FRESH, 'fleuriste', 'bar', ...BOOKINGS] },
  ];

  return list.map((e) => ({ ...e, key: slug(e.name), id: `${slug(e.name)}-${year}` }));
}

/** Alsace et Moselle (57, 67, 68) : 2 jours fériés de plus (Vendredi saint, 26 décembre). */
const isAlsaceMoselle = (postalCode?: string) => !!postalCode && ['57', '67', '68'].some((p) => postalCode.startsWith(p));

/**
 * Les jours fériés d'une année (11 en France, 13 en Alsace-Moselle). Ils ne sont pas des « occasions » :
 * le planning demande au commerçant s'il est ouvert, et conseille de le dire à ses clients avant.
 */
export function holidaysForYear(year: number, postalCode?: string): CommercialEvent[] {
  const easter = easterSunday(year);
  const list: { name: string; date: Date }[] = [
    { name: 'Jour de l\'An', date: d(year, 1, 1) },
    ...(isAlsaceMoselle(postalCode) ? [{ name: 'Vendredi saint', date: addDays(easter, -2) }] : []),
    { name: 'Lundi de Pâques', date: addDays(easter, 1) },
    { name: '1er mai', date: d(year, 5, 1) },
    { name: '8 mai', date: d(year, 5, 8) },
    { name: 'Ascension', date: addDays(easter, 39) },
    { name: 'Lundi de Pentecôte', date: addDays(easter, 50) },
    { name: '14 juillet', date: d(year, 7, 14) },
    { name: '15 août', date: d(year, 8, 15) },
    { name: 'Toussaint', date: d(year, 11, 1) },
    { name: '11 novembre', date: d(year, 11, 11) },
    { name: 'Noël', date: d(year, 12, 25) },
    ...(isAlsaceMoselle(postalCode) ? [{ name: 'Saint-Étienne', date: d(year, 12, 26) }] : []),
  ];
  return list.map(({ name, date }) => ({
    id: `ferie-${slug(name)}-${year}`, key: `ferie-${slug(name)}`, name: `Jour férié : ${name}`, date, category: 'ferie',
    emoji: '', description: 'Vos clients se demandent si vous êtes ouvert.', notifyDaysBefore: 7,
    strategy: 'Dites-leur un ou deux jours avant si vous êtes ouvert ou fermé.', relevantFor: 'all',
  }));
}

/** Jours fériés à venir (aujourd'hui inclus) sur les `months` prochains mois. */
export function upcomingHolidays(from: Date = new Date(), months = 12, postalCode?: string): CommercialEvent[] {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const limit = new Date(today.getFullYear(), today.getMonth() + months, today.getDate());
  return [...holidaysForYear(today.getFullYear(), postalCode), ...holidaysForYear(today.getFullYear() + 1, postalCode)]
    .filter((e) => e.date >= today && e.date <= limit);
}

function slug(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/**
 * Métiers sans calendrier propre : ils reprennent les fêtes d'un métier proche
 * (ex. glacier → pâtisserie). Ajoutés le 27 nov. 2026.
 */
const CALENDAR_LIKE: Partial<Record<BusinessType, BusinessType>> = {
  glacier: 'patisserie',
  creperie: 'restaurant',
  pizzeria: 'restaurant',
  snack: 'restaurant',
  asiatique: 'restaurant',
  foodtruck: 'restaurant',
  salondethe: 'patisserie',
  torrefacteur: 'epicerie',
  bio: 'epicerie',
  tabac: 'cadeaux',
  parfumerie: 'beaute',
  spa: 'beaute',
  pharmacie: 'opticien',
  fitness: 'coiffure',
  yoga: 'coiffure',
  lingerie: 'vetements',
  modeenfant: 'vetements',
  friperie: 'vetements',
  mariage: 'vetements',
  mercerie: 'cadeaux',
  papeterie: 'librairie',
  disquaire: 'librairie',
  quincaillerie: 'jardinerie',
  sport: 'chaussures',
  telephonie: 'cadeaux',
  electromenager: 'cadeaux',
  meubles: 'cadeaux',
  artsdelatable: 'cadeaux',
  antiquaire: 'artisan',
  galerie: 'artisan',
  photographe: 'artisan',
  hotel: 'restaurant',
  garage: 'cordonnerie',
  autoecole: 'cordonnerie',
  immobilier: 'cordonnerie',
  batiment: 'cordonnerie',
  paysagiste: 'jardinerie',
};

/** Ce qui définit le calendrier d'un commerce : son métier, et ses occasions choisies s'il est hors liste. */
export type CalendarProfile = BusinessType | { businessType: BusinessType; occasionKeys?: string[]; myDates?: MyDate[] };

export function isRelevant(e: CommercialEvent, profile: CalendarProfile): boolean {
  const own = typeof profile === 'string' ? profile : profile.businessType;
  const like = CALENDAR_LIKE[own];
  const keys = typeof profile === 'string' ? undefined : profile.occasionKeys;
  if (e.relevantFor === 'all') return true;
  if (keys?.length) return keys.includes(e.key);
  return e.relevantFor.includes(own) || (like ? e.relevantFor.includes(like) : false) || own === 'autre';
}

/** Toutes les occasions possibles (une par clé), pour que l'IA choisisse celles d'un métier hors liste. */
export function occasionCatalog(year = new Date().getFullYear()): { key: string; name: string; description: string }[] {
  return eventsForYear(year).map((e) => ({ key: e.key, name: e.name, description: e.description }));
}

/** Occasions à venir (aujourd'hui inclus), filtrées par métier, sur les `months` prochains mois. */
export function upcomingEvents(profile: CalendarProfile, from: Date = new Date(), months = 12, postalCode?: string): CommercialEvent[] {
  const today = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const limit = new Date(today.getFullYear(), today.getMonth() + months, today.getDate());
  const mine = typeof profile === 'string' ? [] : myDateEvents(profile.myDates ?? [], today.getFullYear());
  return [...eventsForYear(today.getFullYear(), postalCode), ...eventsForYear(today.getFullYear() + 1, postalCode)]
    .filter((e) => isRelevant(e, profile))
    .concat(mine)
    .filter((e) => (e.endDate ?? e.date) >= today && e.date <= limit)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** « Mes dates à moi » : chaque date devient une occasion du commerçant (cette année et la suivante si elle revient). */
export function myDateEvents(dates: MyDate[], year: number): CommercialEvent[] {
  const out: CommercialEvent[] = [];
  for (const m of dates) {
    const years = m.year ? [m.year] : [year, year + 1];
    for (const y of years) {
      out.push({
        id: `perso-${m.id}-${y}`, key: `perso-${m.id}`, name: m.name, date: d(y, m.month, m.day), category: 'perso', emoji: '',
        description: 'Une date à vous, que vos clients ne connaissent pas encore.', notifyDaysBefore: 5,
        strategy: 'Parlez-en à vos clients quelques jours avant, puis le jour même.', relevantFor: 'all',
      });
    }
  }
  return out;
}

export function daysUntil(date: Date, from: Date = new Date()): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime();
  const b = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const shortMonth = (date: Date) => MONTHS[date.getMonth()].replace('.', '').toUpperCase();
export const longDate = (date: Date) => `${date.getDate()} ${MONTHS_LONG[date.getMonth()]}`;

export function inDaysLabel(n: number): string {
  if (n < 0) return 'En ce moment';
  if (n === 0) return "Aujourd'hui";
  if (n === 1) return 'Demain';
  return `Dans ${n} jours`;
}

// ---------------------------------------------------------------- Dates utiles
/*
 * Les « dates utiles » du planning : ce ne sont pas des fêtes, mais elles changent la vie d'un commerce.
 * - les vacances scolaires (selon la zone de la boutique, d'après son code postal) ;
 * - les ponts (un jour férié un mardi ou un jeudi : beaucoup partent en week-end prolongé) ;
 * - quelques repères : changement d'heure, fête des voisins, journées du patrimoine.
 * Fichier « pur » (testé avec node --test).
 */

export type SchoolZone = 'A' | 'B' | 'C';

/** Départements de chaque zone (académies, calendrier du ministère). La Corse suit la zone A. */
const ZONES: Record<SchoolZone, string[]> = {
  // Besançon, Bordeaux, Clermont-Ferrand, Dijon, Grenoble, Limoges, Lyon, Poitiers (+ Corse)
  A: ['25', '39', '70', '90', '24', '33', '40', '47', '64', '03', '15', '43', '63', '21', '58', '71', '89', '07', '26', '38', '73', '74', '19', '23', '87', '01', '42', '69', '16', '17', '79', '86', '20'],
  // Aix-Marseille, Amiens, Lille, Nancy-Metz, Nantes, Nice, Normandie, Orléans-Tours, Reims, Rennes, Strasbourg
  B: ['04', '05', '13', '84', '02', '60', '80', '59', '62', '54', '55', '57', '88', '44', '49', '53', '72', '85', '06', '83', '14', '27', '50', '61', '76', '18', '28', '36', '37', '41', '45', '08', '10', '51', '52', '22', '29', '35', '56', '67', '68'],
  // Créteil, Montpellier, Paris, Toulouse, Versailles
  C: ['77', '93', '94', '11', '30', '34', '48', '66', '75', '09', '12', '31', '32', '46', '65', '81', '82', '78', '91', '92', '95'],
};

/** Zone de vacances d'une boutique. null en outre-mer (calendriers locaux) ou sans code postal. */
export function schoolZone(postalCode?: string): SchoolZone | null {
  if (!postalCode || !/^\d{5}$/.test(postalCode) || postalCode.startsWith('97') || postalCode.startsWith('98')) return null;
  const dep = postalCode.slice(0, 2);
  return (Object.keys(ZONES) as SchoolZone[]).find((z) => ZONES[z].includes(dep)) ?? null;
}

type Period = { name: string; start: string; back: string } & Partial<Record<SchoolZone, { start: string; back: string }>>;
/**
 * Calendrier officiel (education.gouv.fr). `start` : premier jour de vacances (samedi) ; `back` : jour de la reprise.
 * À compléter chaque année quand le ministère publie l'année suivante.
 */
const SCHOOL_YEARS: Period[][] = [
  [
    { name: 'Vacances de la Toussaint', start: '2026-10-17', back: '2026-11-02' },
    { name: 'Vacances de Noël', start: '2026-12-19', back: '2027-01-04' },
    { name: "Vacances d'hiver", start: '', back: '', A: { start: '2027-02-13', back: '2027-03-01' }, B: { start: '2027-02-20', back: '2027-03-08' }, C: { start: '2027-02-06', back: '2027-02-22' } },
    { name: 'Vacances de printemps', start: '', back: '', A: { start: '2027-04-10', back: '2027-04-26' }, B: { start: '2027-04-17', back: '2027-05-03' }, C: { start: '2027-04-03', back: '2027-04-19' } },
    { name: "Vacances d'été", start: '2027-07-03', back: '2027-09-01' },
  ],
];

const parseDay = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

function info(name: string, date: Date, category: CommercialEvent['category'], description: string, strategy: string, endDate?: Date): CommercialEvent {
  const key = slug(name);
  return { id: `${key}-${date.getFullYear()}-${date.getMonth() + 1}`, key, name, date, endDate, category, emoji: '', description, notifyDaysBefore: 5, strategy, relevantFor: 'all' };
}

/** Vacances scolaires de la zone de la boutique (début = premier samedi, fin = veille de la reprise). */
export function schoolHolidays(postalCode?: string): CommercialEvent[] {
  const zone = schoolZone(postalCode);
  if (!zone) return [];
  return SCHOOL_YEARS.flat().map((p) => {
    const z = p[zone] ?? { start: p.start, back: p.back };
    const start = parseDay(z.start);
    const end = addDays(parseDay(z.back), -1);
    return info(p.name, start, 'vacances', `Jusqu'au ${end.getDate()} ${MONTHS_LONG[end.getMonth()]}. Les familles ont du temps : ce ne sont plus les mêmes clients, ni les mêmes heures.`,
      'Montrez ce qui plaît pendant les vacances : goûters, cadeaux, sorties en famille. Dites vos horaires si ils changent.', end);
  });
}

/** « Pont de l'Ascension », « Pont du 11 novembre »... */
function bridgeName(holiday: string): string {
  if (/^\d/.test(holiday)) return `Pont du ${holiday}`;
  if (holiday === "Jour de l'An") return "Pont du jour de l'An";
  if (/^[AEIOUÉ]/.test(holiday)) return `Pont de l'${holiday}`;
  if (holiday === 'Toussaint') return 'Pont de la Toussaint';
  return `Pont du ${holiday}`.replace('Pont du Noël', 'Pont de Noël').replace('Pont du Lundi', 'Pont du lundi');
}

/** Ponts : férié un mardi (pont le lundi) ou un jeudi (pont le vendredi). */
export function bridges(year: number, postalCode?: string): CommercialEvent[] {
  const out: CommercialEvent[] = [];
  for (const h of holidaysForYear(year, postalCode)) {
    const wd = h.date.getDay();
    if (wd !== 2 && wd !== 4) continue;
    const date = addDays(h.date, wd === 2 ? -1 : 1);
    out.push(info(bridgeName(h.name.replace(/^Jour férié : /, '')), date, 'pont',
      'Beaucoup de clients partent en week-end prolongé. Ceux qui restent cherchent ce qui est ouvert.',
      'Dites la veille si vous êtes ouvert ce jour-là, et à quelles heures.'));
  }
  return out;
}

const lastWeekday = (year: number, month: number, weekday: number) => {
  const d = new Date(year, month, 0);
  while (d.getDay() !== weekday) d.setDate(d.getDate() - 1);
  return d;
};

/** Repères de l'année : changement d'heure, fête des voisins (en général le dernier vendredi de mai), journées du patrimoine. */
export function landmarks(year: number): CommercialEvent[] {
  const sep = new Date(year, 8, 1);
  while (sep.getDay() !== 6) sep.setDate(sep.getDate() + 1);
  const patrimoine = addDays(sep, 14); // 3e samedi de septembre
  return [
    info("Passage à l'heure d'été", lastWeekday(year, 3, 0), 'repere', 'On avance d\'une heure : les soirées sont plus longues.', 'Annoncez vos horaires d\'été si vous fermez plus tard.'),
    info('Fête des voisins', lastWeekday(year, 5, 5), 'repere', 'En général le dernier vendredi de mai : le quartier se retrouve.', 'Proposez de quoi partager : apéritif, gâteaux, fleurs pour la table.'),
    info('Journées du patrimoine', patrimoine, 'repere', 'Le 3e week-end de septembre, on se promène en ville.', "Racontez l'histoire de votre boutique ou de votre savoir-faire."),
    info("Passage à l'heure d'hiver", lastWeekday(year, 10, 0), 'repere', 'On recule d\'une heure : il fait nuit plus tôt.', 'Rappelez vos horaires d\'hiver.'),
  ];
}

/** Toutes les dates utiles entre `from` et `months` mois plus tard (une période en cours est gardée). */
export function usefulDates(from: Date, months: number, postalCode?: string): CommercialEvent[] {
  const today = startOfDay(from);
  const limit = new Date(today.getFullYear(), today.getMonth() + months, today.getDate());
  const y = today.getFullYear();
  return [...schoolHolidays(postalCode), ...bridges(y, postalCode), ...bridges(y + 1, postalCode), ...landmarks(y), ...landmarks(y + 1)]
    .filter((e) => (e.endDate ?? e.date) >= today && e.date <= limit)
    .sort((a, b) => a.date.getTime() - b.date.getTime());
}
