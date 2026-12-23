-- Orçamento do ciclo (versão 1.2, em teste): divisão da sobra prevista entre os grupos do dia a dia.
-- { grupos: { "Vida diária": 90, ... } (% que somam 100), desmarcadas: [categoriaId], categorias: { categoriaId: % dentro do grupo } }
alter table public.planejamentos add column if not exists orcamento jsonb;
