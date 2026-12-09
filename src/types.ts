export type Pagamento = 'pix' | 'debito' | 'dinheiro' | 'cartao'
export type Grupo = 'Moradia' | 'Vida diária' | 'Entretenimento' | 'Economias' | 'Obrigações' | 'Diversos'
export const GRUPOS: Grupo[] = ['Moradia', 'Vida diária', 'Entretenimento', 'Economias', 'Obrigações', 'Diversos']

export interface Categoria { id: string; nome: string; grupo: Grupo }
export interface Lancamento {
  id: string
  data: string // YYYY-MM-DD (data da compra)
  valor: number // valor total da compra
  descricao: string
  categoriaId: string
  pagamento: Pagamento
  cartaoId?: string
  parcelas?: number // compras no cartão: 1 a 24 (padrão 1)
  fotoId?: string
  contaId?: string
  anterior?: boolean // parcelamento que já existia antes de começar a usar o app (cadastrado no primeiro acesso)
}
/** Tipo de entrada de dinheiro (Salário, Comissão...). As entradas do mesmo tipo ficam ligadas entre si. */
export interface TipoEntrada { id: string; nome: string; fixa: boolean; valorPrevisto?: number; dia?: number }
export interface Renda { id: string; data: string; descricao: string; valor: number; tipoId?: string }
export interface Cartao { id: string; nome: string; cor: string; limite?: number; diaFechamento?: number; diaVencimento?: number }
/** Compra que se repete todo mês no cartão (assinatura, mensalidade). */
export interface Recorrente { id: string; cartaoId: string; descricao: string; valor: number; categoriaId: string; inicio: string; fim?: string }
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
/** Tarefa ou compromisso: algo a fazer numa data marcada ou dentro de um período (semana, mês, ano). */
export type Prazo = 'data' | 'semana' | 'mes' | 'ano'
export interface Plano { id: string; titulo: string; prazo: Prazo; data?: string; hora?: string; obs?: string; criadoEm: string; feito: boolean }

export interface Estado {
  versao: 2
  configurado?: boolean // false = mostrar o assistente de primeiro acesso
  categorias: Categoria[]
  lancamentos: Lancamento[]
  tiposEntrada: TipoEntrada[]
  rendas: Renda[]
  orcamentos: Record<string, Record<string, number>> // guardado para o futuro; fora da tela por enquanto
  cartoes: Cartao[]
  recorrentes: Recorrente[]
  contas: Conta[]
  desejos: Desejo[]
  planos: Plano[]
}

/** Uma linha de despesa já atribuída a um mês: compra à vista, parcela de cartão ou recorrente do cartão. */
export interface ItemDespesa {
  chave: string
  data: string
  descricao: string
  categoriaId: string
  valor: number
  origem: 'direto' | 'parcela' | 'recorrente'
  cartaoId?: string
  parcela?: number // 1..n
  parcelas?: number
  lancamentoId?: string
  recorrenteId?: string
  fotoId?: string
}

export const NOME_PAGAMENTO: Record<Pagamento, string> = { pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro', cartao: 'Cartão' }
