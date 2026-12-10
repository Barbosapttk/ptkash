import { hojeISO } from './util'
import type { Categoria, Estado, Grupo, Lancamento, Renda, TipoEntrada } from './types'

// Categorias e tipos de entrada da planilha de controle financeiro.
// Dados de teste: planilha de novembro/2026 (cada categoria com valor vira um lançamento "Total de novembro").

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
  cat('jardinagem', 'Jardinagem', 'Moradia'),
  cat('manutencao', 'Manutenção', 'Moradia'),
  cat('melhorias', 'Melhorias', 'Moradia'),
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
  cat('musica', 'Música', 'Entretenimento'),
  cat('games', 'Games', 'Entretenimento'),
  cat('shows', 'Shows', 'Entretenimento'),
  cat('livros', 'Livros', 'Entretenimento'),
  cat('hobbies', 'Hobbies', 'Entretenimento'),
  cat('fotografia', 'Fotografia', 'Entretenimento'),
  cat('esportes', 'Esportes', 'Entretenimento'),
  cat('passeios', 'Passeios', 'Entretenimento'),
  cat('brinquedos', 'Brinquedos', 'Entretenimento'),
  cat('ferias', 'Férias', 'Entretenimento'),
  cat('viagem', 'Viagem', 'Entretenimento'),
  cat('teatro', 'Teatro', 'Entretenimento'),
  cat('mac', 'Mac', 'Entretenimento'),
  cat('fundo-emergencia', 'Fundo de emergência', 'Economias'),
  cat('carro', 'Carro', 'Economias'),
  cat('emprestimo-mp', 'Empréstimo Mercado Pago', 'Obrigações'),
  cat('cheque-especial', 'Cheque especial', 'Obrigações'),
  cat('fatura-importada', 'Fatura de cartão (importada da planilha)', 'Obrigações'),
  cat('diversos', 'Outros', 'Diversos'),
]

const tipo = (id: string, nome: string, fixa: boolean, valorPrevisto?: number, dia?: number): TipoEntrada => ({ id, nome, fixa, valorPrevisto, dia })
export const TIPOS_ENTRADA: TipoEntrada[] = [
  tipo('salario', 'Salário', true, 3987.85, 5),
  tipo('comissao', 'Comissão', false),
  tipo('juros', 'Renda de juros', false),
  tipo('dividendos', 'Dividendos', false),
  tipo('tiktok', 'TikTok Shop', false),
  tipo('reembolsos', 'Reembolsos', false),
  tipo('transf-mp', 'Transferência MP', false),
  tipo('restante', 'Restante do mês passado', false),
  tipo('outras', 'Outras entradas', false),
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
const rendasNov: Renda[] = [
  { id: 'r1', data: `${NOV}-05`, descricao: 'Salário', valor: 3987.85, tipoId: 'salario' },
  { id: 'r2', data: `${NOV}-10`, descricao: 'Comissão', valor: 2695.01, tipoId: 'comissao' },
  { id: 'r3', data: `${NOV}-15`, descricao: 'TikTok Shop', valor: 7.47, tipoId: 'tiktok' },
  { id: 'r4', data: `${NOV}-15`, descricao: 'Dividendos', valor: 0.02, tipoId: 'dividendos' },
  { id: 'r5', data: `${NOV}-01`, descricao: 'Restante do mês passado', valor: 48.09, tipoId: 'restante' },
]

export function estadoInicial(): Estado {
  const lancamentos: Lancamento[] = valoresNov.map(([categoriaId, valor, extra], i) => ({
    id: `seed-${i}`, data: `${NOV}-01`, valor, descricao: 'Total de novembro (planilha)', categoriaId, pagamento: 'pix', ...extra,
  }))
  return {
    versao: 2,
    categorias: CATEGORIAS,
    lancamentos,
    tiposEntrada: TIPOS_ENTRADA,
    rendas: rendasNov,
    orcamentos: {},
    cartoes: [
      { id: 'itau', nome: 'Cartão Itaú', cor: '#7A1C1C' },
      { id: 'mp', nome: 'Cartão Mercado Pago', cor: '#2F3238' },
    ],
    recorrentes: [],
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

/** Usuário novo: tudo vazio. Categorias, entradas, cartões e contas são cadastrados por ele no primeiro acesso. */
export function estadoBase(): Estado {
  return { versao: 2, configurado: false, categorias: [], lancamentos: [], tiposEntrada: [], rendas: [], orcamentos: {}, cartoes: [], recorrentes: [], contas: [], desejos: [], planos: [] }
}

/** Sugestões mostradas no primeiro acesso (vindas da planilha). Só entram se o usuário clicar. */
export const SUGESTOES_CATEGORIAS = CATEGORIAS.filter((c) => c.id !== 'fatura-importada')
export const SUGESTOES_ENTRADAS = TIPOS_ENTRADA

const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

/** Atualiza dados salvos por versões anteriores do app para o formato atual. */
export function migrar(e: Record<string, unknown> & Partial<Estado>): Estado {
  const s = { ...(e as unknown as Estado) }
  if ((e.versao as number) !== 2) {
    // versão 1: categorias da planilha que faltavam
    const ids = new Set((s.categorias ?? []).map((c) => c.id))
    s.categorias = [...(s.categorias ?? []), ...CATEGORIAS.filter((c) => !ids.has(c.id))]
    // tipos de entrada e ligação das entradas antigas pelo nome
    const tipos = [...(s.tiposEntrada ?? TIPOS_ENTRADA)]
    s.rendas = (s.rendas ?? []).map((r) => {
      if (r.tipoId) return r
      let t = tipos.find((x) => normal(x.nome) === normal(r.descricao))
      if (!t) { t = { id: `t-${normal(r.descricao).replace(/[^a-z0-9]+/g, '-')}`, nome: r.descricao, fixa: false }; tipos.push(t) }
      return { ...r, tipoId: t.id }
    })
    s.tiposEntrada = tipos
  }
  s.recorrentes = s.recorrentes ?? []
  s.planos = (s.planos ?? []).map((p) => (p.prazo ? p : { id: p.id, titulo: p.titulo, prazo: p.data ? 'data' : 'mes', data: p.data, criadoEm: p.data ?? hojeISO(), feito: !!p.feito }))
  s.orcamentos = s.orcamentos ?? {}
  s.versao = 2
  return s
}
