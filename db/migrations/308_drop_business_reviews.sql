-- Objetivo: remover sistema de avaliações (não utilizado no produto)
-- Escopo: DROP TABLE public.business_reviews; DROP COLUMN public.businesses.reviews_enabled
-- RLS: n/a (tabela removida; suas policies caem em cascata junto com a tabela)
-- GRANTs: nenhum

drop table if exists public.business_reviews cascade;

alter table public.businesses drop column if exists reviews_enabled;
