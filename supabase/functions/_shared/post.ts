// Lecture tolérante de la réponse de l'IA pour une publication.
// Fichier pur (aucune dépendance Deno) : testé avec node --test.

export interface AiOutput {
  photo_description: string;
  instagram_caption: string;
  facebook_caption: string;
  call_to_action: string;
  hashtags: string[];
  improvement_tip: string | null;
}

/** Trouve l'objet JSON dans la réponse, même entouré de ``` ou de texte. */
export function extractJson(content: string): Record<string, unknown> | null {
  const cleaned = content.replace(/^\s*```(json)?\s*|\s*```\s*$/g, '').trim();
  for (const candidate of [cleaned, cleaned.slice(cleaned.indexOf('{'), cleaned.lastIndexOf('}') + 1)]) {
    try {
      const v = JSON.parse(candidate);
      if (Array.isArray(v) && v[0] && typeof v[0] === 'object') return v[0] as Record<string, unknown>;
      if (v && typeof v === 'object') return v as Record<string, unknown>;
    } catch {
      /* on essaie la suite */
    }
  }
  return null;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/**
 * Typographie française : une espace insécable avant « ! ? : ; » et à l'intérieur des guillemets « ».
 * Les adresses web et les heures (« 8:30 ») ne sont pas touchées.
 */
export function frenchTypography(text: string): string {
  return text
    // « une part 😉. Le fromage » : pas de point juste après un emoji.
    .replace(/(\p{Extended_Pictographic}\uFE0F?)[ \u00A0]*\.(?=\s|$)/gu, '$1')
    .replace(/[ \u00A0\u202F]*([!?;])/g, (m, p, i, all) => (/[!?;]/.test(all[i - 1] ?? '') || /\s/.test(all[i - 1] ?? '') || i === 0 ? m : `\u202F${p}`))
    .replace(/(\S)[ \u00A0]*:(?=\s|$)/g, (m, c) => (/\d/.test(c) ? m : `${c}\u00A0:`))
    .replace(/«[ \u00A0]*/g, '«\u00A0')
    .replace(/[ \u00A0]*»/g, '\u00A0»');
}

/** Hashtags anglais courants que l'IA glisse parfois : jamais dans un post de boutique française. */
const ENGLISH_TAGS = new Set([
  'christmas', 'merrychristmas', 'xmas', 'love', 'instagood', 'photooftheday', 'food', 'foodporn', 'foodie', 'bakery', 'bread',
  'homemade', 'handmade', 'cake', 'pastry', 'yummy', 'delicious', 'instafood', 'happy', 'shopping', 'shoplocal', 'smallbusiness',
  'flowers', 'wine', 'beauty', 'hair', 'fashion', 'style', 'gift', 'gifts', 'holiday', 'holidays', 'newyear', 'valentinesday', 'easter',
]);

/**
 * Mots anglais que l'IA glisse parfois dans un texte français (« Venez nous render visite »).
 * Un texte qui en contient est refusé : le modèle suivant réécrit.
 */
const ENGLISH_WORDS = /\b(render|the|and|with|your|our|enjoy|fresh|today|happy|sweet|homemade|bakery|christmas|weekend vibes)\b/i;

/** Un texte de post qui est en fait une remarque sur la photo (« Il manque quelque chose à cette photo… »). */
const PHOTO_REMARK = /\b(cette|la) photo\b|\bphoto (est|semble|manque)\b|\bbanque d'images\b/i;

/** Arrondissement d'après le code postal (Paris 750xx, Marseille 130xx, Lyon 6900x), sinon null. */
export function arrondissement(postalCode: string | null | undefined): { city: string; n: number } | null {
  const pc = String(postalCode ?? '').trim();
  const m = /^(75|13|69)0(\d\d)$/.exec(pc);
  if (!m) return null;
  const n = Number(m[2]);
  if (m[1] === '75' && n >= 1 && n <= 20) return { city: 'Paris', n };
  if (m[1] === '13' && n >= 1 && n <= 16) return { city: 'Marseille', n };
  if (m[1] === '69' && pc.startsWith('6900') && n >= 1 && n <= 9) return { city: 'Lyon', n };
  return null;
}

/**
 * Hashtags locaux : retire les numéros d'arrondissement faux (« #13e » pour Marseille 13006, qui est le 6e)
 * et les codes postaux nus (« #13006 »), que personne ne cherche.
 */
export function fixLocalTags(tags: string[], postalCode: string | null | undefined): string[] {
  const arr = arrondissement(postalCode);
  return tags.filter((t) => {
    const v = t.slice(1).toLowerCase();
    // Code postal seul, ou collé à la ville : personne ne le cherche.
    if (/^(paris|marseille|lyon)?\d{5}$/.test(v)) return false;
    // « #13e », « #marseille13e », « #6eme » : gardé seulement si c'est le bon arrondissement.
    const m = /^(paris|marseille|lyon)?(\d{1,2})(e|eme|er)?$/.exec(v);
    if (!m) return true;
    return !!arr && Number(m[2]) === arr.n && (!m[1] || m[1] === arr.city.toLowerCase());
  }).filter((t, i, all) => {
    // « #paris11 » et « #paris11e » ensemble : on garde le premier.
    const key = (x: string) => x.slice(1).toLowerCase().replace(/(\d{1,2})(e|eme|er)$/, '$1');
    return all.findIndex((x) => key(x) === key(t)) === i;
  });
}

/**
 * Transforme la réponse de l'IA en publication utilisable, ou null si elle est vraiment inutilisable.
 * Accepte les petites variations des modèles (hashtags en texte, un seul des deux textes, objet imbriqué...).
 */
export function normalizePost(content: string): AiOutput | null {
  let raw = extractJson(content);
  if (!raw) return null;
  // Certains modèles emballent la réponse : { "post": { ... } }
  if (!raw.instagram_caption && !raw.facebook_caption) {
    const inner = Object.values(raw).find((v) => v && typeof v === 'object' && !Array.isArray(v)) as Record<string, unknown> | undefined;
    if (inner) raw = inner;
  }
  const ig = str(raw.instagram_caption) || str(raw.caption) || str(raw.text);
  const fb = str(raw.facebook_caption);
  const caption = ig || fb;
  if (caption.length < 10) return null;
  // Mot anglais, ou remarque sur la photo à la place d'un texte de post : on fait réécrire.
  if (ENGLISH_WORDS.test(caption) || ENGLISH_WORDS.test(fb) || PHOTO_REMARK.test(caption)) return null;
  const rawTags = Array.isArray(raw.hashtags) ? raw.hashtags.map(String) : str(raw.hashtags).split(/[\s,]+/);
  const hashtags = [...new Set(rawTags.map((h) => h.trim().replace(/\s+/g, '')).filter((h) => h.replace('#', '').length > 1).map((h) => (h.startsWith('#') ? h : `#${h}`)))]
    .filter((h) => !ENGLISH_TAGS.has(h.slice(1).toLowerCase()))
    // Tout en minuscules sauf la ville : « #indreEtloire » devient « #indreetloire » (« #AixenProvence » reste tel quel).
    .map((h) => (/^#\p{Ll}/u.test(h) ? h.toLocaleLowerCase('fr-FR') : h))
    .slice(0, 8);
  return {
    photo_description: str(raw.photo_description),
    instagram_caption: frenchTypography(caption),
    facebook_caption: frenchTypography(fb || caption),
    call_to_action: str(raw.call_to_action),
    hashtags,
    improvement_tip: str(raw.improvement_tip) ? frenchTypography(str(raw.improvement_tip)) : null,
  };
}
