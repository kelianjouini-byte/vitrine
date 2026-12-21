-- Coût de l'IA par client (tableau de bord de Kelian, 21 déc. 2026).
-- Une ligne par appel à une IA qui a répondu (réussi ou non : un appel raté est aussi facturé),
-- avec le nombre de tokens, le modèle et le prix calculé au moment de l'appel.
-- Écrit seulement par les Edge Functions (clé service) ; aucun accès depuis l'appli.
create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.businesses (id) on delete cascade,
  -- Pour les appels faits à l'inscription, avant que la boutique existe (recherche de la boutique).
  user_id uuid references auth.users (id) on delete cascade,
  -- post, overlay, ideas, report, detect, occasions
  feature text not null,
  provider text not null,
  model text not null,
  tokens_in int not null default 0,
  tokens_out int not null default 0,
  -- Recherches Google faites par l'IA (facturées à part au-delà du quota gratuit).
  searches int not null default 0,
  -- Prix « catalogue » en dollars, même quand l'IA gratuite est utilisée.
  cost_usd numeric(12, 6) not null default 0,
  -- true quand la facturation de l'IA était activée (secret AI_PAID=1) : coût réellement payé.
  billed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ai_usage_business_time on public.ai_usage (business_id, created_at desc);
create index if not exists ai_usage_user_time on public.ai_usage (user_id, created_at desc);
create index if not exists ai_usage_time on public.ai_usage (created_at desc);
alter table public.ai_usage enable row level security;
-- Aucune policy : ni les commerçants ni les employés ne lisent cette table.
