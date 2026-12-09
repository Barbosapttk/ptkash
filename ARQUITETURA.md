# PTKash — arquitetura

## Visão geral
App de página única (React 19 + Vite + TypeScript), hospedado no Vercel. Sem servidor próprio: o navegador guarda os dados (modo sem conta) ou fala direto com o Supabase (modo com conta).

```
Navegador (React)
 ├─ modo sem conta → IndexedDB do navegador (chave ptkash:estado:v1; fotos em ptkash:foto:<id>)
 └─ modo com conta → Supabase (Postgres com RLS + Storage "notas")
```

## Pastas
| Caminho | O que tem |
|---|---|
| `src/main.tsx` | Entrada: decide entre modo sem conta e com conta; mostra a tela de login quando pedida |
| `src/store.tsx` | Estado do app (contexto React). Toda mudança passa por `atualizar()`, que salva no IndexedDB ou manda as diferenças ao Supabase. Também tem os cálculos (gastos do mês, fatura, orçamento) |
| `src/db.ts` | Cliente Supabase, conversão estado ⇄ linhas das tabelas, sincronização por diferença, fotos no Storage |
| `src/seed.ts` | Categorias padrão, cartões, contas fixas e os dados de teste de novembro/2026 |
| `src/types.ts` | Tipos: Lancamento, Renda, Categoria, Cartao, Conta, Desejo, Plano |
| `src/ocr.ts` | Leitura da nota pela foto: OCR (tesseract.js, carregado só quando usado) e extração de valor, data, local e categoria |
| `src/pages/Resumo.tsx` | Resumo do ano |
| `src/util.ts` | Formatação de moeda e datas, leitura de valores digitados, compressão das fotos |
| `src/pages/` | Telas: Inicio (visão geral), Lancamentos, Cartoes, Contas, Planos, Ajustes |
| `src/components/` | Formulário de gasto, login, ícones, avisos e confirmações |
| `supabase/migrations/` | Esquema do banco |
| `public/` | Ícones e manifesto (app instalável no PC) |

## Modelo de dados
- **lancamentos** — cada gasto: data, valor total, descrição, categoria, forma de pagamento (pix, débito, dinheiro, cartão), cartão, número de parcelas, foto da nota, conta fixa de origem.
- **Despesas do mês** (`itensDoMes` em `src/store.tsx`): compras à vista no mês da compra; compras no cartão no mês da fatura, uma parcela por mês; recorrentes do cartão em todo mês ativo.
- **tipos_entrada** — Salário, Comissão etc.; `fixa` = esperada todo mês (aparece em "Entradas previstas").
- **recorrentes** — cobranças fixas de um cartão (assinaturas), de `inicio` até `fim`.
- **rendas** — entradas de dinheiro, ligadas a um tipo de entrada.
- **categorias** — com grupo (Moradia, Vida diária, Entretenimento, Economias, Obrigações, Diversos), igual à planilha.
- **orcamentos** — reservado para o futuro (fora da tela por enquanto).
- **cartoes** — limite, dias de fechamento e vencimento. O limite usado soma as parcelas das faturas a partir do mês atual que ainda não foram pagas. Compra depois do fechamento vai para a fatura do mês seguinte.
- **contas** — contas fixas. Tipo `despesa`: ao marcar como paga, vira um lançamento. Tipo `fatura`: só marca a fatura como paga (as compras já foram contadas).
- **desejos** e **planos** — o que quer comprar e o que quer fazer.

No Supabase, toda tabela tem `user_id` e regras RLS: cada usuário só lê e altera as próprias linhas. Fotos ficam em `notas/<user_id>/<id>.jpg`, bucket privado.

## Publicação
Push na `main` do GitHub → o Vercel constrói (`npm run build`) e publica em https://ptkash.vercel.app.
