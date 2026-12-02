-- Sécurité (audit du 2 déc. 2026) : la date de création d'une boutique sert de début à l'essai gratuit de 15 jours.
-- Avant ce correctif, un commerçant un peu bricoleur pouvait la changer depuis son navigateur
-- et se redonner 15 jours gratuits à l'infini. Désormais, seule la base fixe cette date :
--  - à la création : toujours « maintenant » ;
--  - ensuite : elle ne bouge plus (sauf par le serveur, ex. un geste commercial de Kelian).
-- Aucune donnée existante n'est modifiée.
create or replace function public.businesses_lock_created_at() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.created_at := now();
    elsif new.created_at is distinct from old.created_at then
      new.created_at := old.created_at;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists businesses_lock_created_at on public.businesses;
create trigger businesses_lock_created_at before insert or update on public.businesses
  for each row execute function public.businesses_lock_created_at();

-- Les mots de passe trop courts sont refusés par l'appli (8 caractères minimum pour un nouveau mot de passe).
