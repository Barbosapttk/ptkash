-- Dia do mês em que a cobrança recorrente cai no cartão (define em que fatura entra e quando ocupa o limite).
alter table public.recorrentes add column if not exists dia smallint check (dia between 1 and 31);
