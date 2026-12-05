-- Objetivo: configurações globais da plataforma (feature flags controladas pelo admin)
-- Escopo: tabela public.platform_settings (key/value) + seed da trava da página simplificada
-- RLS: ativa, SEM policies públicas — acesso somente via service_role (server-side)
-- GRANTs: apenas service_role (anon/authenticated não recebem acesso)

create table if not exists public.platform_settings (
  key        text primary key,
  value      jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.platform_settings enable row level security;

grant select, insert, update on table public.platform_settings to service_role;

-- Seed: trava ligada — a página pública simplificada (AgendaTemplate) começa
-- DESATIVADA para o público enquanto o novo visual está em desenvolvimento.
insert into public.platform_settings (key, value)
values ('simplified_public_page_enabled', 'false'::jsonb)
on conflict (key) do nothing;
