
/**
 * Thèmes de fêtes : l'accueil change un peu de déco selon la période (Noël, Pâques, Halloween...).
 * Petites touches qui parlent à tous les métiers ; le vert de Vitrine reste la base.
 * Le commerçant peut tout enlever dans Réglages (« Décorations de fêtes »).
 */
export type SeasonId =
  | 'noel' | 'nouvel-an' | 'saint-valentin' | 'paques' | 'muguet' | 'fete-des-meres' | 'fete-des-peres'
  | 'musique' | 'ete' | '14-juillet' | 'automne' | 'halloween' | 'black-friday';

export interface Season {
  id: SeasonId;
  /** Remplace « Bonjour » en haut de l'accueil (« Joyeux Noël Christelle »). Absent : « Bonjour ». */
  greeting?: string;
  /** Couleurs des 4 reflets du fond (vert, pêche, vert, pêche), teintées pour la fête. */
  blobs: [string, string, string, string];
}

export const SEASONS: Record<SeasonId, Season> = {
  noel: { id: 'noel', greeting: 'Joyeux Noël', blobs: ['#C9E3D2', '#F4D3A6', '#CFE6D8', '#F1CFC4'] },
  'nouvel-an': { id: 'nouvel-an', greeting: 'Bonne année', blobs: ['#E9E1C6', '#F3DDA6', '#E3E8D5', '#F1E2BC'] },
  'saint-valentin': { id: 'saint-valentin', blobs: ['#F5D5D6', '#F6C7C3', '#E3ECE5', '#F7DCD4'] },
  paques: { id: 'paques', greeting: 'Joyeuses Pâques', blobs: ['#F4EDC0', '#E5DCF2', '#D3EBDD', '#F6DCC8'] },
  muguet: { id: 'muguet', greeting: 'Joli mois de mai', blobs: ['#D6EDDD', '#EAF1D8', '#CFE6D8', '#EEF3E2'] },
  'fete-des-meres': { id: 'fete-des-meres', blobs: ['#F6D9DD', '#F7DEC8', '#E3ECE5', '#F4D4DB'] },
  'fete-des-peres': { id: 'fete-des-peres', blobs: ['#D6E1EB', '#E8DCC6', '#D3E6DB', '#DFE5EE'] },
  musique: { id: 'musique', blobs: ['#E2DAF0', '#F6D4BE', '#D3EBDD', '#EBDDF1'] },
  ete: { id: 'ete', greeting: 'Bel été', blobs: ['#CFEAE3', '#F8DE9E', '#CDE9E6', '#F7D9A8'] },
  '14-juillet': { id: '14-juillet', blobs: ['#D6E0EE', '#F4D2CC', '#D3E6DB', '#E4E7F0'] },
  automne: { id: 'automne', greeting: 'Belle rentrée', blobs: ['#E3E6CC', '#F3CFA2', '#D7E6D2', '#F1D2B6'] },
  halloween: { id: 'halloween', greeting: 'Joyeux Halloween', blobs: ['#E3DCEB', '#F5C79A', '#D7E6DA', '#EBD6E4'] },
  'black-friday': { id: 'black-friday', blobs: ['#DDE3DE', '#EAD9B8', '#D3E6DB', '#E6E2D8'] },
};

const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);
const addDays = (date: Date, n: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

/** Les fêtes qui changent de date chaque année (calculées dans events.ts). */
export interface MovingDates {
  easter: Date;
  mothers: Date;
  fathers: Date;
  blackFriday: Date;
}

/** Périodes de l'année, de la plus précise à la plus large : la première qui contient la date gagne. */
function windows(y: number, { easter, mothers, fathers, blackFriday }: MovingDates): [SeasonId, Date, Date][] {
  return [
    ['halloween', day(y, 10, 25), day(y, 10, 31)],
    ['black-friday', addDays(blackFriday, -6), blackFriday],
    ['noel', day(y, 12, 1), day(y, 12, 26)],
    ['nouvel-an', day(y, 12, 27), day(y, 12, 31)],
    ['nouvel-an', day(y, 1, 1), day(y, 1, 6)],
    ['saint-valentin', day(y, 2, 1), day(y, 2, 14)],
    ['paques', addDays(easter, -14), addDays(easter, 1)],
    ['fete-des-meres', addDays(mothers, -13), mothers],
    ['fete-des-peres', addDays(fathers, -13), fathers],
    ['muguet', day(y, 4, 25), day(y, 5, 1)],
    ['musique', day(y, 6, 15), day(y, 6, 21)],
    ['14-juillet', day(y, 7, 8), day(y, 7, 14)],
    ['ete', day(y, 6, 22), day(y, 8, 31)],
    ['automne', day(y, 9, 1), day(y, 10, 24)],
  ];
}

/** Le thème du jour, ou null en dehors des périodes de fête (l'accueil habituel). */
export function seasonFor(date: Date, movingDates: (year: number) => MovingDates): Season | null {
  const today = day(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const hit = windows(date.getFullYear(), movingDates(date.getFullYear())).find(([, from, to]) => today >= from && today <= to);
  return hit ? SEASONS[hit[0]] : null;
}

/** Noël a 3 versions (guirlande, neige, sapin) : on passe à la suivante à chaque ouverture de l'appli. */
export const NOEL_VARIANTS = 3;
export function noelVariant(launches: number): number {
  return ((launches % NOEL_VARIANTS) + NOEL_VARIANTS) % NOEL_VARIANTS;
}
