-- Quando cada entrada foi lançada (os gastos já tinham). A conferência da semana usa para mostrar o que foi lançado desde a última,
-- mesmo quando a data do lançamento é antiga (ex.: saldo de cartão cadastrado hoje com data da fatura).
alter table public.rendas add column if not exists criado_em timestamptz not null default now();
