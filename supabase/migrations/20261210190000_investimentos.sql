-- Investimentos: aplicações com histórico de saldo (jsonb). Aportes e resgates ficam em lancamentos/rendas.
create table public.investimentos (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, tipo text not null, instituicao text, meta numeric(14,2), obs text,
  saldos jsonb not null default '[]',
  primary key (user_id, id)
);
alter table public.lancamentos add column investimento_id text;
alter table public.rendas add column investimento_id text;
alter table public.investimentos enable row level security;
create policy "dono le" on public.investimentos for select to authenticated using ((select auth.uid()) = user_id);
create policy "dono insere" on public.investimentos for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "dono altera" on public.investimentos for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dono apaga" on public.investimentos for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.investimentos to authenticated;
revoke all on public.investimentos from anon;
