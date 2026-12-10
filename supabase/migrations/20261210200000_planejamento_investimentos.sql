-- Planejamento do ciclo: quanto aplicar em cada investimento
alter table public.planejamentos add column investimentos jsonb not null default '{}';
