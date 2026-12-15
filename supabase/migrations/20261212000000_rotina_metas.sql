-- Rotina e metas (Planos). Aplicada no projeto "PTKash" em 14/12/2026.
-- Tarefas: repetição, sequência, valor previsto, categoria e o gasto lançado a partir dela.
alter table public.planos add column if not exists repete text;
alter table public.planos add column if not exists serie text;
alter table public.planos add column if not exists valor numeric;
alter table public.planos add column if not exists categoria_id text;
alter table public.planos add column if not exists lancamento_id text;
-- Metas (antes "Quero comprar"): data desejada (AAAA-MM) e investimento ligado.
alter table public.desejos add column if not exists data_alvo text;
alter table public.desejos add column if not exists investimento_id text;
-- Planejamento do ciclo: quanto separar para cada meta.
alter table public.planejamentos add column if not exists metas jsonb not null default '{}'::jsonb;
-- Campos novos de tarefas (área, checklist, avisos, anexo, origem, repetição avançada, pausa, hábito, pacote),
-- de metas (tipo, referência, %, ano, marcos) e de preferências (lembretes) ficam numa coluna jsonb `extra`.
alter table public.planos add column if not exists extra jsonb;
alter table public.desejos add column if not exists extra jsonb;
alter table public.preferencias add column if not exists extra jsonb;

-- Contas e entradas que variam todo mês (luz, comissão): a previsão usa a média
alter table public.contas add column if not exists variavel boolean not null default false;
alter table public.tipos_entrada add column if not exists variavel boolean not null default false;
