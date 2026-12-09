# PTKash

App pessoal de finanças: gastos com foto da nota, cartões de crédito, contas a pagar, orçamento por categoria e planos.

- **Frontend:** React + Vite + TypeScript
- **Dados e login:** Supabase (projeto "PTKash", região São Paulo). Tabelas com RLS: cada usuário só vê os próprios dados. Fotos das notas no bucket privado `notas`.
- **Hospedagem:** Vercel (deploy automático a cada push na `main`).

## Modos

- **Sem conta (padrão por enquanto):** os dados ficam no navegador do computador (IndexedDB). Na primeira abertura, carrega os dados de teste de novembro/2026.
- **Com conta:** em Ajustes → Entrar / criar conta. Dados e fotos vão para o Supabase.

## Rodar no computador

```bash
npm install
npm run dev
```

As chaves do Supabase usadas pelo app são públicas (publishable key); a proteção dos dados é feita pelas regras RLS do banco.
Para apontar para outro projeto, crie um `.env.local` com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

## Estrutura

- `src/pages/` — telas (Visão geral, Lançamentos, Cartões, Contas, Planos, Ajustes)
- `src/store.tsx` — estado do app; cada mudança é enviada ao Supabase só com as diferenças (`src/db.ts`)
- `src/seed.ts` — categorias padrão e dados de teste da planilha de novembro/2026
- `supabase/migrations/` — esquema do banco
- `CLAUDE.md`, `ARQUITETURA.md`, `docs/` — instruções, arquitetura e decisões
