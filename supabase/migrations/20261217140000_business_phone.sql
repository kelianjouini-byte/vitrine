-- Téléphone du commerçant : obligatoire à l'inscription dans l'appli, modifiable dans Réglages.
-- Facultatif dans la base (les boutiques déjà inscrites n'en ont pas). Demande de Kelian, 17 déc. 2026.
-- Vu seulement par l'équipe Vitrine (tableau de bord privé admin-dashboard) pour pouvoir aider le commerçant.
-- Jamais publié ni envoyé à l'IA. Ajout seulement : rien n'est supprimé.
alter table public.businesses
  add column if not exists phone text
  check (phone is null or char_length(phone) between 8 and 20);
