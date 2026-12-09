export type Pagamento = 'pix' | 'debito' | 'dinheiro' | 'cartao'
export type Grupo = 'Moradia' | 'Vida diária' | 'Entretenimento' | 'Economias' | 'Obrigações' | 'Diversos'
export const GRUPOS: Grupo[] = ['Moradia', 'Vida diária', 'Entretenimento', 'Economias', 'Obrigações', 'Diversos']

export interface Categoria { id: string; nome: string; grupo: Grupo }
export interface Lancamento {
  id: string
  data: string // YYYY-MM-DD
  valor: number
  descricao: string
  categoriaId: string
  pagamento: Pagamento
  cartaoId?: string
  fotoId?: string
  contaId?: string
}
export interface Renda { id: string; data: string; descricao: string; valor: number }
export interface Cartao { id: string; nome: string; cor: string; diaFechamento?: number; diaVencimento?: number }
export interface Conta {
  id: string
  nome: string
  valor: number
  diaVencimento?: number
  tipo: 'despesa' | 'fatura'
  categoriaId?: string // contas do tipo despesa
  cartaoId?: string // contas do tipo fatura
  faturasPagas: string[] // meses YYYY-MM já pagos (tipo fatura)
}
export interface Desejo { id: string; nome: string; preco: number; guardado: number; prioridade: 'alta' | 'media' | 'baixa'; comprado: boolean }
export interface Plano { id: string; titulo: string; data?: string; custo?: number; feito: boolean }

export interface Estado {
  versao: 1
  categorias: Categoria[]
  lancamentos: Lancamento[]
  rendas: Renda[]
  orcamentos: Record<string, Record<string, number>> // mês -> categoria -> valor
  cartoes: Cartao[]
  contas: Conta[]
  desejos: Desejo[]
  planos: Plano[]
}

export const NOME_PAGAMENTO: Record<Pagamento, string> = { pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro', cartao: 'Cartão' }
