-- Dívida parcelada (1.2, em teste): a conta fixa da parcela fica ligada à pendência ("Eu devo").
-- Cada "Paguei" dessa conta vira um pagamento da dívida e desconta do saldo devedor.
alter table public.contas add column if not exists pendencia_id text;
