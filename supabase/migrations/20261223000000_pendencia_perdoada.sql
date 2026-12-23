-- Pendência perdoada: o resto que foi perdoado (valor e data). Sai do saldo sem lançar entrada nem gasto.
alter table public.pendencias add column if not exists perdoado jsonb;
