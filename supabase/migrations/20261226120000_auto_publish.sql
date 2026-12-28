-- Posts programmés qui partent tout seuls à l'heure prévue (choix du commerçant, post par post).
-- auto_publish            : le commerçant a choisi « Il part tout seul » pour CE post (faux par défaut).
-- auto_publish_by         : qui a donné cet accord (vérifié à chaque envoi : il doit encore avoir le droit de publier).
-- auto_publish_consent_at : quand l'accord a été donné (preuve de l'autorisation explicite).
-- auto_attempts           : essais déjà faits par le serveur (1 réessai, puis on laisse la main au commerçant).
-- auto_error              : pourquoi le post n'est pas parti tout seul (affiché dans l'appli, jamais de faux « Publié »).
alter table public.posts
  add column if not exists auto_publish boolean not null default false,
  add column if not exists auto_publish_by uuid references auth.users (id) on delete set null,
  add column if not exists auto_publish_consent_at timestamptz,
  add column if not exists auto_attempts int not null default 0,
  add column if not exists auto_error text;

create index if not exists posts_auto_due on public.posts (scheduled_at) where status = 'scheduled' and auto_publish;

-- Mot de passe de la tâche planifiée (tiré au hasard, jamais lisible par l'appli).
insert into public.app_secrets (name, value)
  values ('publish_scheduled_cron', encode(extensions.gen_random_bytes(24), 'hex'))
  on conflict (name) do nothing;

-- Toutes les 5 minutes : publie les posts dont l'heure est arrivée (la fonction n'est appelée que s'il y en a).
select cron.unschedule('vitrine-publish-scheduled') where exists (select 1 from cron.job where jobname = 'vitrine-publish-scheduled');
select cron.schedule('vitrine-publish-scheduled', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://fcnkaomxrmcprqrmpycu.supabase.co/functions/v1/publish-scheduled',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select value from public.app_secrets where name = 'publish_scheduled_cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000)
  where exists (select 1 from public.posts where status = 'scheduled' and auto_publish and scheduled_at <= now())
$$);
