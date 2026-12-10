# Decisões e próximos passos

## Histórico

### 09/12/2026
- Ideia: trocar a planilha mensal por um app com registro de gastos, foto da nota, cartões, contas e planos, ligado ao Google Agenda.
- Etapa 1: app funcionando com dados no navegador; banco no Supabase (projeto "PTKash"); publicado no Vercel como **PTKash**. Login fica para o fim.
- Compras no cartão contam no mês da fatura, com parcelamento e recorrentes; limite com usado/disponível.
- Painel com rosca por grupo, gasto por categoria com média, de onde veio o dinheiro e últimos 6 meses. Resumo do ano em aba separada.
- Edição de lançamentos, busca em todos os meses, leitura da nota pela foto.
- Visual "Vidro escuro" fixo, com brilho suave.

### 10/12/2026
- Logo definitivo (arquivo do Patrick) em todo lugar, sem inverter cores e sem quadrado.
- Usuário novo começa vazio; primeiro acesso em 4 etapas com sugestões clicáveis. "Apagar tudo e começar do zero" em Ajustes → Dados.
- Dados de teste: novembro (planilha) + dezembro e janeiro simulados, para ver a média dos meses.
- Google Agenda (só de ida, agenda "PTKash", sem custo: nível padrão da API, sem cartão).
- Uma janela só, tela de abertura, setas do mês fixas.
- **Pendências** (Eu devo / Me devem): pagamentos aos poucos; pagamento conta como gasto do mês.
- **Ciclo financeiro** a partir do dia do salário e **Planejamento do ciclo** (entradas, contas, dívidas e investimentos, resumo com sobra prevista).
- Previsão de entrada não é certeza: "R$ X de R$ Y previstos", recebida aos poucos; "Recebi" já sabe a entrada.
- Vírgula automática em todos os valores; formulário aprende categoria e pagamento; "Lançar de novo".
- Cartão com histórico no cadastro: compras do mês, fatura fechada, parcelamentos, assinaturas.
- Avisos no painel: contas vencendo e limite do cartão em 80%+; "Paguei" direto no painel.
- **Investimentos**: aplicações com meta, aporte (gasto do mês), resgate (entrada) e atualização de saldo (rendimento).
- **Login**: cada pessoa cria a própria conta no site (sem confirmação de e-mail), dados no Supabase separados por usuário; oferta de levar os dados do computador para a conta; Ajustes → Conta (trocar senha, sair, instalar o app). Google Agenda só para o Patrick por enquanto. App liberado para o Patrick e 2 amigos testarem.
- Auditoria de conexões: todo valor lançado aparece certo no painel, Lançamentos, Resumo do ano, Cartões, Contas a pagar, Pendências e Investimentos.

## Próximos passos
1. Usar dezembro/2026 como mês de teste no dia a dia.
2. Conectar o Google Agenda em produção e conferir os eventos.
3. Antes de janeiro: tirar o botão "Inserir dados de teste" e fazer "Apagar tudo e começar do zero".
4. Acompanhar os testes dos amigos; decidir se o Google Agenda é liberado para eles (adicionar o Gmail como usuário de teste no Google Cloud e em `src/google.ts`).
5. Versão para iPhone (app web instalável).
6. Ideias em aberto: patrimônio no painel (investido − dívidas), orçamento por categoria.
