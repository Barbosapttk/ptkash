# PTKash — instruções para o Claude

App pessoal de finanças do Patrick: gastos com foto da nota, cartões de crédito, contas a pagar, orçamento por categoria e planos. Tudo em português do Brasil.

## Onde está cada coisa
- **Produção:** https://ptkash.vercel.app — projeto Vercel `ptkash`; cada push na `main` publica sozinho.
- **Código:** GitHub `Barbosapttk/ptkash`. Pasta local: `C:\Users\patri\Documents\Projetos Claude\PTKash`.
- **Banco:** Supabase, projeto "PTKash" (`twmcsppxjlbnynebauoh`, região São Paulo). Esquema em `supabase/migrations/`.
- **Backups dos dados:** `C:\Users\patri\Documents\Projetos Claude\Backups\PTKash`.
- Detalhes técnicos: `ARQUITETURA.md`. Decisões e próximos passos: `docs/`.

## Nunca mexer
- Supabase "ELO COMERCIAL" (`sdbqqsfgfnqtofdbagdk`), Vercel "elo-comercial" e o repositório ELO-Comercial: são o sistema de trabalho em produção.
- Supabase "ELO COMERCIAL Teste": pausado para liberar a vaga do plano gratuito. Não reativar.

## Versão
- **1.0 fechada em 10/12/2026** (tag `v1.0` no GitHub). Em teste com o Patrick e 2 amigos; feedback chega em Word com prints.
- Depois da 1.0 (aguardando publicar): passo "Seus investimentos" no primeiro acesso e aba "A receber".

## Regras do projeto
- Versão desktop é a principal; o celular (iPhone) vem depois, como app web instalável.
- Visual "Vidro escuro" (fixo, escolhido em 09/12/2026): fundo `#0C0C0F`, blocos translúcidos, menu lateral com ícones e legenda curta e discreta embaixo (Início, Lançamentos, Cartões, A pagar, A receber, Pendências, Investimentos, Planos, Ano, Ajustes; Gasto e Entrada), brilho vermelho suave no fundo (sem neon forte). Vermelho `#D62828` para ações, amarelo `#F5C518` só em detalhes. Fonte Sora. Estilos em `src/visuais.css`.
- Logo (definitivo, 10/12/2026, arquivo enviado pelo Patrick): letras pretas com contorno branco, galhos e chifres brancos, detalhe vermelho, fundo transparente. Usado como está, sem inverter cores e sem quadrado em volta: `src/assets/logo.webp`, `icone.png`, ícones do sistema `public/icones/ptkash5-*` e favicon. Trocar o nome do arquivo quando o ícone mudar, para o Windows atualizar.
- **Login obrigatório** (publicado em 10/12/2026): tela de entrar, criar conta (nome, e-mail, senha de 8+), esqueci a senha e nova senha (`src/components/Entrar.tsx`). Cada pessoa cria a própria conta no site e os dados ficam no Supabase, separados por usuário (RLS). Conta nova num computador com dados do modo sem conta: oferece levar tudo (com fotos) para a conta. Ajustes → Conta: trocar senha, sair e instalar o app no computador (também no fim do primeiro acesso). `preferencias.configurado` guarda o primeiro acesso. A prévia do chat (build `single`) continua sem login, como demonstração.
- No Supabase, "Confirm email" precisa estar desligado (o e-mail gratuito só entrega para a equipe do projeto). "Esqueci a senha" só funciona para quem recebe esses e-mails; para os amigos, o Patrick pede e eu troco a senha.
- Google Agenda liberado só para o Patrick. A lista em `src/google.ts` guarda só a "digital" do e-mail (nunca o e-mail, porque o arquivo vai para o navegador de qualquer visitante).
- **Segurança** (revisão de 10/12/2026): a chave `sb_publishable_...` e o Client ID do Google são públicos por natureza e aparecem no site; a proteção real é o RLS (todas as tabelas e o bucket `notas` só para o dono; anônimo sem acesso). Nunca colocar no app chave secreta (`sb_secret`/service_role) nem segredo do Google. `vercel.json` manda CSP (Supabase, Google GSI/Calendar, Google Fonts, OCR com `wasm-unsafe-eval` e worker `blob:`), X-Frame-Options DENY, nosniff, Referrer-Policy e Permissions-Policy (câmera só do próprio site). Origem externa nova = acrescentar na CSP e testar (`/home/claude/teste/servidor_csp.py` + `csp_ocr.py`). Nada de dado pessoal real no código.
- Compras no cartão contam nas despesas **do mês da fatura** (como na planilha). Compra parcelada: cada parcela conta no mês da sua fatura. Cobranças recorrentes do cartão entram em toda fatura enquanto ativas. Pagar a fatura **não** soma de novo.
- Entradas são ligadas a um **tipo de entrada** (Salário, Comissão...). **Previsão não é certeza**: tipos fixos (com valor previsto) e as previsões do planejamento aparecem em "Entradas previstas" como "R$ X de R$ Y previstos", recebidos aos poucos (vários lançamentos). O que falta nunca conta como dinheiro recebido e some no fim do ciclo.
- **Ciclo financeiro**: começa no dia escolhido (normalmente o do salário; Ajustes → Tipos de entrada e primeiro acesso) e vai até a véspera do mesmo dia no mês seguinte; é identificado pelo mês em que começa. Os gráficos e totais continuam no mês do calendário; o ciclo vale para o planejamento e as entradas previstas.
- **Planejamento do ciclo** (`src/components/PlanejarCiclo.tsx`): cartão no topo do painel ("Hora de planejar o ciclo") e passo a passo Entradas → Contas (valor do boleto do ciclo, com média sugerida) → Dívidas e investimentos (quanto pagar/receber/aplicar) → Resumo (deve entrar, deve sair, sobra prevista, valor por semana). Fica em `planejamentos[ciclo]`. O valor da conta no ciclo vira o novo padrão. Lembrete mensal no Google Agenda no dia do ciclo.
- **Contas a receber** (aba "A receber", `src/pages/Receber.tsx`, irmã de A pagar): entradas previstas do ciclo do mês aberto (o ciclo que começa nele), com valor previsto editável, recebido, barra e "Recebi". Ao mudar o valor o app pergunta: **Só este ciclo** (vai para `planejamentos[ciclo].entradas`, sem marcar o planejamento como feito) ou **Sempre** (vira o valor previsto do tipo, que passa a ser fixo, e vale também neste ciclo). "Outras entradas": tipos sem previsão no ciclo, para prever ou registrar. "Me devem" (pendências) aparece à parte, fora da previsão. O cartão "Entradas previstas" do painel tem "Ver todas".
- **Pendências** (aba própria): "Eu devo" (dívidas sem data certa) e "Me devem". Cada pagamento é um gasto do mês ligado à pendência (`pendenciaId`, categoria "Pagamento de dívidas", grupo Obrigações) e cada recebimento é uma entrada ("Acerto de quem me devia"). Saldo = valor total − pagamentos; quitadas vão para o histórico.
- **Investimentos** (aba própria, `src/pages/Investimentos.tsx`): cada aplicação tem nome, tipo, instituição, meta e histórico de saldo (`saldos`: o 1º é o saldo inicial; cada "Atualizar saldo" guarda o valor informado e o `ajuste` = rendimento). Saldo = inicial + aportes − resgates (até hoje) + ajustes. **Aporte** = gasto do mês (categoria "Aportes em investimentos", grupo Economias, `investimentoId`); **resgate** = entrada ("Resgate de investimento").
- **Tudo se conecta**: aportes/resgates e pagamentos/acertos de pendências podem ser lançados pela aba própria ou pelos formulários normais (categoria "Aportes em investimentos" → "Em qual investimento?"; tipo "Resgate de investimento" → "De qual investimento?"; categoria "Pagamento de dívidas" → "Qual dívida?"). Editar ou apagar o lançamento atualiza o saldo na hora (saldos são calculados, nunca guardados). Ao editar, a ligação existente é mantida. "Lançar de novo" mantém a ligação. Desejo só vira "comprado" quando o gasto é salvo. Cartão com cobranças que já entraram em faturas não pode ser excluído. O planejamento do ciclo inclui quanto aplicar em cada investimento.
- Auditoria de conexões (10/12/2026): testes em `/home/claude/teste/auditoria.py` e `auditoria2.py` conferem painel × Lançamentos × Resumo do ano × Cartões × Contas a pagar × Pendências × Investimentos.
- **Começar do zero** (Ajustes → Dados): apaga tudo (inclusive categorias, entradas, cartões, contas, pendências) e abre o primeiro acesso.
- **Valores com vírgula automática** (`src/mascara.ts`): todo `<input inputMode="decimal">` vira campo de reais estilo banco (1 → 0,01 · 123456 → 1.234,56). Campos de valor novos devem usar `inputMode="decimal"`.
- **"Recebi"** nas Entradas previstas abre uma janela curta já com o tipo (valor sugerido = o que falta; "Recebi o valor todo"). A Nova entrada completa fica para o botão do menu. O acerto de quem me devia é um tipo de entrada ("Acerto de quem me devia") que pede "Quem pagou?".
- No Novo gasto, "Qual dívida?" só aparece com a categoria "Pagamento de dívidas". O formulário aprende: nome já usado → mesma categoria e forma de pagamento; gasto novo começa com o último pagamento usado. Em Lançamentos há "Lançar de novo".
- **Cartão com histórico** (`src/components/JaNoCartao.tsx`, no primeiro acesso e em Ajustes → Cartões): fatura atual (total da fatura aberta, sem parcelas e assinaturas), fatura fechada a pagar, parcelamentos em andamento e assinaturas. Cada aba mostra as datas (fecha/vence). Fatura atual e fechada não pedem categoria: vão para "Saldo anterior do cartão" (grupo Obrigações, id `saldo-cartao`, criada sozinha), porque misturam várias compras. O primeiro acesso tem 5 etapas: categorias, entradas (com o dia do ciclo), cartões, contas fixas e investimentos (opcional: nome, tipo, instituição e saldo de hoje; também avisa se ficou algo sem "Adicionar"). Valor digitado no cartão sem clicar em "Adicionar" não se perde: o botão fica vermelho e o "Continuar" pergunta se quer adicionar.
- **Dica do cartão** (`src/components/NotaCartao.tsx`): cartão não é categoria, é forma de pagamento. Aparece na etapa de categorias e ao digitar uma categoria com "cartão/fatura/crédito/débito" (primeiro acesso e Ajustes).
- Painel: avisos de contas que vencem em até 3 dias (ou atrasadas) e cartões com 80%+ do limite; "Paguei" direto nas contas.
- Nomes de telas, categorias e botões: o Patrick prefere que eu sugira nomes modernos e profissionais.
- Orçamento por categoria está fora da tela por enquanto; o painel mostra o gasto real e a média dos meses anteriores.
- Categorias, tipos de entrada, cartões (limite, fechamento, vencimento) e recorrentes são configurados em Ajustes. Ao excluir uma categoria usada, o que estava nela vai para "Outros" (criada se não existir).
- Planos tem duas partes: **A fazer** (tarefas e compromissos, sem valor: data marcada, esta semana, este mês ou este ano; é a parte que vai para o Google Agenda) e **Quero comprar** (itens com preço).
- **Google Agenda** (`src/google.ts`, `src/components/GoogleAgenda.tsx`, aba em Ajustes): só de ida (app → Google), login do Google no navegador (Google Identity Services, sem servidor nem segredo), escopo `calendar.app.created`, agenda própria "PTKash". Client ID `167540336845-ig1a378beej3hb37n60sapmnsiifi3g0.apps.googleusercontent.com` (projeto no Google Cloud do Patrick, sem faturamento; origens autorizadas: ptkash.vercel.app e localhost). Eventos com id fixo derivado do item; a sincronização cria/atualiza e apaga o que saiu. Contas fixas e faturas: mensal no vencimento, aviso 9h da véspera. A fazer com data: no dia/hora, aviso 1h e 1 dia antes; semana: segunda 8h; mês: dia 1 e 5 dias antes do fim; ano: início de cada trimestre. O id da agenda fica no navegador (`localStorage` ptkash:google). O acesso dura ~1h; enquanto vale, cada mudança é enviada sozinha.
- **Uma janela só**: `src/components/JanelaUnica.tsx` usa Web Locks; uma segunda janela mostra o aviso "já está aberto em outra janela" com "Usar nesta janela" (a antiga para). O manifesto tem `launch_handler: focus-existing`.
- **Tela de abertura**: só o logo, ~1 s, ao abrir o app (some quando os dados carregam).
- Título do mês com largura fixa: as setas de mês não mudam de lugar.
- Dados de teste (Ajustes → Dados → "Inserir dados de teste", e no primeiro acesso): novembro/2026 da planilha + dezembro/2026 e janeiro/2027 simulados.
- A aba **Resumo do ano** fica separada do mês a mês (Visão geral).
- **Leitura da nota pela foto**: OCR no próprio navegador (tesseract.js, arquivos servidos pelo site em `/ocr/`, copiados de `node_modules` no build). Só preenche campos que o usuário ainda não mexeu.
- Lançamentos e entradas podem ser **editados**; a busca em Lançamentos procura em todos os meses (descrição, categoria, cartão, tipo de entrada ou valor) e deve continuar discreta (um campo só).
- Nenhum texto pode sair da área do seu cartão, inclusive com zoom do navegador: testar em larguras de 1440, 1280, 1024 e 860px.
- Usuário novo começa **vazio**: nenhuma categoria, tipo de entrada, cartão, conta ou recorrente pré-cadastrado. O **primeiro acesso** pede, nesta ordem: categorias, entradas, cartões (com o que já está em cada um), contas fixas e investimentos. As listas da planilha aparecem só como sugestões clicáveis. Dá para refazer em Ajustes → Dados.
- Dados de novembro/2026 (planilha) são para teste; dezembro/2026 é o mês de teste; uso real a partir de janeiro/2027.
- Valores em reais, formato brasileiro (`R$ 1.234,56`), datas `dd/mm/aaaa` na tela.

## Como trabalhar
- `npm install` e `npm run dev` para rodar localmente; `npm run build` antes de publicar (o build roda a checagem de tipos).
- Mudança no banco: criar uma nova migração em `supabase/migrations/` e aplicar no projeto "PTKash"; manter RLS em toda tabela nova.
- Mensagens de commit em português.

## Commits e publicação
- Fazer commit e push **só quando o Patrick pedir**. Push na `main` publica direto em produção (ptkash.vercel.app), então rodar `npm run build` sem erros antes.
- O código pode ser alterado por dois caminhos: pelo chat do Claude (que envia direto ao GitHub) e pelo Claude Code no VS Code, na pasta local. Antes de mexer na pasta local, fazer **Pull** para trazer o que foi enviado pelo chat; depois do trabalho local, commit + **Push** para o GitHub ficar igual.
- Ao terminar, dizer o que foi enviado (resumo do commit) e se o Vercel publicou.
