# PTKash

App pessoal de finanças: gastos com foto da nota, cartões de crédito, contas a pagar, pendências (dívidas e valores a receber), investimentos, planejamento do ciclo e planos ligados ao Google Agenda.

- **Frontend:** React + Vite + TypeScript
- **Dados e login:** Supabase (projeto "PTKash", região São Paulo). Tabelas com RLS: cada usuário só vê os próprios dados. Fotos das notas no bucket privado `notas`.
- **Hospedagem:** Vercel (deploy automático a cada push na `main`).

## Acesso

- Cada pessoa cria a própria conta em https://ptkash.vercel.app (e-mail e senha) e começa vazia, pelo primeiro acesso. Os dados ficam no Supabase, separados por usuário.
- Depois de entrar, dá para instalar o app no computador (Ajustes → Conta).
- A prévia usada no chat (build `single`) roda sem conta, só como demonstração.

## Rodar no computador

```bash
npm install
npm run dev
```

As chaves do Supabase usadas pelo app são públicas (publishable key); a proteção dos dados é feita pelas regras RLS do banco.
Para apontar para outro projeto, crie um `.env.local` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Estrutura

- `src/pages/` — telas (Visão geral, Lançamentos, Cartões, Contas, Pendências, Investimentos, Planos, Resumo do ano, Ajustes)
- `src/store.tsx` — estado do app; cada mudança é enviada ao Supabase só com as diferenças (`src/db.ts`)
- `src/seed.ts` — estado vazio, sugestões da planilha e dados de teste (nov/2026 + dez/2026 e jan/2027 simulados)
- `supabase/migrations/` — esquema do banco
- `CLAUDE.md`, `ARQUITETURA.md`, `docs/` — instruções, arquitetura e decisões
