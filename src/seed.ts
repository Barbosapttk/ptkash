import type { Categoria, Estado, Grupo, Lancamento } from './types'

// Dados de teste: planilha de novembro/2026.
// Cada categoria com valor vira um lançamento único do mês ("Total de novembro").

const cat = (id: string, nome: string, grupo: Grupo): Categoria => ({ id, nome, grupo })

export const CATEGORIAS: Categoria[] = [
  cat('aluguel', 'Aluguel', 'Moradia'),
  cat('seguros', 'Seguros', 'Moradia'),
  cat('luz', 'Conta de luz', 'Moradia'),
  cat('gasolina', 'Gasolina', 'Moradia'),
  cat('agua', 'Conta de água', 'Moradia'),
  cat('telefone', 'Telefone', 'Moradia'),
  cat('tv', 'TV a cabo', 'Moradia'),
  cat('internet', 'Internet', 'Moradia'),
  cat('eletro', 'Eletrodomésticos', 'Moradia'),
  cat('manutencao', 'Manutenção', 'Moradia'),
  cat('moradia-outros', 'Outros (moradia)', 'Moradia'),
  cat('supermercado', 'Supermercado', 'Vida diária'),
  cat('suprimentos', 'Suprimentos pessoais', 'Vida diária'),
  cat('roupas', 'Roupas', 'Vida diária'),
  cat('limpeza', 'Produtos de limpeza', 'Vida diária'),
  cat('faculdade', 'Faculdade', 'Vida diária'),
  cat('comer-fora', 'Jantar / comer fora', 'Vida diária'),
  cat('salao', 'Salão de beleza', 'Vida diária'),
  cat('petshop', 'PetShop', 'Vida diária'),
  cat('academia', 'Academia', 'Vida diária'),
  cat('cinema', 'Filmes / cinema', 'Entretenimento'),
  cat('games', 'Games', 'Entretenimento'),
  cat('shows', 'Shows', 'Entretenimento'),
  cat('livros', 'Livros', 'Entretenimento'),
  cat('hobbies', 'Hobbies', 'Entretenimento'),
  cat('passeios', 'Passeios', 'Entretenimento'),
  cat('viagem', 'Viagem / férias', 'Entretenimento'),
  cat('mac', 'Mac', 'Entretenimento'),
  cat('fundo-emergencia', 'Fundo de emergência', 'Economias'),
  cat('carro', 'Carro', 'Economias'),
  cat('emprestimo-mp', 'Empréstimo Mercado Pago', 'Obrigações'),
  cat('cheque-especial', 'Cheque especial', 'Obrigações'),
  cat('fatura-importada', 'Fatura de cartão (importada da planilha)', 'Obrigações'),
  cat('diversos', 'Outros', 'Diversos'),
]

const NOV = '2026-11'
const valoresNov: [string, number, Partial<Lancamento>?][] = [
  ['aluguel', 1000, { contaId: 'c-aluguel' }],
  ['luz', 302.85, { contaId: 'c-luz' }],
  ['agua', 81.24, { contaId: 'c-agua' }],
  ['internet', 112.14, { contaId: 'c-internet' }],
  ['supermercado', 113.48],
  ['comer-fora', 206.96],
  ['academia', 109.9, { contaId: 'c-academia' }],
  ['mac', 215],
  ['fundo-emergencia', 1000],
  ['carro', 500],
  ['emprestimo-mp', 440.46, { contaId: 'c-emprestimo' }],
  ['cheque-especial', 5.99],
  ['fatura-importada', 1906.42, { pagamento: 'cartao', cartaoId: 'itau', descricao: 'Fatura Itaú de novembro (planilha)' }],
  ['fatura-importada', 429.22, { pagamento: 'cartao', cartaoId: 'mp', descricao: 'Fatura Mercado Pago de novembro (planilha)' }],
]

export function estadoInicial(): Estado {
  const lancamentos: Lancamento[] = valoresNov.map(([categoriaId, valor, extra], i) => ({
    id: `seed-${i}`,
    data: `${NOV}-01`,
    valor,
    descricao: `Total de novembro (planilha)`,
    categoriaId,
    pagamento: 'pix',
    ...extra,
  }))
  const orcNov: Record<string, number> = {}
  for (const l of lancamentos) orcNov[l.categoriaId] = (orcNov[l.categoriaId] ?? 0) + l.valor

  return {
    versao: 1,
    categorias: CATEGORIAS,
    lancamentos,
    rendas: [
      { id: 'r1', data: `${NOV}-05`, descricao: 'Salário', valor: 3987.85 },
      { id: 'r2', data: `${NOV}-10`, descricao: 'Comissão', valor: 2695.01 },
      { id: 'r3', data: `${NOV}-15`, descricao: 'TikTok Shop', valor: 7.47 },
      { id: 'r4', data: `${NOV}-15`, descricao: 'Dividendos', valor: 0.02 },
      { id: 'r5', data: `${NOV}-01`, descricao: 'Restante do mês passado', valor: 48.09 },
    ],
    orcamentos: { [NOV]: orcNov },
    cartoes: [
      { id: 'itau', nome: 'Cartão Itaú', cor: '#7A1C1C' },
      { id: 'mp', nome: 'Cartão Mercado Pago', cor: '#2F3238' },
    ],
    contas: [
      { id: 'c-aluguel', nome: 'Aluguel', valor: 1000, tipo: 'despesa', categoriaId: 'aluguel', faturasPagas: [] },
      { id: 'c-luz', nome: 'Conta de luz', valor: 302.85, tipo: 'despesa', categoriaId: 'luz', faturasPagas: [] },
      { id: 'c-agua', nome: 'Conta de água', valor: 81.24, tipo: 'despesa', categoriaId: 'agua', faturasPagas: [] },
      { id: 'c-internet', nome: 'Internet', valor: 112.14, tipo: 'despesa', categoriaId: 'internet', faturasPagas: [] },
      { id: 'c-academia', nome: 'Academia', valor: 109.9, tipo: 'despesa', categoriaId: 'academia', faturasPagas: [] },
      { id: 'c-emprestimo', nome: 'Empréstimo Mercado Pago', valor: 440.46, tipo: 'despesa', categoriaId: 'emprestimo-mp', faturasPagas: [] },
      { id: 'c-itau', nome: 'Fatura Cartão Itaú', valor: 0, tipo: 'fatura', cartaoId: 'itau', faturasPagas: [NOV] },
      { id: 'c-mp', nome: 'Fatura Cartão Mercado Pago', valor: 0, tipo: 'fatura', cartaoId: 'mp', faturasPagas: [NOV] },
    ],
    desejos: [],
    planos: [],
  }
}

/** Estrutura de um usuário novo: categorias, cartões e contas fixas, sem lançamentos. */
export function estadoBase(): Estado {
  const e = estadoInicial()
  return {
    ...e,
    lancamentos: [],
    rendas: [],
    orcamentos: {},
    contas: e.contas.map((c) => ({ ...c, faturasPagas: [] })),
  }
}
