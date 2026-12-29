// Appels à l'API officielle Meta Graph (Facebook + Instagram). Aucune API non officielle.
import { env, HttpError } from './http.ts';
import { type IgItem, publishedSince, publishWithoutDuplicate, sameCaptionRecently } from './igPublish.ts';

export const GRAPH_VERSION = env('META_GRAPH_VERSION') ?? 'v23.0';
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

/**
 * Permissions demandées : uniquement celles que Meta a approuvées (revue d'app, 26 déc. 2026).
 * Une permission non approuvée ne peut pas être donnée par un commerçant sans rôle dans l'appli Meta.
 */
export const META_SCOPES = [
  'pages_show_list',
  'pages_read_engagement',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
  'business_management',
  // Statistiques (bilan du mois) et nombre de commentaires.
  // pages_read_user_content retirée : refusée par Meta, et inutile (les compteurs passent par pages_read_engagement).
  'read_insights',
  'instagram_manage_insights',
  // Répondre aux commentaires (pages_manage_engagement, instagram_manage_comments) :
  // à rajouter le jour où la fonction existe, Meta refuse une permission non utilisée.
];

export function metaConfig() {
  const appId = env('META_APP_ID');
  const appSecret = env('META_APP_SECRET');
  if (!appId || !appSecret || !env('TOKEN_ENCRYPTION_KEY')) {
    throw new HttpError(503, 'meta_not_configured', 'La connexion Meta n\'est pas encore configurée.');
  }
  return { appId, appSecret };
}

export class MetaError extends Error {
  constructor(public code: number | undefined, public subcode: number | undefined, message: string, public tokenInvalid: boolean) {
    super(message);
  }
}

export async function graph<T>(path: string, params: Record<string, string>, method: 'GET' | 'POST' = 'GET'): Promise<T> {
  const url = new URL(`${GRAPH}/${path.replace(/^\//, '')}`);
  let body: URLSearchParams | undefined;
  if (method === 'GET') Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  else body = new URLSearchParams(params);
  const res = await fetch(url, { method, body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const e = data.error ?? {};
    // 190 = jeton invalide/expiré ; 10 / 200-299 = permission manquante
    const tokenInvalid = e.code === 190 || e.code === 102;
    throw new MetaError(e.code, e.error_subcode, e.message ?? `Erreur Meta ${res.status}`, tokenInvalid);
  }
  return data as T;
}

/** Message simple pour le commerçant à partir d'une erreur Meta. */
export function friendlyMetaError(e: unknown): string {
  if (e instanceof MetaError) {
    if (e.tokenInvalid) return 'Votre compte doit être reconnecté.';
    if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) return 'Trop de publications en peu de temps. Réessayez plus tard.';
    if (e.code === 10 || (e.code && e.code >= 200 && e.code < 300)) return 'Vitrine n\'a pas l\'autorisation de publier. Reconnectez votre compte.';
    if (e.code === 9004 || e.code === 36003) return 'La photo ou la vidéo n\'a pas été acceptée (format ou taille).';
    if (e.code === 9007) return 'Instagram n\'était pas encore prêt. Réessayez dans quelques minutes.';
  }
  return 'La publication a échoué. Réessayez.';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Meta dit-il que les clés sont posées ? (sans rien lever : sert au bouton « Connecter »). */
export function metaReady(): boolean {
  return !!(env('META_APP_ID') && env('META_APP_SECRET') && env('TOKEN_ENCRYPTION_KEY'));
}

/** Attend qu'Instagram ait fini de préparer un conteneur (photo, carrousel ou vidéo, plus longue). */
async function waitContainer(id: string, token: string, tries = 10, pause = 1500) {
  for (let i = 0; i < tries; i++) {
    const s = await graph<{ status_code: string }>(id, { fields: 'status_code', access_token: token });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new MetaError(9004, undefined, `conteneur ${s.status_code}`, false);
    await sleep(pause);
  }
  // Pas encore prêt : on tente quand même la publication, Meta dira si c'est trop tôt.
}

/**
 * Publie un conteneur Instagram sans jamais créer de doublon (voir igPublish.ts) :
 * sur l'erreur 9007, nouvel essai avec le même conteneur ; s'il est déjà en ligne, on le retrouve.
 */
async function publishContainer(
  igUserId: string, containerId: string, token: string,
  opts: { tries?: number; pause?: number; edge?: 'media' | 'stories'; since: number },
): Promise<{ id: string }> {
  return publishWithoutDuplicate({
    publish: () => graph<{ id: string }>(`${igUserId}/media_publish`, { creation_id: containerId, access_token: token }, 'POST'),
    codeOf: (e) => (e instanceof MetaError ? e.code : undefined),
    status: async () => (await graph<{ status_code?: string }>(containerId, { fields: 'status_code', access_token: token })).status_code,
    findPublished: async () => publishedSince((await graph<{ data?: IgItem[] }>(`${igUserId}/${opts.edge ?? 'media'}`, { fields: 'id,timestamp', limit: '5', access_token: token })).data ?? [], opts.since),
    fail: (what, st) => what === 'rejected' ? new MetaError(9004, undefined, `conteneur ${st}`, false) : new MetaError(9007, undefined, 'conteneur publié mais introuvable', false),
    sleep, tries: opts.tries, pause: opts.pause,
  });
}

/** Avant de renvoyer un post ou un Reel déjà tenté : est-il en fait déjà sur Instagram ? */
async function findInstagramDuplicate(igUserId: string, token: string, caption: string): Promise<{ id: string; url: string | null } | null> {
  const r = await graph<{ data?: IgItem[] }>(`${igUserId}/media`, { fields: 'id,caption,timestamp,permalink', limit: '10', access_token: token }).catch(() => null);
  return r ? sameCaptionRecently(r.data ?? [], caption, Date.now()) : null;
}

/**
 * Instagram : conteneur média -> attente -> publication -> lien.
 * Plusieurs photos : un conteneur par photo (« élément de carrousel »), puis un conteneur CAROUSEL qui les regroupe.
 */
export async function publishInstagram(igUserId: string, token: string, imageUrls: string[], caption: string, again = false) {
  if (again) {
    const dup = await findInstagramDuplicate(igUserId, token, caption);
    if (dup) return dup;
  }
  const since = Date.now();
  let containerId: string;
  if (imageUrls.length === 1) {
    containerId = (await graph<{ id: string }>(`${igUserId}/media`, { image_url: imageUrls[0], caption, access_token: token }, 'POST')).id;
  } else {
    const children: string[] = [];
    for (const url of imageUrls) {
      children.push((await graph<{ id: string }>(`${igUserId}/media`, { image_url: url, is_carousel_item: 'true', access_token: token }, 'POST')).id);
    }
    for (const id of children) await waitContainer(id, token);
    containerId = (await graph<{ id: string }>(`${igUserId}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption, access_token: token }, 'POST')).id;
  }
  await waitContainer(containerId, token);
  const published = await publishContainer(igUserId, containerId, token, { since });
  const info = await graph<{ permalink?: string }>(published.id, { fields: 'permalink', access_token: token }).catch(() => ({ permalink: undefined }));
  return { id: published.id, url: info.permalink ?? null };
}

/**
 * Facebook : photo publiée sur la Page autorisée.
 * Plusieurs photos : chaque photo est envoyée sans être publiée, puis un seul post les rassemble.
 */
export async function publishFacebook(pageId: string, pageToken: string, imageUrls: string[], message: string) {
  if (imageUrls.length === 1) {
    const res = await graph<{ id: string; post_id?: string }>(`${pageId}/photos`, { url: imageUrls[0], message, published: 'true', access_token: pageToken }, 'POST');
    const postId = res.post_id ?? res.id;
    return { id: postId, url: `https://www.facebook.com/${postId}` };
  }
  const params: Record<string, string> = { message, access_token: pageToken };
  for (const [i, url] of imageUrls.entries()) {
    const photo = await graph<{ id: string }>(`${pageId}/photos`, { url, published: 'false', access_token: pageToken }, 'POST');
    params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: photo.id });
  }
  const res = await graph<{ id: string }>(`${pageId}/feed`, params, 'POST');
  return { id: res.id, url: `https://www.facebook.com/${res.id}` };
}

// ------------------------------------------------------------------ Stories

export type StoryMedia = { kind: 'photo' | 'video'; url: string };

/** Instagram : story photo ou vidéo (media_type STORIES), puis publication. Une story n'a pas de lien public. */
export async function publishInstagramStory(igUserId: string, token: string, media: StoryMedia) {
  const since = Date.now();
  const params: Record<string, string> = { media_type: 'STORIES', access_token: token };
  params[media.kind === 'video' ? 'video_url' : 'image_url'] = media.url;
  const container = await graph<{ id: string }>(`${igUserId}/media`, params, 'POST');
  // Une vidéo peut demander jusqu'à ~1 min de préparation chez Instagram.
  await waitContainer(container.id, token, media.kind === 'video' ? 45 : 10);
  const published = await publishContainer(igUserId, container.id, token, { edge: 'stories', since });
  return { id: published.id, url: null };
}

/**
 * Facebook : story de Page.
 * Photo : photo envoyée sans être publiée, puis /photo_stories.
 * Vidéo : 3 temps (start -> Meta va chercher le fichier à notre adresse -> finish).
 */
export async function publishFacebookStory(pageId: string, pageToken: string, media: StoryMedia) {
  if (media.kind === 'photo') {
    const photo = await graph<{ id: string }>(`${pageId}/photos`, { url: media.url, published: 'false', access_token: pageToken }, 'POST');
    const res = await graph<{ post_id?: string }>(`${pageId}/photo_stories`, { photo_id: photo.id, access_token: pageToken }, 'POST');
    return { id: res.post_id ?? photo.id, url: null };
  }
  const start = await graph<{ video_id: string; upload_url?: string }>(`${pageId}/video_stories`, { upload_phase: 'start', access_token: pageToken }, 'POST');
  const uploadUrl = start.upload_url ?? `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${start.video_id}`;
  const up = await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `OAuth ${pageToken}`, file_url: media.url } });
  const upData = await up.json().catch(() => ({}));
  if (!up.ok || upData.error || upData.success === false) {
    const e = upData.error ?? {};
    throw new MetaError(e.code ?? 9004, e.error_subcode, e.message ?? `envoi vidéo ${up.status}`, e.code === 190);
  }
  const res = await graph<{ post_id?: string }>(`${pageId}/video_stories`, { upload_phase: 'finish', video_id: start.video_id, access_token: pageToken }, 'POST');
  return { id: res.post_id ?? start.video_id, url: null };
}

// ------------------------------------------------------------------ Reels (vidéos courtes)

/** Durées acceptées pour un Reel (Facebook : 3 à 90 secondes ; Instagram accepte plus long). */
export const REEL_MIN_SECONDS = 3;
export const REEL_MAX_SECONDS = 90;

/**
 * Instagram : Reel (media_type REELS) avec sa légende, aussi montré dans le fil.
 * La couverture est prise à 1,5 s : le petit texte posé sur la vidéo y est déjà affiché.
 * Instagram prépare la vidéo avant de pouvoir la publier (souvent 20 à 60 secondes).
 */
export async function publishInstagramReel(igUserId: string, token: string, videoUrl: string, caption: string, again = false) {
  if (again) {
    const dup = await findInstagramDuplicate(igUserId, token, caption);
    if (dup) return dup;
  }
  const since = Date.now();
  const container = await graph<{ id: string }>(`${igUserId}/media`, {
    media_type: 'REELS', video_url: videoUrl, caption, share_to_feed: 'true', thumb_offset: '1500', access_token: token,
  }, 'POST');
  await waitContainer(container.id, token, 40, 2500);
  const published = await publishContainer(igUserId, container.id, token, { since, tries: 4, pause: 5000 });
  const info = await graph<{ permalink?: string }>(published.id, { fields: 'permalink', access_token: token }).catch(() => ({ permalink: undefined }));
  return { id: published.id, url: info.permalink ?? null };
}

/**
 * Facebook : Reel de Page, en 3 temps (start -> Meta va chercher le fichier à notre adresse -> finish publié).
 */
export async function publishFacebookReel(pageId: string, pageToken: string, videoUrl: string, description: string) {
  const start = await graph<{ video_id: string; upload_url?: string }>(`${pageId}/video_reels`, { upload_phase: 'start', access_token: pageToken }, 'POST');
  const uploadUrl = start.upload_url ?? `https://rupload.facebook.com/video-upload/${GRAPH_VERSION}/${start.video_id}`;
  const up = await fetch(uploadUrl, { method: 'POST', headers: { Authorization: `OAuth ${pageToken}`, file_url: videoUrl } });
  const upData = await up.json().catch(() => ({}));
  if (!up.ok || upData.error || upData.success === false) {
    const e = upData.error ?? {};
    throw new MetaError(e.code ?? 9004, e.error_subcode, e.message ?? `envoi vidéo ${up.status}`, e.code === 190);
  }
  const res = await graph<{ success?: boolean; post_id?: string }>(`${pageId}/video_reels`, {
    upload_phase: 'finish', video_id: start.video_id, video_state: 'PUBLISHED', description, access_token: pageToken,
  }, 'POST');
  if (res.success === false) throw new MetaError(9004, undefined, 'reel refusé', false);
  return { id: res.post_id ?? start.video_id, url: `https://www.facebook.com/reel/${start.video_id}` };
}
