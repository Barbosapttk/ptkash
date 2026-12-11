-- Como cada investimento rende (para estimar o saldo bruto) e as taxas de referência informadas pelo usuário.
alter table public.investimentos add column if not exists rendimento jsonb;
-- taxas: { cdi, ipca, atualizadoEm }  ·  conferencia: { dia (0=domingo..6), ultima (data) }
alter table public.preferencias add column if not exists taxas jsonb;
alter table public.preferencias add column if not exists conferencia jsonb;
