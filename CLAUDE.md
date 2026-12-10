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

## Regras do projeto
- Versão desktop é a principal; o celular (iPhone) vem depois, como app web instalável.
- Visual "Vidro escuro" (fixo, escolhido em 09/12/2026): fundo `#0C0C0F`, blocos translúcidos, menu lateral só com ícones, brilho vermelho suave no fundo (sem neon forte). Vermelho `#D62828` para ações, amarelo `#F5C518` só em detalhes. Fonte Sora. Estilos em `src/visuais.css`.
- Logo (definitivo, 09/12/2026): traço preto com detalhe vermelho, fundo transparente. Dentro do app (fundo escuro) usa a versão com traço claro (`src/assets/logo.webp` e `icone.png`), solta, nunca dentro de um quadrado. Ícones do sistema (`public/icones/ptkash4-*`, favicon) usam as cores originais com um contorno branco no formato do desenho, para aparecer em barra de tarefas clara ou escura. Trocar o nome do arquivo quando o ícone mudar, para o Windows atualizar.
- Por enquanto o app roda **sem login** (dados no navegador). O login com Supabase já existe em Ajustes e será ativado numa etapa futura.
- Compras no cartão contam nas despesas **do mês da fatura** (como na planilha). Compra parcelada: cada parcela conta no mês da sua fatura. Cobranças recorrentes do cartão entram em toda fatura enquanto ativas. Pagar a fatura **não** soma de novo.
- Entradas são ligadas a um **tipo de entrada** (Salário, Comissão...). Tipos marcados como fixos aparecem como "previstos" todo mês até serem recebidos.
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
- Usuário novo começa **vazio**: nenhuma categoria, tipo de entrada, cartão, conta ou recorrente pré-cadastrado. O **primeiro acesso** pede, nesta ordem: categorias, entradas, cartões, cobranças no cartão (assinaturas e parcelamentos em andamento) e contas fixas. As listas da planilha aparecem só como sugestões clicáveis. Dá para refazer em Ajustes → Dados.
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
