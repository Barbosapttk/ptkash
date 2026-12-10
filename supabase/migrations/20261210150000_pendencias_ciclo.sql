-- Pendências (dívidas que eu tenho e valores que me devem), planejamento por ciclo e preferências do usuário.
create table public.pendencias (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  tipo text not null check (tipo in ('devo','recebo')),
  pessoa text not null, descricao text, valor numeric(12,2) not null check (valor >= 0),
  criada_em date not null, obs text,
  primary key (user_id, id)
);
-- Um planejamento por ciclo (ciclo = mês em que o ciclo começa). Os valores ficam em JSON (id -> valor).
create table public.planejamentos (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  ciclo text not null check (ciclo ~ '^\d{4}-\d{2}$'),
  entradas jsonb not null default '{}', contas jsonb not null default '{}', pendencias jsonb not null default '{}',
  revisado_em date,
  primary key (user_id, ciclo)
);
create table public.preferencias (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  dia_ciclo smallint check (dia_ciclo between 1 and 31)
);
alter table public.lancamentos add column pendencia_id text;
alter table public.rendas add column pendencia_id text;

do $$
declare t text;
begin
  foreach t in array array['pendencias','planejamentos','preferencias'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dono le" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono insere" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono altera" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono apaga" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
