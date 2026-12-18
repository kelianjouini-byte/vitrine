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
  const rawTags = Array.isArray(raw.hashtags) ? raw.hashtags.map(String) : str(raw.hashtags).split(/[\s,]+/);
  const hashtags = [...new Set(rawTags.map((h) => h.trim().replace(/\s+/g, '')).filter((h) => h.replace('#', '').length > 1).map((h) => (h.startsWith('#') ? h : `#${h}`)))]
    .filter((h) => !ENGLISH_TAGS.has(h.slice(1).toLowerCase()))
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
