-- Compteur public de l'offre fondateur : le site de présentation affiche le vrai nombre de places restantes.
-- Ne renvoie qu'un nombre (aucune donnée de client). Même règle que la fonction billing (abonnements fondateur en cours).
create or replace function public.founder_places_left()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case when p.active then greatest(p.places - (
    select count(*) from public.subscriptions s
    where s.plan = 'founder' and s.stripe_subscription_id is not null
      and s.status in ('trialing', 'active', 'past_due', 'unpaid', 'paused')
  ), 0)::integer else 0 end
  from public.plans p where p.id = 'founder';
$$;

revoke all on function public.founder_places_left() from public;
grant execute on function public.founder_places_left() to anon, authenticated;
