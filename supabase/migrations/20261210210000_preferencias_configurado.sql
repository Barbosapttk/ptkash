-- Guarda se o usuário já concluiu o primeiro acesso (para não abrir o passo a passo de novo em outro aparelho)
alter table public.preferencias add column configurado boolean;
