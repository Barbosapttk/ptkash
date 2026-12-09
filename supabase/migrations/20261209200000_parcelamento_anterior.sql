-- Parcelamentos que já existiam antes de começar a usar o app (cadastrados no primeiro acesso).
alter table public.lancamentos add column anterior boolean not null default false;
