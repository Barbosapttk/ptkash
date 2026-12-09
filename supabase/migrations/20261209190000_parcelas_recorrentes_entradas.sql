-- PTKash v2: parcelas, limite do cartão, compras recorrentes no cartão e tipos de entrada.
alter table public.lancamentos add column parcelas smallint not null default 1 check (parcelas between 1 and 48);
alter table public.cartoes add column limite numeric(12,2) check (limite >= 0);
alter table public.rendas add column tipo_id text;

-- Planos viram tarefas/compromissos: data marcada ou período (semana, mês, ano); sem custo.
alter table public.planos drop column custo;
alter table public.planos add column prazo text not null default 'mes' check (prazo in ('data','semana','mes','ano'));
alter table public.planos add column hora text;
alter table public.planos add column obs text;
alter table public.planos add column criado_em date not null default current_date;

create table public.tipos_entrada (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, fixa boolean not null default false,
  valor_previsto numeric(12,2), dia smallint check (dia between 1 and 31),
  primary key (user_id, id)
);
create table public.recorrentes (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  cartao_id text not null, descricao text not null, valor numeric(12,2) not null check (valor >= 0),
  categoria_id text not null,
  inicio text not null check (inicio ~ '^\d{4}-\d{2}$'), fim text check (fim ~ '^\d{4}-\d{2}$'),
  primary key (user_id, id)
);

do $$
declare t text;
begin
  foreach t in array array['tipos_entrada','recorrentes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dono le" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono insere" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono altera" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono apaga" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;
