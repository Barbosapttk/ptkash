-- Versão 1.2: pagamento antecipado de fatura, parcelamento da fatura com o banco e parcelas antecipadas.
-- Só acrescenta colunas jsonb; as políticas de RLS das tabelas continuam valendo.
alter table public.contas add column if not exists movimentos jsonb;
alter table public.lancamentos add column if not exists cartao_extra jsonb;
