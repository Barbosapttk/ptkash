# PTKash — arquitetura

## Visão geral
App de página única (React 19 + Vite + TypeScript), hospedado no Vercel. Sem servidor próprio: o app pede login (Supabase Auth, e-mail e senha, cadastro aberto sem confirmação de e-mail) e fala direto com o Supabase. Só a prévia de demonstração do chat (build `single`) usa o modo sem conta.

```
Navegador (React)
 ├─ modo sem conta → IndexedDB do navegador (chave ptkash:estado:v1; fotos em ptkash:foto:<id>)
 ├─ modo com conta → Supabase (Postgres com RLS + Storage "notas")
 └─ Google Agenda  → API do Google direto do navegador (só de ida, agenda própria "PTKash")
```

## Pastas
| Caminho | O que tem |
|---|---|
| `src/main.tsx` | Entrada: tela de abertura, janela única, vírgula automática, login obrigatório (tela `Entrar`) |
| `src/store.tsx` | Estado do app (contexto React). Toda mudança passa por `atualizar()`. Também tem todos os cálculos: despesas do mês, fatura, limite do cartão, ciclo financeiro, entradas previstas, contas do mês, saldos de pendências e investimentos |
| `src/db.ts` | Cliente Supabase, conversão estado ⇄ linhas das tabelas, sincronização por diferença, fotos no Storage |
| `src/seed.ts` | Estado vazio do usuário novo, sugestões da planilha (categorias, entradas) e dados de teste (nov/2026 da planilha + dez/2026 e jan/2027 simulados) |
| `src/types.ts` | Tipos de todos os dados |
| `src/mascara.ts` | Vírgula automática em todo campo `inputMode="decimal"` |
| `src/google.ts` | Login do Google e sincronização da agenda "PTKash" |
| `src/ocr.ts` | Leitura da nota pela foto (tesseract.js, carregado só quando usado) |
| `src/util.ts` | Moeda, datas, mês da fatura, leitura de valores digitados, compressão das fotos |
| `src/pages/` | Telas: Inicio (Visão geral), Lancamentos, Cartoes, Contas, Pendencias, Investimentos, Planos, Resumo (do ano), Ajustes |
| `src/components/` | Formulários (gasto, entrada, "Recebi"), primeiro acesso, planejamento do ciclo, histórico do cartão, avisos, Google Agenda, janela única, gráficos, ícones |
| `supabase/migrations/` | Esquema do banco (aplicado no projeto "PTKash") |
| `public/` | Ícones (`icones/ptkash5-*`) e manifesto (app instalável no PC) |

## Modelo de dados
- **lancamentos** — cada gasto: data, valor total, descrição, categoria, pagamento (pix, débito, dinheiro, cartão), cartão, parcelas, foto, e ligações opcionais: `conta_id` (conta fixa paga), `pendencia_id` (pagamento de dívida), `investimento_id` (aporte), `anterior` (parcelamento que já existia antes do app).
- **rendas** — entradas de dinheiro: tipo de entrada e ligações opcionais `pendencia_id` (acerto de quem me devia) e `investimento_id` (resgate).
- **Despesas do mês** (`itensDoMes`): compras à vista no mês da compra; no cartão, no mês da fatura (uma parcela por fatura); recorrentes do cartão em todo mês ativo.
- **tipos_entrada** — `fixa` + `valorPrevisto` = esperada todo ciclo. Previsão não é certeza: o recebido soma aos poucos e o que falta nunca conta como dinheiro.
- **categorias** — com grupo (Moradia, Vida diária, Entretenimento, Economias, Obrigações, Diversos). Usuário novo começa sem nenhuma; as da planilha são só sugestões.
- **cartoes** — limite, fechamento e vencimento. Limite usado = parcelas das faturas a partir do mês atual ainda não pagas + recorrentes do mês.
- **recorrentes** — assinaturas de um cartão, de `inicio` até `fim`.
- **contas** — `despesa` (conta fixa: ao pagar vira lançamento) ou `fatura` (só marca a fatura como paga).
- **pendencias** — `devo` (dívida) ou `recebo` (me devem): valor total; saldo = total − lançamentos/entradas ligados.
- **investimentos** — nome, tipo, instituição, meta e `saldos` (1º = saldo inicial; cada atualização guarda o valor e o `ajuste` = rendimento). Saldo = inicial + aportes − resgates (até hoje) + ajustes.
- **planejamentos** — um por ciclo (chave = mês em que o ciclo começa): previsões de entradas, valor das contas, quanto pagar/receber de pendências e quanto investir; `revisado_em`.
- **preferencias** — `dia_ciclo` (dia em que começa o ciclo financeiro).
- **desejos** e **planos** — Quero comprar e A fazer.

Saldos de pendências e investimentos são **sempre calculados** a partir dos lançamentos ligados: editar ou apagar um lançamento atualiza tudo na hora.

No Supabase, toda tabela tem `user_id` e RLS: cada usuário só lê e altera as próprias linhas. Fotos ficam em `notas/<user_id>/<id>.jpg`, bucket privado.

## Testes
Os testes de navegador (Playwright) ficam fora do repositório, em `/home/claude/teste/` no ambiente do Claude: larguras 1440/1280/1024/860 sem texto saindo dos cartões, primeiro acesso, planejamento, pendências, investimentos, Google Agenda (com Google simulado), janela única e a auditoria de conexões (`auditoria.py`, `auditoria2.py`).

## Publicação
Push na `main` do GitHub → o Vercel constrói (`npm run build`, que roda a checagem de tipos) e publica em https://ptkash.vercel.app. O app mostra "Nova versão · Atualizar agora" quando há versão nova (`versao.json`).
