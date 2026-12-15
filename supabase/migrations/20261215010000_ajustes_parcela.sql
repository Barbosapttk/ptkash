-- Valor cobrado de fato em parcelas específicas, quando o banco cobra centavos diferentes (parcela → valor).
alter table public.lancamentos add column if not exists ajustes_parcela jsonb;
