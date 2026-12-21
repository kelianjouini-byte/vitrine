-- Les comptes commencent souvent sans e-mail (connexion anonyme) : l'e-mail arrive ensuite dans auth.users,
-- mais la copie public.users.email restait vide. Les e-mails de fin d'essai et le paiement par e-mail la lisent.
create or replace function public.sync_user_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.users set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end $$;
revoke execute on function public.sync_user_email() from public, anon, authenticated;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (new.email is distinct from old.email) execute function public.sync_user_email();

-- Rattrapage des comptes existants.
update public.users u set email = a.email
  from auth.users a
  where a.id = u.id and a.email is not null and u.email is distinct from a.email;

-- Jours de fermeture, congés et « Mes dates à moi » : partagés entre les téléphones de la boutique.
alter table public.businesses
  add column if not exists closed_days smallint[],
  add column if not exists holidays jsonb,
  add column if not exists my_dates jsonb;
