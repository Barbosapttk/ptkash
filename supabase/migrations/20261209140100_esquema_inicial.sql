-- Minhas Finanças: cada linha pertence a um usuário (user_id) e só ele enxerga.
create table public.categorias (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, grupo text not null,
  primary key (user_id, id)
);
create table public.cartoes (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, cor text not null default '#2F3238',
  dia_fechamento smallint check (dia_fechamento between 1 and 31),
  dia_vencimento smallint check (dia_vencimento between 1 and 31),
  primary key (user_id, id)
);
create table public.lancamentos (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data date not null, valor numeric(12,2) not null check (valor >= 0),
  descricao text not null default '', categoria_id text not null,
  pagamento text not null check (pagamento in ('pix','debito','dinheiro','cartao')),
  cartao_id text, foto_id text, conta_id text,
  criado_em timestamptz not null default now(),
  primary key (user_id, id)
);
create index lancamentos_data_idx on public.lancamentos (user_id, data);
create table public.rendas (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  data date not null, descricao text not null, valor numeric(12,2) not null check (valor >= 0),
  primary key (user_id, id)
);
create table public.orcamentos (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  mes text not null check (mes ~ '^\d{4}-\d{2}$'), categoria_id text not null,
  valor numeric(12,2) not null check (valor >= 0),
  primary key (user_id, mes, categoria_id)
);
create table public.contas (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, valor numeric(12,2) not null default 0,
  dia_vencimento smallint check (dia_vencimento between 1 and 31),
  tipo text not null check (tipo in ('despesa','fatura')),
  categoria_id text, cartao_id text,
  faturas_pagas text[] not null default '{}',
  primary key (user_id, id)
);
create table public.desejos (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  nome text not null, preco numeric(12,2) not null default 0, guardado numeric(12,2) not null default 0,
  prioridade text not null default 'media' check (prioridade in ('alta','media','baixa')),
  comprado boolean not null default false,
  primary key (user_id, id)
);
create table public.planos (
  id text not null, user_id uuid not null default auth.uid() references auth.users on delete cascade,
  titulo text not null, data date, custo numeric(12,2), feito boolean not null default false,
  primary key (user_id, id)
);

do $$
declare t text;
begin
  foreach t in array array['categorias','cartoes','lancamentos','rendas','orcamentos','contas','desejos','planos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "dono le" on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono insere" on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono altera" on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);
    execute format('create policy "dono apaga" on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- Fotos das notas: bucket privado, cada usuário só na própria pasta (<user_id>/...)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notas', 'notas', false, 5242880, array['image/jpeg','image/png','image/webp']);
create policy "notas: dono le" on storage.objects for select to authenticated
  using (bucket_id = 'notas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "notas: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'notas' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "notas: dono apaga" on storage.objects for delete to authenticated
  using (bucket_id = 'notas' and (storage.foldername(name))[1] = (select auth.uid())::text);
