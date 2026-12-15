-- Dia em que cada fatura foi marcada como paga (mês da fatura → data), usado no saldo em conta.
alter table public.contas add column if not exists pagas_em jsonb;
