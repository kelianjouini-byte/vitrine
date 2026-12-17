/**
 * Numéro de téléphone du commerçant : obligatoire à l'inscription (décision de Kelian, 17 déc. 2026), modifiable dans Réglages,
 * vu seulement par l'équipe Vitrine (tableau de bord privé) pour pouvoir aider le commerçant. Jamais publié ni donné à l'IA.
 */

/** « 0612345678 », « 06 12 34 56 78 », « +33 6 12 34 56 78 » -> « 06 12 34 56 78 ». Autre pays : gardé tel quel (chiffres et +). */
export function normalizePhone(input: string | null | undefined): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;
  if (!/^[+\d\s().\-]+$/.test(raw)) return null;
  let digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+33')) digits = '0' + digits.slice(3).replace(/^0/, '');
  else if (digits.startsWith('0033')) digits = '0' + digits.slice(4).replace(/^0/, '');
  if (/^0\d{9}$/.test(digits)) return digits.replace(/(\d{2})(?=\d)/g, '$1 ');
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return null;
}

/** Vérifie le format seulement (vide = pas d'erreur ici ; l'inscription exige en plus un numéro non vide). */
export function phoneError(input: string | null | undefined): string {
  if (!(input ?? '').trim()) return '';
  return normalizePhone(input) ? '' : 'Ce numéro ne semble pas complet. Exemple : 06 12 34 56 78.';
}
