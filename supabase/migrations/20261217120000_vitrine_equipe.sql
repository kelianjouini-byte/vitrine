-- Vitrine Équipe + textes écrits par l'IA chaque mois (décision de Kelian, 4 et 17 déc. 2026).
--  - Vitrine Équipe = UNE boutique avec beaucoup d'employés (grande surface, franchisé) :
--    69 € par mois sans engagement, employés illimités, 600 textes écrits par l'IA par mois.
--  - Mensuel, Annuel et Fondateur : 150 textes par boutique et par mois (environ 5 par jour). « Refaire » compte.
--  - Une boutique en plus garde 150 textes (19 € par mois avec Vitrine Équipe, comme en Mensuel).
-- Ajouts uniquement : aucune donnée existante n'est supprimée. Le prix Stripe se crée tout seul au 1er paiement.
-- Pour changer un nombre de textes plus tard (exemple : 200 pour le Mensuel) :
--   update public.plans set limits = limits || '{"ai_generations_per_month": 200}' where id = 'monthly';

insert into public.plans (id, name, monthly_price_cents, commitment_months, extra_shop_price_cents, limits, active) values
  ('team', 'Vitrine Équipe', 6900, 0, 1900, '{"ai_generations_per_month": 600}', true)
on conflict (id) do update set name = excluded.name, monthly_price_cents = excluded.monthly_price_cents,
  commitment_months = excluded.commitment_months, extra_shop_price_cents = excluded.extra_shop_price_cents,
  limits = public.plans.limits || excluded.limits, active = true;

update public.plans set limits = limits || '{"ai_generations_per_month": 150}' where id in ('monthly', 'annual', 'founder');
-- Le compteur du mois lit les textes d'une boutique depuis le 1er du mois : l'index (business_id, created_at)
-- existe déjà depuis la 1re version de la base.
