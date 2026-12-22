// POST { image_paths[] (ou image_path), post_id?, occasion?, merchant_note?, trade_hint?, idea?, tone?, format? }
// -> { postId, instagramCaption, facebookCaption, hashtags, callToAction, photoDescription, improvementTip }
// format = 'reel' : la photo est une image tirée d'une vidéo courte (Reel).
// POST { mode: 'overlay', image_path, occasion?, merchant_note?, trade_hint? } -> { text, emojis }
// Petit texte posé sur la photo ou la vidéo (story, Reel). Aucun post n'est créé.
import { requireAccess } from '../_shared/access.ts';
import { handler, json, HttpError } from '../_shared/http.ts';
import { aiSafetyCap, requireMerchant, rateLimit } from '../_shared/db.ts';
import { generate, PROMPT_VERSION, containsInventedCommercialInfo, writeOverlay } from '../_shared/openai.ts';
import { readImagePaths } from '../_shared/photos.ts';
import { arrondissement, fixLocalTags } from '../_shared/post.ts';
import { findAdWords, findUnstatedClaims, toTone, tooFewEmojis } from '../_shared/prompts.ts';
import { aiTextsFor } from '../_shared/aiQuotaServer.ts';
import { saveAiUsage, type AiCall } from '../_shared/aiUsage.ts';
import { aiTexts as textsAfter, isOverLimit, limitMessage } from '../_shared/aiQuota.ts';
import { parisDayStart } from '../_shared/points.ts';
import { overTrialLimit, TRIAL_LIMIT_MESSAGE } from '../_shared/trialLimit.ts';

/** Nombre de photos envoyées à l'IA (les suivantes sont publiées mais pas analysées). */
const AI_MAX_IMAGES = 3;

Deno.serve(handler(async (req) => {
  const { db, userId, user, business, company } = await requireMerchant(req);
  const access = await requireAccess(db, company);
  const body = await req.json().catch(() => ({}));
  // Photos du carrousel, dans l'ordre (une seule pour un post classique).
  const imagePaths = readImagePaths(body, userId);
  const imagePath = imagePaths[0];
  const merchantNote = String(body.merchant_note ?? '').slice(0, 500);
  // Consigne du catalogue des métiers (src/lib/trades.ts), envoyée par l'app.
  const tradeHint = String(body.trade_hint ?? '').slice(0, 300);
  // Idée choisie dans l'assistant « Je ne sais pas quoi poster » : le texte suit cette idée.
  const idea = body.idea && typeof body.idea === 'object'
    ? { title: String(body.idea.title ?? '').slice(0, 80), why: String(body.idea.why ?? '').slice(0, 240) }
    : null;
  // Ton : celui choisi sur la page photo (« Changer le ton »), sinon celui de la boutique, sinon Premium.
  const tone = toTone(body.tone ?? business.tone);

  // Limitation des coûts : 40 appels à l'IA / heure / boutique (texte du post + petit texte sur l'image).
  await rateLimit(db, 'ai_generations', business.id, 40, 60);
  await aiSafetyCap(db, user, business.id);
  // Essai gratuit : 3 posts par jour au plus (l'IA est payante, choix de Kelian du 25 nov. 2026). Les textes ratés ne comptent pas.
  if (access === 'trial') {
    const { data: today } = await db.from('ai_generations').select('post_id').eq('business_id', business.id).is('error', null).gte('created_at', parisDayStart(new Date()).toISOString());
    const asked = body.mode === 'overlay' ? null : String(body.post_id ?? '') || 'nouveau';
    if (overTrialLimit(today ?? [], asked)) throw new HttpError(429, 'trial_daily_limit', TRIAL_LIMIT_MESSAGE);
  }

  if (body.mode === 'overlay') {
    const { data: signed } = await db.storage.from('post-images').createSignedUrl(imagePath, 600);
    if (!signed?.signedUrl) throw new HttpError(400, 'bad_image', 'La photo est introuvable. Reprenez-la.');
    const context = [
      `Commerce : ${business.business_name} à ${business.city}.`,
      `Métier exact : ${business.trade || business.business_type}.`,
      tradeHint ? `Ce que ce métier met en valeur : ${tradeHint}` : '',
      body.occasion?.name ? `Occasion commerciale : ${String(body.occasion.name).slice(0, 80)}.` : '',
      merchantNote ? `Idées du commerçant : « ${merchantNote} ».` : '',
      body.format === 'video' ? 'L\'image est tirée d\'une vidéo courte.' : '',
    ].filter(Boolean).join('\n');
    const inputData = { mode: 'overlay', image_path: imagePath, merchant_note: merchantNote };
    const meter: AiCall[] = [];
    try {
      const out = await writeOverlay({ imageUrl: signed.signedUrl, context, merchantNote }, meter);
      await db.from('ai_generations').insert({ business_id: business.id, prompt_version: 'overlay-v1', input_data: inputData, output_data: out });
      return json(out);
    } catch (e) {
      await db.from('ai_generations').insert({ business_id: business.id, prompt_version: 'overlay-v1', input_data: inputData, error: e instanceof Error ? e.message : 'erreur' });
      throw e;
    } finally {
      await saveAiUsage(db, { businessId: business.id, userId, feature: 'overlay' }, meter);
    }
  }

  // Textes du mois (150, ou 600 avec Vitrine Équipe) : « Refaire » compte aussi. Au-delà, le commerçant écrit lui-même.
  const quota = await aiTextsFor(db, business, company);
  if (isOverLimit(quota.texts)) {
    throw new HttpError(429, 'monthly_ai_limit', limitMessage(quota.texts, quota.team), { aiTexts: quota.texts, team: quota.team });
  }

  // L'IA regarde les 3 premières photos : assez pour comprendre le carrousel, et ça reste rapide et gratuit.
  const seen = imagePaths.slice(0, AI_MAX_IMAGES);
  const { data: signedList, error: signErr } = await db.storage.from('post-images').createSignedUrls(seen, 600);
  const imageUrls = (signedList ?? []).map((x) => x.signedUrl).filter((u): u is string => !!u);
  if (signErr || imageUrls.length !== seen.length) throw new HttpError(400, 'bad_image', 'Une photo est introuvable. Reprenez-la.');

  // Post : on crée le brouillon ou on réutilise celui qui existe (bouton « Refaire »).
  let postId: string | undefined = body.post_id;
  const { data: existing } = postId ? await db.from('posts').select('id').eq('id', postId).eq('business_id', business.id).maybeSingle() : { data: null };
  if (!existing) {
    const { data: created, error } = await db.from('posts').insert({ ...(postId && /^[0-9a-f-]{36}$/.test(postId) ? { id: postId } : {}), business_id: business.id, created_by: userId, image_url: imagePath, image_urls: imagePaths, status: 'generating', occasion: body.occasion?.name ?? null }).select('id').single();
    if (error) throw new HttpError(500, 'db', 'Impossible de préparer la publication.');
    postId = created.id;
  } else {
    // Le commerçant a pu changer les photos avant de demander un nouveau texte.
    await db.from('posts').update({ status: 'generating', image_url: imagePath, image_urls: imagePaths }).eq('id', postId);
  }

  // Personnalisation progressive : on évite de répéter les derniers textes.
  const { data: recent } = await db.from('posts').select('instagram_caption').eq('business_id', business.id).not('instagram_caption', 'is', null).order('created_at', { ascending: false }).limit(5);
  // Le début ET la fin de chaque texte : l'invitation à venir (la fin) doit changer d'un post à l'autre.
  const avoid = (recent ?? []).map((r) => recentCaption(String(r.instagram_caption)));

  // Paris, Marseille, Lyon : l'arrondissement exact, pour des hashtags de quartier justes.
  const district = arrondissement(business.postal_code);
  const context = [
    `Commerce : ${business.business_name} à ${business.city}${district ? ` ${district.n === 1 ? '1er' : `${district.n}e`} arrondissement` : ''} (${business.postal_code}). Le code postal n'est pas un hashtag ; ses 2 premiers chiffres sont le département, jamais un arrondissement.`,
    `Métier exact : ${business.trade || business.business_type}.`,
    tradeHint ? `Ce que ce métier met en valeur : ${tradeHint}` : '',
    business.specialties ? `Produits et spécialités : ${business.specialties}.` : '',
    business.strengths ? `Ce qui rend la boutique unique : ${business.strengths}.` : '',
    business.description ? `Présentation : ${business.description}.` : '',
    business.audience ? `Clientèle : ${business.audience}.` : '',
    body.format === 'reel'
      ? 'Publication VIDÉO courte (Reel) : l\'image est tirée de la vidéo. Écris le texte qui accompagne la vidéo, sans dire « photo », sans parler de ce que tu ne vois pas, et sans écrire les mots « Reel » ou « vidéo ».'
      : '',
    imagePaths.length > 1
      ? `Publication en carrousel de ${imagePaths.length} photos qui défilent${imagePaths.length > seen.length ? ` (tu vois les ${seen.length} premières)` : ''} : écris UN texte qui présente l'ensemble, sans décrire les photos une par une ni parler de ce que tu ne vois pas.`
      : '',
    idea?.title ? `Idée de publication choisie par le commerçant (le texte doit suivre cette idée, si la photo y correspond) : ${idea.title}${idea.why ? ` — ${idea.why}` : ''}` : '',
    body.occasion ? `Occasion commerciale : ${body.occasion.name} (${body.occasion.date}).` : 'Pas d\'occasion particulière.',
    merchantNote
      ? `Idées du commerçant pour ce post, écrites en vrac : « ${merchantNote} ».\nIntègre TOUTES ces idées dans le texte, reformulées avec tes mots et dans le ton demandé (pas besoin de reprendre ses mots exacts).\nExceptions : recopie exactement les prix, dates, horaires et promotions qu'il donne. Ce sont les seules infos commerciales autorisées.`
      : 'Le commerçant n\'a donné aucune idée ni information commerciale (prix, promo...).',
    `Date du jour : ${new Date().toISOString().slice(0, 10)}.`,
  ].filter(Boolean).join('\n');

  const inputData = { image_path: imagePath, image_paths: imagePaths, occasion: body.occasion ?? null, merchant_note: merchantNote, idea, tone };
  // Coût de l'IA (tableau de bord) : tous les appels, y compris le second essai et les réponses écartées.
  const meter: AiCall[] = [];
  try {
    let { out, usage } = await generate({ imageUrls, context, avoid, tone }, meter);
    // Contrôle du contenu : une seconde tentative si l'IA a inventé un prix / une promo, utilisé des mots « pub »,
    // ou mis moins de 2 emojis (Kelian veut 2 à 4 emojis dans chaque post, 22 déc. 2026).
    const textOf = (o: typeof out) => o.instagram_caption + '\n' + o.facebook_caption;
    const fewEmojis = (o: typeof out) => tooFewEmojis(o.instagram_caption) || tooFewEmojis(o.facebook_caption);
    // Ce que le commerçant a écrit lui-même : seule source autorisée pour AOP, pur beurre, bio, fait maison, origine...
    const given = [business.specialties, business.strengths, business.description, business.audience, merchantNote, idea?.title, idea?.why].filter(Boolean).join(' ');
    const claimsOf = (o: typeof out) => findUnstatedClaims(textOf(o) + ' ' + o.hashtags.join(' '), given);
    const invented = containsInventedCommercialInfo(textOf(out), merchantNote);
    const adWords = findAdWords(textOf(out));
    const few = fewEmojis(out);
    const claims = claimsOf(out);
    if (invented || adWords.length || few || claims.length) {
      const fix = [
        invented ? 'ta proposition précédente mentionnait un prix ou une promotion. Retire toute information commerciale.' : '',
        adWords.length ? `ta proposition précédente utilisait des mots interdits (${adWords.join(', ')}). Réécris sans eux, avec des mots précis et concrets.` : '',
        few ? 'ta proposition précédente n\'avait pas assez d\'emojis. Mets entre 2 et 4 emojis dans CHAQUE texte (Instagram et Facebook), liés à la photo.' : '',
        claims.length ? `ta proposition précédente affirmait des choses que le commerçant n'a pas dites (${claims.join(', ')}). Retire-les du texte et des hashtags : n'écris que ce qui se voit ou ce qu'il a donné.` : '',
      ].filter(Boolean).join(' Et ');
      // Seulement des mots « pub », des emojis ou des affirmations :  si le second essai échoue, on garde le premier texte (le commerçant peut le modifier).
      const second = await generate({ imageUrls, context: context + `\nATTENTION : ${fix}`, avoid, tone }, meter).catch((e) => { if (invented) throw e; return null; });
      if (second) {
        const secondInvented = containsInventedCommercialInfo(textOf(second.out), merchantNote);
        if (invented && secondInvented) throw new HttpError(502, 'ai_failed', "L'IA n'a pas proposé un texte satisfaisant. Réessayez.");
        // On garde le meilleur des deux essais.
        const score = (o: typeof out) => findAdWords(textOf(o)).length + (fewEmojis(o) ? 1 : 0) + claimsOf(o).length;
        if (invented || (!secondInvented && score(second.out) <= score(out))) ({ out, usage } = second);
      }
    }
    await db.from('ai_generations').insert({ business_id: business.id, post_id: postId, prompt_version: PROMPT_VERSION, input_data: inputData, output_data: out, tokens_in: usage?.prompt_tokens, tokens_out: usage?.completion_tokens });
    out.hashtags = fixLocalTags(out.hashtags, business.postal_code);
    await db.from('posts').update({ instagram_caption: out.instagram_caption, facebook_caption: out.facebook_caption, hashtags: out.hashtags, status: 'awaiting_approval' }).eq('id', postId);
    return json({
      postId,
      instagramCaption: out.instagram_caption,
      facebookCaption: out.facebook_caption,
      hashtags: out.hashtags,
      callToAction: out.call_to_action,
      photoDescription: out.photo_description,
      improvementTip: out.improvement_tip,
      // Compteur à jour pour l'appli (« Il vous reste 112 textes ce mois-ci »).
      aiTexts: textsAfter(quota.texts.used + 1, quota.texts.limit),
    });
  } catch (e) {
    await db.from('ai_generations').insert({ business_id: business.id, post_id: postId, prompt_version: PROMPT_VERSION, input_data: inputData, error: e instanceof Error ? e.message : 'erreur' });
    await db.from('posts').update({ status: 'draft' }).eq('id', postId);
    throw e;
  } finally {
    await saveAiUsage(db, { businessId: business.id, userId, feature: 'post' }, meter);
  }
}));

/** Un texte déjà publié, résumé pour l'IA : son début et sa fin (là où est l'invitation à venir). */
function recentCaption(caption: string): string {
  const t = caption.replace(/\s+/g, ' ').trim();
  return t.length <= 220 ? t : `${t.slice(0, 120)} … ${t.slice(-90)}`;
}
