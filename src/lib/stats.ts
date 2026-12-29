/**
 * Statistiques des posts (likes, commentaires, vues, personnes touchées), lues chez Instagram et Facebook.
 * Fichier « pur » (aucune dépendance React Native) : testé avec node --test.
 * Règle d'or : un chiffre que Meta ne donne pas reste null, il n'est jamais estimé.
 */
import type { Platform, Post } from './types';

export interface Stats {
  likes: number | null;
  comments: number | null;
  views: number | null;
  reach: number | null;
}

/** Chiffres d'un post, réseau par réseau. */
export type PostStats = Partial<Record<Platform, Stats>>;
/** Tous les posts : identifiant du post -> ses chiffres. */
export type StatsMap = Record<string, PostStats>;

const add = (a: number | null, b: number | null) => (a === null ? b : b === null ? a : a + b);

/** Instagram + Facebook réunis. null si aucun réseau n'a donné ce chiffre. */
export function totalOf(s: PostStats | undefined): Stats {
  const out: Stats = { likes: null, comments: null, views: null, reach: null };
  for (const p of Object.values(s ?? {})) {
    if (!p) continue;
    out.likes = add(out.likes, p.likes);
    out.comments = add(out.comments, p.comments);
    out.views = add(out.views, p.views);
    out.reach = add(out.reach, p.reach);
  }
  return out;
}

/** Au moins un chiffre connu pour ce post ? */
export const hasStats = (s: Stats) => s.likes !== null || s.comments !== null || s.views !== null || s.reach !== null;

/** Somme d'un chiffre (j'aime, commentaires, vues, personnes touchées) sur une liste de posts. null si aucun chiffre connu. */
export function sumOf(posts: Post[], stats: StatsMap, key: keyof Stats): number | null {
  return posts.reduce<number | null>((sum, p) => add(sum, totalOf(stats[p.id])[key]), null);
}

/** Personnes touchées sur une liste de posts (somme). null si aucun chiffre connu. */
export const reachOf = (posts: Post[], stats: StatsMap) => sumOf(posts, stats, 'reach');

/** Vues sur une liste de posts (somme). null si aucun chiffre connu. */
export const viewsOf = (posts: Post[], stats: StatsMap) => sumOf(posts, stats, 'views');

/**
 * Le post préféré des clients : le plus de likes + commentaires, puis le plus de vues.
 * null si aucun post n'a de chiffre, ou si tous sont à zéro (rien à mettre en avant).
 */
export function bestPost(posts: Post[], stats: StatsMap): { post: Post; stats: Stats } | null {
  let best: { post: Post; stats: Stats; score: number; views: number } | null = null;
  for (const post of posts) {
    const s = totalOf(stats[post.id]);
    if (!hasStats(s)) continue;
    const score = (s.likes ?? 0) + (s.comments ?? 0);
    const views = s.views ?? s.reach ?? 0;
    if (score === 0 && views === 0) continue;
    if (!best || score > best.score || (score === best.score && views > best.views)) best = { post, stats: s, score, views };
  }
  return best ? { post: best.post, stats: best.stats } : null;
}

/** « 1 234 » (espace fine des milliers, à la française). */
// Espace insécable normale : l'espace fine de toLocaleString (U+202F) n'existe pas dans nos polices et disparaît (« 1604 »).
export const formatCount = (n: number) => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');

/** « 3 j'aime · 1 commentaire · 42 vues » — seulement les chiffres connus. */
export function statsLine(s: Stats): string {
  const parts: string[] = [];
  if (s.likes !== null) parts.push(`${formatCount(s.likes)} j'aime`);
  if (s.comments !== null) parts.push(`${formatCount(s.comments)} ${s.comments > 1 ? 'commentaires' : 'commentaire'}`);
  if (s.views !== null) parts.push(`${formatCount(s.views)} ${s.views > 1 ? 'vues' : 'vue'}`);
  return parts.join(' · ');
}

/**
 * Chiffres déjà vus par le commerçant : posts -> j'aime, commentaires, vues (Instagram + Facebook réunis).
 * Gardé sur le téléphone quand il quitte « Mon bilan » : la pastille verte ne montre que ce qui a bougé depuis.
 */
export type SeenStats = Record<string, { likes: number; comments: number; views: number }>;

export function seenOf(stats: StatsMap): SeenStats {
  const out: SeenStats = {};
  for (const [id, s] of Object.entries(stats)) {
    const t = totalOf(s);
    if (hasStats(t)) out[id] = { likes: t.likes ?? 0, comments: t.comments ?? 0, views: t.views ?? 0 };
  }
  return out;
}

export interface News { likes: number; comments: number; views: number }

/**
 * Ce qui a bougé depuis la dernière visite du bilan. Rien la toute 1re fois (seen = null) :
 * on ne fait pas apparaître d'un coup tous les j'aime passés comme « nouveaux ».
 * Un chiffre qui baisse (j'aime retiré) compte 0, jamais en négatif.
 */
export function newsSince(stats: StatsMap, seen: SeenStats | null): News {
  const out: News = { likes: 0, comments: 0, views: 0 };
  if (!seen) return out;
  for (const [id, now] of Object.entries(seenOf(stats))) {
    const before = seen[id] ?? { likes: 0, comments: 0, views: 0 };
    out.likes += Math.max(0, now.likes - before.likes);
    out.comments += Math.max(0, now.comments - before.comments);
    out.views += Math.max(0, now.views - before.views);
  }
  return out;
}

/** Le chiffre de la pastille verte : les nouveaux j'aime et commentaires (les vues bougent tout le temps, elles n'allument rien). */
export const newsBadge = (n: News) => n.likes + n.comments;

/** « +18 % » quand les vues montent par rapport au mois d'avant ; rien sinon (pas de chiffre décourageant ni inventé). */
export function viewsTrend(now: number | null, before: number | null): string | null {
  if (now === null || before === null || before <= 0 || now <= before) return null;
  return `+${Math.round(((now - before) / before) * 100)}\u00a0%`;
}
