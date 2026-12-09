# Decisões e próximos passos

## Histórico (09/12/2026)
- Ideia: trocar a planilha mensal por um app com registro de gastos, foto da nota, cartões, contas e planos, ligado ao Google Agenda.
- Desenho das telas feito primeiro (celular e depois desktop, tema escuro).
- Etapa 1: app funcionando com dados no navegador e dados de teste de novembro.
- Banco no Supabase criado (projeto "PTKash"); a vaga do plano gratuito foi liberada pausando o "ELO COMERCIAL Teste".
- App publicado no Vercel; nome definido como **PTKash** (ptkash.vercel.app).
- Login deixado para depois: por enquanto o app funciona sem conta.
- Logo oficial do PTKash aplicado (menu, login e ícones).
- Compras no cartão passam a contar no mês da fatura, com parcelamento (até 24x) e cobranças recorrentes por cartão; limite do cartão com usado/disponível.
- Entradas ligadas por tipo; tipos fixos (Salário) aparecem como previstos todo mês.
- Orçamento saiu da tela; a Visão geral virou um painel com gráfico de rosca por grupo, histórico de 6 meses e média dos meses anteriores.
- Ajustes com Categorias (todas as da planilha), Tipos de entrada, Cartões e Dados.
- Banco (modo com conta): migração `20261209190000_parcelas_recorrentes_entradas.sql` — aplicar no Supabase junto com a publicação.

## Próximos passos
1. Carregar os dados de dezembro/2026 (mês de teste).
2. Google Agenda: contas a pagar e planos com data viram eventos e lembretes.
3. Ativar o login: Site URL no Supabase = https://ptkash.vercel.app, criar a conta, desligar novos cadastros, levar os dados do navegador para a nuvem.
4. Versão para iPhone (app web instalável).
5. Janeiro/2027: Ajustes → "Apagar lançamentos e começar do zero".
