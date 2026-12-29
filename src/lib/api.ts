/**
 * Toutes les actions qui passent par le serveur Vitrine (Supabase Edge Functions).
 *
 * Règle d'or du cahier des charges : JAMAIS de faux succès.
 * Si le serveur, l'IA ou Meta ne sont pas branchés, on lève NotConfiguredError
 * et l'écran l'affiche clairement.
 */
import type { StatsMap } from './stats';
import { normalizePhone } from './phone';
import * as Crypto from 'expo-crypto';
import { supabase } from './supabase';
import type { Business, GeneratedPost, Platform, PostIdea, PublicationResult, SocialConnection, Tone } from './types';
import { tradeLabel } from './business';
import { looksLikeLoginCode, normalizeLoginCode } from './team';
import type { CommercialEvent } from './events';
import type { RemotePost } from './sync';
import type { AiTexts, BillingStatus, PlanId } from './billing';
import type { ReferralInfo } from './referral';
import type { MySentPost, PendingPost, PointsSummary, TeamContext, TeamList } from './team';
import { parseShopResults, shopSearchUrl, type ShopMatch } from './shopLookup';

export class NotConfiguredError extends Error {
  constructor(public what: 'serveur' | 'ia' | 'meta' | 'compte' | 'paiement') {
    super(`${what} non configuré`);
  }
}

export class FriendlyError extends Error {}

/** Le compte n'a pas encore d'e-mail : il faut le protéger avant de s'abonner. */
export class AccountNotProtectedError extends FriendlyError {}

/** L'essai gratuit est terminé et il n'y a pas d'abonnement. */
export class TrialOverError extends FriendlyError {}

/**
 * Les textes écrits par l'IA de ce mois sont tous utilisés (150, ou 600 avec Vitrine Équipe).
 * Le commerçant peut toujours écrire son texte lui-même et publier. team : il a déjà Vitrine Équipe.
 */
export class AiLimitError extends FriendlyError {
  constructor(message: string, public aiTexts: AiTexts | null, public team: boolean) {
    super(message);
  }
}

function requireBackend() {
  if (!supabase) throw new NotConfiguredError('serveur');
  return supabase;
}

/** Boutique ouverte dans l'appli (bouton de choix de boutique) : envoyée au serveur, qui vérifie qu'on y a accès. */
let currentShopId: string | null = null;
export function setCurrentShop(id: string | null | undefined) {
  currentShopId = id ?? null;
}

/** Un employé envoie son post au patron au lieu de publier (le serveur refuse la publication directe). */
export class NeedsApprovalError extends FriendlyError {}

/** Appelle une Edge Function et traduit les erreurs en messages simples. */
async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const sb = requireBackend();
  const { data, error } = await sb.functions.invoke(name, { body, headers: currentShopId ? { 'x-vitrine-shop': currentShopId } : undefined });
  if (error) {
    // Le serveur renvoie { code, message } — on essaie de le lire.
    let payload: { code?: string; message?: string; aiTexts?: AiTexts; team?: boolean } | undefined;
    try {
      payload = await (error as { context?: Response }).context?.json();
    } catch {
      /* corps illisible */
    }
    if (payload?.code === 'openai_not_configured') throw new NotConfiguredError('ia');
    if (payload?.code === 'meta_not_configured') throw new NotConfiguredError('meta');
    if (payload?.code === 'stripe_not_configured') throw new NotConfiguredError('paiement');
    if (payload?.code === 'monthly_ai_limit') throw new AiLimitError(payload.message ?? "Vos textes écrits par l'IA de ce mois sont utilisés. Écrivez le texte vous-même.", payload.aiTexts ?? null, Boolean(payload.team));
    if (payload?.code === 'trial_over') throw new TrialOverError(payload.message ?? 'Votre essai gratuit est terminé.');
    if (payload?.code === 'account_not_protected') throw new AccountNotProtectedError(payload.message ?? '');
    if (payload?.code === 'needs_approval') throw new NeedsApprovalError(payload.message ?? 'Ce post doit être validé par un patron.');
    // Fonction pas encore installée sur le serveur : on le dit honnêtement.
    if ((error as { context?: Response }).context?.status === 404 && !payload?.code) throw new NotConfiguredError('serveur');
    throw new FriendlyError(payload?.message ?? 'Le serveur ne répond pas. Vérifiez votre connexion et réessayez.');
  }
  return data as T;
}

// ---------------------------------------------------------------- Compte

/** Où en est le compte sur ce téléphone : aucun, « invité » (sans e-mail) ou protégé par un e-mail. */
export type AccountState = { kind: 'none' } | { kind: 'guest' } | { kind: 'email'; email: string };

export async function accountState(): Promise<AccountState> {
  if (!supabase) return { kind: 'none' };
  const { data } = await supabase.auth.getSession();
  let u = data.session?.user;
  if (!u) return { kind: 'none' };
  // Le téléphone garde le compte en mémoire : s'il se croit encore invité, on redemande au serveur
  // (l'e-mail a pu être validé entre-temps, par exemple sur un autre appareil).
  if (u.is_anonymous || !u.email) {
    const fresh = await supabase.auth.refreshSession().catch(() => null);
    if (fresh?.data.session?.user) u = fresh.data.session.user;
  }
  return u.is_anonymous || !u.email ? { kind: 'guest' } : { kind: 'email', email: u.email };
}

/** Trop d'e-mails envoyés d'un coup (limite du serveur) : on le dit simplement. */
function tooManyEmails(error: { message: string; status?: number }) {
  if (error.status === 429 || /rate limit|security purposes|too many/i.test(error.message)) {
    throw new FriendlyError('Trop de demandes en peu de temps. Attendez quelques minutes, puis réessayez.');
  }
}

/** Longueur minimale d'un mot de passe Vitrine (vérifiée aussi à l'écran). */
export const MIN_PASSWORD = 8;

function weakPassword(error: { message: string }) {
  if (/password/i.test(error.message) && /least|short|weak|characters/i.test(error.message)) {
    throw new FriendlyError(`Le mot de passe doit faire au moins ${MIN_PASSWORD} caractères.`);
  }
}

/**
 * Créer son compte avec e-mail + mot de passe, dès la 1re ouverture de l'appli.
 * Aucun e-mail n'est envoyé : dans Supabase, « Confirm email » doit être désactivé.
 * Le téléphone reste ensuite connecté (session gardée en mémoire).
 */
export async function createAccount(email: string, password: string): Promise<void> {
  const sb = requireBackend();
  // Un ancien compte « invité » sur ce téléphone : on le protège plutôt que d'en créer un 2e.
  const { data: current } = await sb.auth.getSession();
  if (current.session?.user.is_anonymous) return protectAccount(email, password);
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) {
    tooManyEmails(error);
    weakPassword(error);
    if (/already|exists|registered/i.test(error.message)) {
      throw new FriendlyError('Un compte Vitrine existe déjà avec cette adresse. Touchez « J\'ai déjà un compte » pour vous connecter.');
    }
    throw new FriendlyError("Impossible de créer le compte. Vérifiez l'adresse e-mail et réessayez.");
  }
  // Supabase renvoie un faux compte sans session quand l'adresse existe déjà (protection anti-espionnage).
  if (data.user && !data.user.identities?.length) {
    throw new FriendlyError('Un compte Vitrine existe déjà avec cette adresse. Touchez « J\'ai déjà un compte » pour vous connecter.');
  }
  if (!data.session) {
    throw new FriendlyError("Le serveur demande encore une confirmation par e-mail. Il faut désactiver « Confirm email » dans Supabase.");
  }
}

/**
 * Se connecter avec son e-mail et son mot de passe (nouveau téléphone, après une déconnexion…).
 * Un employé tape, à la place du mot de passe, le code de 6 caractères donné par son patron :
 * le même écran sert à tout le monde.
 */
export async function signInWithPassword(email: string, password: string): Promise<void> {
  const sb = requireBackend();
  const code = normalizeLoginCode(password);
  // Ça ressemble à un code d'employé : on essaie d'abord la connexion par code.
  if (looksLikeLoginCode(code) && (await teamLogin(email, code))) return;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (!error) return;
  tooManyEmails(error);
  if (/invalid|credentials/i.test(error.message)) throw new FriendlyError('E-mail, mot de passe ou code incorrect.');
  if (/not confirmed/i.test(error.message)) throw new FriendlyError("Cette adresse n'a pas encore été confirmée.");
  throw new FriendlyError('Connexion impossible pour le moment. Vérifiez votre connexion internet et réessayez.');
}

/**
 * Mot de passe oublié : Supabase envoie un code (8 chiffres)
 * (modèle d'e-mail « Reset Password » avec {{ .Token }}).
 */
export async function sendPasswordResetCode(email: string): Promise<void> {
  const sb = requireBackend();
  const { error } = await sb.auth.resetPasswordForEmail(email);
  if (!error) return;
  tooManyEmails(error);
  throw new FriendlyError("Impossible d'envoyer le code. Vérifiez l'adresse e-mail.");
}

/** Valide le code reçu par e-mail puis enregistre le nouveau mot de passe (le téléphone est alors connecté). */
export async function resetPassword(email: string, code: string, password: string): Promise<void> {
  const sb = requireBackend();
  const { error } = await sb.auth.verifyOtp({ email, token: code.trim(), type: 'recovery' });
  if (error) throw new FriendlyError("Ce code n'est pas bon ou a expiré. Demandez-en un nouveau.");
  const { error: e2 } = await sb.auth.updateUser({ password });
  if (e2) {
    weakPassword(e2);
    if (/different|same/i.test(e2.message)) throw new FriendlyError("Choisissez un mot de passe différent de l'ancien.");
    throw new FriendlyError("Le nouveau mot de passe n'a pas pu être enregistré. Réessayez.");
  }
}

/**
 * Protéger un ancien compte « invité » (créé sans e-mail) : on lui ajoute un e-mail et un mot de passe.
 * C'est le MÊME compte (boutique, posts et réseaux gardés). Sans « Confirm email », c'est immédiat.
 */
export async function protectAccount(email: string, password: string): Promise<void> {
  const sb = requireBackend();
  const { error } = await sb.auth.updateUser({ email });
  if (error) {
    tooManyEmails(error);
    if (/already|exists|registered/i.test(error.message)) {
      throw new FriendlyError('Cette adresse est déjà utilisée par un compte Vitrine. Utilisez-en une autre.');
    }
    throw new FriendlyError("Impossible d'ajouter cette adresse. Vérifiez-la et réessayez.");
  }
  const { data } = await sb.auth.refreshSession();
  if (!data.user?.email) {
    throw new FriendlyError("Le serveur demande encore une confirmation par e-mail. Il faut désactiver « Confirm email » dans Supabase.");
  }
  const { error: e2 } = await sb.auth.updateUser({ password });
  if (e2) {
    weakPassword(e2);
    throw new FriendlyError("L'adresse est enregistrée, mais pas le mot de passe. Réessayez.");
  }
}

/**
 * Connexion d'un employé avec son code. true = connecté ; false = ce n'est pas un code d'employé
 * (on essaie alors le mot de passe normal). Après 5 erreurs, le serveur bloque 15 minutes.
 */
async function teamLogin(email: string, code: string): Promise<boolean> {
  const sb = requireBackend();
  const { data, error } = await sb.functions.invoke('team', { body: { action: 'login', email: email.trim(), code } });
  if (error) {
    let payload: { code?: string; message?: string; aiTexts?: AiTexts; team?: boolean } | undefined;
    try { payload = await (error as { context?: Response }).context?.json(); } catch { /* corps illisible */ }
    if (payload?.code === 'locked') throw new FriendlyError(payload.message ?? 'Trop d\'essais. Réessayez dans 15 minutes.');
    return false;
  }
  const { access_token, refresh_token } = (data ?? {}) as { access_token?: string; refresh_token?: string };
  if (!access_token || !refresh_token) return false;
  const { error: e2 } = await sb.auth.setSession({ access_token, refresh_token });
  if (e2) throw new FriendlyError('Connexion impossible pour le moment. Réessayez.');
  return true;
}

// deno-lint-ignore no-explicit-any
type BusinessRow = Record<string, any>;

/** Ligne de la table businesses -> boutique de l'appli. */
export function toBusiness(data: BusinessRow): Business {
  return {
    id: data.id,
    mainBusinessId: data.main_business_id ?? null,
    ownerFirstName: data.owner_first_name,
    businessName: data.business_name,
    businessType: data.business_type,
    trade: data.trade ?? undefined,
    occasionKeys: data.occasion_keys ?? undefined,
    city: data.city,
    postalCode: data.postal_code,
    tone: data.tone,
    audience: data.audience ?? undefined,
    description: data.description ?? undefined,
    specialties: data.specialties ?? undefined,
    strengths: data.strengths ?? undefined,
    employeeCount: data.employee_count ?? undefined,
    phone: data.phone ?? undefined,
    // Réglages de la boutique partagés avec l'équipe et les autres téléphones (absents : pas encore choisis).
    closedDays: Array.isArray(data.closed_days) ? data.closed_days : undefined,
    holidays: data.holidays ?? undefined,
    myDates: Array.isArray(data.my_dates) ? data.my_dates : undefined,
  };
}

/**
 * Jours de fermeture, réponses aux jours fériés et « Mes dates à moi » : gardés aussi sur le serveur,
 * pour que les employés et les autres téléphones les voient. Sans la colonne (ancienne base) : rien, sans erreur.
 */
export async function saveShopSettingsRemote(b: Business): Promise<void> {
  if (!supabase || !b.id) return;
  await supabase.from('businesses').update({
    closed_days: b.closedDays ?? null,
    holidays: b.holidays ?? null,
    my_dates: b.myDates ?? null,
  }).eq('id', b.id);
}

/** La boutique principale enregistrée sur le serveur (pour la retrouver sur un nouveau téléphone). */
export async function fetchBusinessRemote(): Promise<Business | null> {
  if (!supabase) return null;
  const uid = await currentUserId();
  if (!uid) return null;
  const { data, error } = await supabase.from('businesses').select('*').eq('owner_id', uid).maybeSingle();
  if (error || !data) return null;
  return toBusiness(data);
}

/** L'historique enregistré sur le serveur (200 derniers posts), avec un lien temporaire vers la 1re photo. */
export async function fetchRemotePosts(shopId?: string): Promise<RemotePost[]> {
  const uid = await currentUserId();
  if (!supabase || !uid) return [];
  let query = supabase
    .from('posts')
    .select('id, status, kind, media_type, instagram_caption, hashtags, platforms, image_url, image_urls, created_at, created_by, reviewed_by, published_at, scheduled_at, auto_publish, auto_error, review_state, review_note, post_publications(platform, status, platform_post_url, error_message, published_at)');
  // Plusieurs boutiques : seulement l'historique de la boutique ouverte.
  if (shopId) query = query.eq('business_id', shopId);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200);
  if (error || !data) return [];
  const first = data.map((r) => (r.image_urls?.length ? r.image_urls[0] : r.image_url) as string);
  // 7 jours : la liste est relue à chaque ouverture de l'appli, les liens sont donc renouvelés.
  const { data: signed } = await supabase.storage.from('post-images').createSignedUrls(first, 7 * 86_400);
  return data.map((r, i) => ({
    id: r.id,
    status: r.status,
    kind: r.kind === 'story' ? 'story' : 'post',
    media_type: r.media_type === 'video' ? 'video' : 'photo',
    instagram_caption: r.instagram_caption,
    hashtags: r.hashtags,
    image_urls: r.image_urls,
    created_at: r.created_at,
    published_at: r.published_at,
    scheduled_at: r.scheduled_at ?? null,
    auto_publish: r.auto_publish === true,
    auto_error: r.auto_error ?? null,
    platforms: Array.isArray(r.platforms) ? r.platforms : null,
    review_state: r.review_state ?? null,
    review_note: r.review_note ?? null,
    // Programmé par ce compte pour lui-même (pas le post d'un employé que le patron a programmé).
    by_me: r.created_by === uid && r.reviewed_by === uid,
    image_url: r.image_url ?? null,
    publications: (r.post_publications ?? []) as RemotePost['publications'],
    imageUrl: signed?.[i]?.signedUrl ?? null,
  }));
}

export async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

/**
 * Garantit une session. Si le commerçant ne s'est pas encore identifié par e-mail,
 * on ouvre une session « invitée » (connexion anonyme Supabase) : il peut tout tester
 * tout de suite, et sécuriser son compte par e-mail plus tard dans Réglages.
 */
export async function ensureSession(): Promise<string | null> {
  if (!supabase) return null;
  const existing = await currentUserId();
  if (existing) return existing;
  const { data, error } = await supabase.auth.signInAnonymously();
  if (error) return null; // connexion invitée désactivée dans Supabase : il faudra se connecter par e-mail
  return data.user?.id ?? null;
}

export async function signOut(): Promise<void> {
  await supabase?.auth.signOut();
}

/** Enregistre (ou met à jour) la boutique dans la base. */
export async function saveBusinessRemote(b: Business): Promise<string | undefined> {
  if (!supabase) return undefined;
  const userId = await ensureSession();
  if (!userId) return undefined;
  const fields = {
    owner_first_name: b.ownerFirstName,
    business_name: b.businessName,
    business_type: b.businessType,
    trade: b.trade?.trim() || null,
    occasion_keys: b.occasionKeys ?? null,
    city: b.city,
    postal_code: b.postalCode,
    tone: b.tone,
    audience: b.audience ?? null,
    description: b.description ?? null,
    specialties: b.specialties ?? null,
    strengths: b.strengths?.trim() || null,
    ...(b.employeeCount ? { employee_count: b.employeeCount } : {}),
    // Seulement sur la boutique principale (le numéro est celui du commerçant).
    ...(!b.mainBusinessId && b.phone !== undefined ? { phone: normalizePhone(b.phone) } : {}),
  };
  // Colonne facultative pas encore créée dans la base (employee_count, phone) : on enregistre le reste sans bloquer.
  const OPTIONAL = ['employee_count', 'phone'];
  const missingColumn = (e: { message?: string; code?: string } | null) => Boolean(e && OPTIONAL.some((c) => c in fields) && (e.code === 'PGRST204' || OPTIONAL.some((c) => (e.message ?? '').includes(c))));
  const lean = () => Object.fromEntries(Object.entries(fields).filter(([k]) => !OPTIONAL.includes(k))) as typeof fields;
  // Boutique déjà enregistrée (principale ou ajoutée) : on la met à jour par son id.
  // Un patron ajouté à l'équipe modifie ainsi la boutique de l'entreprise, sans s'en créer une.
  if (b.id) {
    let { data, error } = await supabase.from('businesses').update(fields).eq('id', b.id).select('id').maybeSingle();
    if (missingColumn(error)) ({ data, error } = await supabase.from('businesses').update(lean()).eq('id', b.id).select('id').maybeSingle());
    if (!error && data) return data.id as string;
    if (b.mainBusinessId) throw new FriendlyError("La boutique n'a pas pu être enregistrée. Réessayez.");
  }
  let { data, error } = await supabase.from('businesses').upsert({ owner_id: userId, ...fields }, { onConflict: 'owner_id' }).select('id').single();
  if (missingColumn(error)) ({ data, error } = await supabase.from('businesses').upsert({ owner_id: userId, ...lean() }, { onConflict: 'owner_id' }).select('id').single());
  if (error || !data) throw new FriendlyError("Votre boutique n'a pas pu être enregistrée. Réessayez.");
  return data.id as string;
}

// ---------------------------------------------------------------- Photo + IA

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Envoie la photo dans le stockage privé. Retourne son chemin. */
export async function uploadPhoto(base64: string): Promise<string> {
  const sb = requireBackend();
  const userId = await currentUserId();
  if (!userId) throw new NotConfiguredError('compte');
  const path = `${userId}/${Crypto.randomUUID()}.jpg`;
  const { error } = await sb.storage.from('post-images').upload(path, base64ToBytes(base64), { contentType: 'image/jpeg' });
  if (error) throw new FriendlyError("La photo n'a pas pu être envoyée. Réessayez.");
  return path;
}

export interface GenerateInput {
  /** Chemins des photos dans le stockage, dans l'ordre du carrousel (1 à 10). */
  imagePaths: string[];
  /** Consigne du métier pour l'IA (catalogue src/lib/trades.ts). */
  tradeHint?: string;
  occasion?: Pick<CommercialEvent, 'name' | 'date'> | null;
  merchantNote?: string;
  postId?: string;
  /** Idée choisie dans l'assistant : le texte suit cette idée. */
  idea?: Pick<PostIdea, 'title' | 'why'> | null;
  /** Ton choisi sur la page photo (« Changer le ton ») ; sinon celui de la boutique. */
  tone?: Tone;
  /** 'reel' : la photo est une image tirée d'une vidéo courte. */
  format?: 'reel';
}

export async function generatePost(input: GenerateInput): Promise<GeneratedPost & { postId: string; aiTexts?: AiTexts }> {
  return callFunction('generate-post', {
    // image_path : pour un serveur pas encore mis à jour (une seule photo).
    image_path: input.imagePaths[0],
    image_paths: input.imagePaths,
    post_id: input.postId,
    occasion: input.occasion ? { name: input.occasion.name, date: input.occasion.date.toISOString().slice(0, 10) } : null,
    merchant_note: input.merchantNote ?? null,
    trade_hint: input.tradeHint ?? null,
    idea: input.idea ? { title: input.idea.title, why: input.idea.why } : null,
    tone: input.tone ?? null,
    format: input.format ?? null,
  });
}

/** Petit texte posé sur la photo ou la vidéo (story, Reel), écrit par l'IA, et 4 emojis assortis. */
export async function overlayText(input: {
  imagePath: string;
  video?: boolean;
  occasion?: Pick<CommercialEvent, 'name'> | null;
  tradeHint?: string;
  merchantNote?: string;
}): Promise<{ text: string; emojis: string[] }> {
  const res = await callFunction<{ text?: string; emojis?: string[] }>('generate-post', {
    mode: 'overlay',
    image_paths: [input.imagePath],
    format: input.video ? 'video' : 'photo',
    occasion: input.occasion ? { name: input.occasion.name } : null,
    trade_hint: input.tradeHint ?? null,
    merchant_note: input.merchantNote ?? null,
  });
  if (!res?.text) throw new FriendlyError("L'IA n'a pas pu écrire le petit texte. Écrivez-le vous-même.");
  return { text: res.text, emojis: Array.isArray(res.emojis) ? res.emojis : [] };
}

/**
 * Texte d'EXEMPLE affiché quand l'IA n'est pas branchée.
 * Il ne décrit pas la photo (on ne peut pas la « voir » sans IA) et n'invente rien :
 * il sert uniquement à montrer le parcours. L'écran l'indique clairement.
 */
export function exampleCaption(b: Business, occasion?: Pick<CommercialEvent, 'name' | 'emoji'> | null): GeneratedPost {
  const cityTag = b.city.replace(/[^A-Za-zÀ-ÿ]/g, '');
  const typeTag = tradeLabel(b).replace(/[^A-Za-zÀ-ÿ]/g, '');
  const intro = occasion ? `${occasion.emoji} ${occasion.name} approche !` : '✨ Du nouveau chez nous !';
  const text = `${intro}\nUn aperçu de ce qui vous attend chez ${b.businessName}, préparé avec soin.\nPassez nous voir à ${b.city} 😊`;
  return {
    instagramCaption: text,
    facebookCaption: text,
    hashtags: [`#${typeTag}${cityTag}`, `#${cityTag}`, `#${typeTag}`, '#CommerceLocal'],
    isExample: true,
  };
}

// ---------------------------------------------------------------- Métier (inscription)

/** Ce que la recherche sur internet a trouvé sur la boutique (pour pré-remplir, le commerçant corrige). */
export interface FoundBusiness {
  trade: string | null;
  products: string | null;
  strengths: string | null;
  audience: string | null;
}

/** Cherche la boutique sur internet à partir de son nom et de sa ville. null = pas trouvée. */
export async function detectBusiness(input: { businessName: string; city: string; postalCode: string }): Promise<FoundBusiness | null> {
  if (!supabase) return null;
  if (!(await ensureSession())) return null;
  const res = await callFunction<Partial<FoundBusiness>>('business-ai', {
    action: 'detect',
    business_name: input.businessName,
    city: input.city,
    postal_code: input.postalCode,
  });
  if (!res?.trade) return null;
  return { trade: res.trade, products: res.products ?? null, strengths: res.strengths ?? null, audience: res.audience ?? null };
}

/**
 * Cherche la boutique dans l'annuaire public des entreprises (gratuit, sans clé, sans compte Vitrine).
 * Fonctionne même sans serveur Vitrine. Rien trouvé ou pas de réseau : liste vide, le commerçant tape lui-même.
 */
export async function findShops(input: { name: string; postalCode?: string; city?: string }, signal?: AbortSignal): Promise<ShopMatch[]> {
  const res = await fetch(shopSearchUrl(input), { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  return parseShopResults(await res.json(), input.postalCode);
}

/** Pour un métier hors liste : l'IA choisit les occasions qui lui conviennent. */
export async function suggestOccasionKeys(trade: string, catalog: { key: string; name: string; description: string }[]): Promise<string[]> {
  if (!supabase) return [];
  if (!(await ensureSession())) return [];
  const res = await callFunction<{ keys: string[] }>('business-ai', { action: 'occasions', trade, catalog });
  return res.keys;
}

// ---------------------------------------------------------------- Idées de posts

/** L'assistant « Je ne sais pas quoi poster » : 3 idées adaptées à la boutique. */
export async function fetchPostIdeas(input: { occasions: Pick<CommercialEvent, 'name' | 'date'>[]; tradeHint?: string }): Promise<PostIdea[]> {
  requireBackend();
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  const res = await callFunction<{ ideas: PostIdea[] }>('post-ideas', {
    occasions: input.occasions.slice(0, 5).map((o) => ({ name: o.name, date: localDate(o.date) })),
    trade_hint: input.tradeHint ?? null,
  });
  return Array.isArray(res?.ideas) ? res.ideas : [];
}

/** 👍 (1) ou 👎 (-1) sur une idée. Sans serveur, l'avis reste seulement sur le téléphone. */
export async function sendIdeaVote(businessId: string | undefined, ideaTitle: string, vote: 1 | -1): Promise<void> {
  if (!supabase || !businessId) return;
  const { error } = await supabase.from('post_idea_feedback').insert({ business_id: businessId, idea_title: ideaTitle.slice(0, 160), vote });
  if (error) throw new FriendlyError("Votre avis n'a pas pu être envoyé. Réessayez.");
}

// ---------------------------------------------------------------- Mon bilan

/** Le conseil du mois écrit par l'IA, à partir des VRAIS chiffres du bilan. */
export async function fetchMonthlyAdvice(input: {
  month: string;
  count: number;
  previousCount: number;
  inProgress: boolean;
  daysLeft: number;
  occasions: Pick<CommercialEvent, 'name' | 'date'>[];
  tradeHint?: string;
}): Promise<string> {
  requireBackend();
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  const res = await callFunction<{ advice?: string }>('monthly-report', {
    month: input.month,
    count: input.count,
    previous_count: input.previousCount,
    in_progress: input.inProgress,
    days_left: input.daysLeft,
    occasions: input.occasions.slice(0, 4).map((o) => ({ name: o.name, date: localDate(o.date) })),
    trade_hint: input.tradeHint ?? null,
  });
  if (!res?.advice) throw new FriendlyError("L'IA n'a pas pu écrire votre conseil. Réessayez.");
  return res.advice;
}

/** Date AAAA-MM-JJ dans le fuseau du téléphone (toISOString décalerait d'un jour en France). */
function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- Publication

export interface PublishInput {
  postId: string;
  caption: string;
  hashtags: string[];
  platforms: Platform[];
  /** Les photos, dans l'ordre du carrousel (le commerçant a pu les changer après le texte). */
  imagePaths: string[];
  /** Clé d'idempotence : la même publication ne partira jamais deux fois. */
  idempotencyKey: string;
  /** Post programmé pour plus tard : le commerçant a confirmé « Oui, maintenant » (sinon le serveur refuse). */
  publishEarly?: boolean;
}

export async function publishPost(input: PublishInput): Promise<PublicationResult[]> {
  const res = await callFunction<{ publications: PublicationResult[] }>('publish-post', {
    post_id: input.postId,
    caption: input.caption,
    hashtags: input.hashtags,
    platforms: input.platforms,
    image_paths: input.imagePaths,
    idempotency_key: input.idempotencyKey,
    publish_early: input.publishEarly === true,
    // Le serveur rend la main tout de suite et finit l'envoi tout seul (« Publication envoyée »).
    background: true,
  });
  return res.publications;
}

/**
 * « Réessayer » après un échec : le serveur renvoie la même publication (post, Reel ou story)
 * avec ce qu'il a déjà enregistré. Ce qui est déjà en ligne ne repart jamais (pas de doublon).
 */
export async function retryPublication(postId: string): Promise<PublicationResult[]> {
  requireBackend();
  const res = await callFunction<{ publications: PublicationResult[] }>('publish-post', { action: 'retry', post_id: postId, background: true });
  return res.publications;
}

/** Likes, commentaires, vues et personnes touchées des posts publiés (90 derniers jours), lus chez Meta. */
export async function fetchPostStats(): Promise<StatsMap> {
  if (!supabase) return {};
  const res = await callFunction<{ stats: StatsMap }>('post-stats', {});
  return res.stats ?? {};
}

export interface PublishStoryInput {
  /** Identifiant de la story (le même dans l'appli et sur le serveur). */
  storyId: string;
  platforms: Platform[];
  /**
   * Photo (JPEG en base64) ou vidéo (adresse locale, ou fichier déjà prêt avec la musique et le texte).
   * `path` : fichier déjà envoyé dans le stockage (Reel + story : la même vidéo n'est envoyée qu'une fois).
   */
  media: { kind: 'photo'; base64: string } | { kind: 'video'; uri: string; blob?: Blob; path?: string };
  idempotencyKey: string;
}

/** Formats vidéo acceptés par Instagram et Facebook (stories et Reels). */
const VIDEO_TYPES: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov' };
/** Taille maximale d'un fichier dans le stockage (offre gratuite du serveur : 50 Mo). */
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

/** Envoie une vidéo (story ou Reel) dans le stockage privé. Retourne son chemin. */
export async function uploadVideo(uri: string, given?: Blob): Promise<string> {
  const sb = requireBackend();
  const userId = await currentUserId();
  if (!userId) throw new NotConfiguredError('compte');
  let blob: Blob;
  try {
    blob = given ?? (await (await fetch(uri)).blob());
  } catch {
    throw new FriendlyError("La vidéo n'a pas pu être lue. Réessayez.");
  }
  // « video/mp4;codecs=avc1 » -> « video/mp4 » ; un fichier sans type venant du téléphone est traité comme un MP4.
  const type = (blob.type || 'video/mp4').split(';')[0].trim().toLowerCase();
  const ext = VIDEO_TYPES[type];
  if (!ext) throw new FriendlyError("Ce navigateur enregistre la vidéo dans un format qu'Instagram refuse. Filmez-la avec l'appareil photo du téléphone, puis choisissez-la dans vos vidéos.");
  if (blob.size > MAX_VIDEO_BYTES) throw new FriendlyError('La vidéo est trop lourde. Choisissez une vidéo plus courte.');
  const path = `${userId}/${Crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from('post-images').upload(path, await blob.arrayBuffer(), { contentType: type });
  if (error) throw new FriendlyError("La vidéo n'a pas pu être envoyée. Réessayez.");
  return path;
}

/** Le fichier de la story dans le stockage (envoyé maintenant, sauf s'il y est déjà). */
function storyFile(media: PublishStoryInput['media']): Promise<string> {
  if (media.kind === 'photo') return uploadPhoto(media.base64);
  return media.path ? Promise.resolve(media.path) : uploadVideo(media.uri, media.blob);
}

export interface PublishReelInput {
  postId: string;
  caption: string;
  hashtags: string[];
  platforms: Platform[];
  /** Vidéo finale (texte et musique dedans) et image tirée de la vidéo, déjà dans le stockage. */
  videoPath: string;
  coverPath: string | null;
  idempotencyKey: string;
  /** Voir PublishInput.publishEarly. */
  publishEarly?: boolean;
}

/** Publie un Reel (vidéo courte + légende) sur Instagram et Facebook. Le serveur finit l'envoi tout seul. */
export async function publishReel(input: PublishReelInput): Promise<PublicationResult[]> {
  const res = await callFunction<{ publications: PublicationResult[] }>('publish-post', {
    post_id: input.postId,
    caption: input.caption,
    hashtags: input.hashtags,
    platforms: input.platforms,
    video_path: input.videoPath,
    cover_path: input.coverPath,
    idempotency_key: input.idempotencyKey,
    publish_early: input.publishEarly === true,
    background: true,
  });
  return res.publications;
}

/** Un employé envoie son Reel au patron (rien n'est publié). */
export async function submitReel(input: PublishReelInput): Promise<void> {
  await callFunction('team', {
    action: 'submit', kind: 'post', post_id: input.postId, caption: input.caption, hashtags: input.hashtags,
    platforms: input.platforms, video_path: input.videoPath, cover_path: input.coverPath, idempotency_key: input.idempotencyKey,
  });
}

/** Publie une story (photo ou vidéo) sur Instagram et Facebook. Jamais de faux succès. */
export async function publishStory(input: PublishStoryInput): Promise<PublicationResult[]> {
  requireBackend();
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  // On vérifie d'abord que Meta est branché : inutile d'envoyer une vidéo pour rien.
  if (!(await metaConfigured())) throw new NotConfiguredError('meta');
  const path = await storyFile(input.media);
  const res = await callFunction<{ publications: PublicationResult[] }>('publish-story', {
    story_id: input.storyId,
    media_path: path,
    media_type: input.media.kind,
    platforms: input.platforms,
    idempotency_key: input.idempotencyKey,
    background: true,
  });
  return res.publications;
}

// ---------------------------------------------------------------- Meta

/**
 * Les clés Meta sont-elles posées sur le serveur ? Sans serveur, ou si la question échoue : non.
 * Sert à afficher « Bientôt disponible » au lieu d'un bouton qui ne marcherait pas.
 */
export async function metaConfigured(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const res = await callFunction<{ configured?: boolean }>('meta-oauth', { action: 'status' });
    return res?.configured === true;
  } catch {
    return false;
  }
}

/** Retourne l'URL officielle de connexion Meta (OAuth). Aucun mot de passe ne passe par Vitrine. */
export async function metaLoginUrl(redirectUri: string): Promise<string> {
  const res = await callFunction<{ url: string }>('meta-oauth', { action: 'start', redirect_uri: redirectUri });
  return res.url;
}

/** Une Page Facebook proposée au choix (« Sur quelle Page publier ? »). */
export interface MetaPageChoice {
  id: string;
  name: string;
  /** Le compte Instagram relié à cette Page (ex. « @vitrine »), ou null. */
  instagram: string | null;
  /** Ville de l'autre boutique du patron qui publie déjà sur cette Page (elle ne peut pas servir deux fois). */
  usedBy?: string | null;
}

/** Le compte gère plusieurs Pages : la liste à choisir (sans aucun jeton). */
export async function metaPendingPages(): Promise<MetaPageChoice[]> {
  const res = await callFunction<{ pages: MetaPageChoice[] }>('meta-oauth', { action: 'pending_pages' });
  return Array.isArray(res?.pages) ? res.pages : [];
}

/** Enregistre la Page choisie. Retourne true si un Instagram y est relié. */
export async function chooseMetaPage(pageId: string): Promise<boolean> {
  const res = await callFunction<{ instagram?: boolean }>('meta-oauth', { action: 'choose_page', page_id: pageId });
  return res?.instagram === true;
}

export async function socialConnections(): Promise<SocialConnection[]> {
  if (!supabase) return [];
  // Vue sans jetons : le client ne voit jamais les jetons Meta.
  // Patron de plusieurs boutiques : il a le droit de lire les comptes de TOUTES ses boutiques.
  // On ne garde que ceux de la boutique ouverte, sinon Aubagne afficherait l'Instagram d'Aix comme « connecté ».
  let query = supabase.from('social_accounts_public').select('platform, connection_status, account_name');
  if (currentShopId) query = query.eq('business_id', currentShopId);
  const { data, error } = await query;
  if (error || !data) return [];
  return data.map((r) => ({ platform: r.platform, status: r.connection_status, accountName: r.account_name ?? undefined }));
}

export async function disconnectMeta(platform: Platform): Promise<void> {
  await callFunction('meta-oauth', { action: 'disconnect', platform });
}

// ---------------------------------------------------------------- RGPD

export async function deleteAccountRemote(): Promise<void> {
  await callFunction('account', { action: 'delete' });
}

// ---------------------------------------------------------------- Abonnement (Stripe)

export async function billingStatus(): Promise<BillingStatus> {
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  return callFunction<BillingStatus>('billing', { action: 'status' });
}

/** Lien vers la page de paiement Stripe (la carte est enregistrée, 1er prélèvement à la fin de l'essai gratuit). */
export async function checkoutUrl(plan: PlanId, returnUrl: string, referralCode?: string): Promise<string> {
  const { url } = await callFunction<{ url: string }>('billing', { action: 'checkout', plan, returnUrl, referralCode });
  return url;
}

/** Changer d'offre en cours d'abonnement (passer à Vitrine Équipe, ou revenir au Mensuel). Même carte, prorata calculé par Stripe. */
export async function switchPlan(plan: PlanId): Promise<void> {
  await callFunction('billing', { action: 'switch', plan });
}

/** Lien vers l'espace Stripe du commerçant : carte bancaire, factures, résiliation. */
export async function billingPortalUrl(returnUrl: string): Promise<string> {
  const { url } = await callFunction<{ url: string }>('billing', { action: 'portal', returnUrl });
  return url;
}

// ---------------------------------------------------------------- Parrainage

/** Mon code de parrainage, mes filleuls et mon prix avec la réduction. */
export async function referralInfo(): Promise<ReferralInfo> {
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  return callFunction<ReferralInfo>('referral', { action: 'mine' });
}

/** Vérifie un code de parrainage avant le paiement. Renvoie le nom de la boutique qui parraine. */
export async function checkReferralCode(code: string): Promise<string> {
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  const { referrerName } = await callFunction<{ referrerName: string }>('referral', { action: 'check', code });
  return referrerName;
}

// ---------------------------------------------------------------- Équipe et plusieurs boutiques

/** Qui je suis, mes boutiques et ce qui attend (au démarrage, puis toutes les minutes). */
export async function teamContext(): Promise<TeamContext> {
  const res = await callFunction<Omit<TeamContext, 'shops'> & { shops: BusinessRow[] }>('team', { action: 'context' });
  return { ...res, shops: (res.shops ?? []).map(toBusiness) };
}

export function teamMembers(): Promise<TeamList> {
  return callFunction<TeamList>('team', { action: 'members' });
}

/** Ajoute une personne à l'équipe. Retourne son code de connexion. */
export function addTeamMember(input: { firstName: string; email: string; role: 'patron' | 'employe'; shopIds: string[] }): Promise<{ id: string; code: string }> {
  return callFunction('team', { action: 'add', ...input });
}

export async function updateTeamMember(memberId: string, patch: { shopIds?: string[]; canPublish?: boolean }): Promise<void> {
  await callFunction('team', { action: 'update', memberId, ...patch });
}

export async function newTeamCode(memberId: string): Promise<string> {
  const { code } = await callFunction<{ code: string }>('team', { action: 'new_code', memberId });
  return code;
}

export async function removeTeamMember(memberId: string): Promise<void> {
  await callFunction('team', { action: 'remove', memberId });
}

export async function pendingPosts(): Promise<PendingPost[]> {
  const { posts } = await callFunction<{ posts: PendingPost[] }>('team', { action: 'pending' });
  return Array.isArray(posts) ? posts : [];
}

/** Points gagnés par l'employé quand le patron publie son post (pour l'animation). */
export type ApprovePoints = PointsSummary & { by: string; gained: number };

/** Le patron valide : le post part sur les réseaux (texte éventuellement modifié). */
export async function approvePost(postId: string, caption?: string, hashtags?: string[]): Promise<{ publications: PublicationResult[]; points: ApprovePoints | null }> {
  const res = await callFunction<{ publications: PublicationResult[]; points?: ApprovePoints | null }>('team', { action: 'approve', post_id: postId, caption, hashtags });
  return { publications: res.publications, points: res.points ?? null };
}

/** Mes points, l'objectif de l'équipe, et ce qu'un post m'a rapporté (après un envoi). */
export async function teamPoints(postId?: string): Promise<{ points: PointsSummary | null; gained: number; maxPerDay: number }> {
  return callFunction('team', { action: 'points', post_id: postId });
}

/** Employé : ses envois, relus sur le serveur. */
export async function mySentPosts(): Promise<MySentPost[]> {
  const { posts } = await callFunction<{ posts: MySentPost[] }>('team', { action: 'my_posts' });
  return Array.isArray(posts) ? posts : [];
}

export async function setTeamGoal(points: number, reward: string): Promise<void> {
  await callFunction('team', { action: 'set_goal', points, reward });
}

export async function stopTeamGoal(): Promise<void> {
  await callFunction('team', { action: 'stop_goal' });
}

export async function setTeamNote(note: string): Promise<void> {
  await callFunction('team', { action: 'set_note', note });
}

/** Le patron programme le post d'un employé pour un jour (rien n'est publié maintenant ; +50 points pour l'employé). */
export async function schedulePendingPost(postId: string, caption: string | undefined, scheduledAt: string, hashtags?: string[], autoPublish = false): Promise<{ points: ApprovePoints | null; imageUrl: string | null; photoCount: number }> {
  const res = await callFunction<{ points?: ApprovePoints | null; imageUrl?: string | null; photoCount?: number }>('team', { action: 'schedule', post_id: postId, caption, hashtags, scheduled_at: scheduledAt, auto_publish: autoPublish });
  return { points: res.points ?? null, imageUrl: res.imageUrl ?? null, photoCount: res.photoCount ?? 1 };
}

/**
 * Son propre post programmé (patron, ou employé qui publie seul) : gardé aussi sur le serveur,
 * pour le retrouver sur un autre téléphone. Rien n'est publié.
 */
export async function planPost(input: Omit<PublishInput, 'postId' | 'imagePaths'> & { postId: string; imagePaths?: string[]; videoPath?: string; coverPath?: string | null; scheduledAt: string; autoPublish?: boolean }): Promise<void> {
  await callFunction('team', {
    action: 'plan', post_id: input.postId, caption: input.caption, hashtags: input.hashtags, platforms: input.platforms,
    image_paths: input.imagePaths, video_path: input.videoPath, cover_path: input.coverPath ?? undefined,
    idempotency_key: input.idempotencyKey, scheduled_at: input.scheduledAt, auto_publish: input.autoPublish === true,
  });
}

/** Change d'avis sur un post programmé : « Il part tout seul » (true) ou « Je le publie moi-même » (false). */
export async function setAutoPublish(postId: string, auto: boolean): Promise<void> {
  await callFunction('team', { action: 'auto', post_id: postId, auto });
}

/** Retire un post du planning, aussi sur le serveur (il reste dans « Mes posts »). */
export async function unplanPost(postId: string): Promise<void> {
  await callFunction('team', { action: 'unplan', post_id: postId });
}

export async function rejectPost(postId: string, note: string): Promise<void> {
  await callFunction('team', { action: 'reject', post_id: postId, note });
}

/** Un employé envoie son post au patron (rien n'est publié). */
export async function submitPost(input: Omit<PublishInput, 'postId'> & { postId: string }): Promise<void> {
  await callFunction('team', {
    action: 'submit', kind: 'post', post_id: input.postId, caption: input.caption, hashtags: input.hashtags,
    platforms: input.platforms, image_paths: input.imagePaths, idempotency_key: input.idempotencyKey,
  });
}

/** Un employé envoie sa story au patron : le fichier est envoyé dans le stockage, rien n'est publié. */
export async function submitStory(input: PublishStoryInput): Promise<void> {
  requireBackend();
  if (!(await ensureSession())) throw new NotConfiguredError('compte');
  const path = await storyFile(input.media);
  await callFunction('team', {
    action: 'submit', kind: 'story', story_id: input.storyId, media_path: path, media_type: input.media.kind,
    platforms: input.platforms, idempotency_key: input.idempotencyKey,
  });
}

export async function addShop(input: { businessName: string; businessType: string; trade?: string; city: string; postalCode: string }): Promise<Business> {
  const { shop } = await callFunction<{ shop: BusinessRow }>('team', { action: 'add_shop', ...input });
  return toBusiness(shop);
}

export async function removeShop(shopId: string): Promise<void> {
  await callFunction('team', { action: 'remove_shop', shopId });
}
