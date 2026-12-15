export type Pagamento = 'pix' | 'debito' | 'dinheiro' | 'cartao'
export type Grupo = 'Moradia' | 'Vida diária' | 'Entretenimento' | 'Economias' | 'Obrigações' | 'Diversos'
export const GRUPOS: Grupo[] = ['Moradia', 'Vida diária', 'Entretenimento', 'Economias', 'Obrigações', 'Diversos']

export interface Categoria { id: string; nome: string; grupo: Grupo }
export interface Lancamento {
  id: string
  criadoEm?: string // quando foi lançado (vem do banco; carimbado ao criar)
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
  pendenciaId?: string // pagamento que abate uma dívida (Pendências → Eu devo)
  investimentoId?: string // aporte em um investimento
}
/** Tipo de entrada de dinheiro (Salário, Comissão...). As entradas do mesmo tipo ficam ligadas entre si. */
export interface TipoEntrada { id: string; nome: string; fixa: boolean; valorPrevisto?: number; dia?: number }
export interface Renda { id: string; criadoEm?: string; data: string; descricao: string; valor: number; tipoId?: string; pendenciaId?: string /* recebimento de quem me deve */; investimentoId?: string /* resgate de um investimento */ }
export interface Cartao { id: string; nome: string; cor: string; limite?: number; diaFechamento?: number; diaVencimento?: number }
/** Compra que se repete todo mês no cartão (assinatura, mensalidade). */
export interface Recorrente { id: string; cartaoId: string; descricao: string; valor: number; categoriaId: string; inicio: string; fim?: string }
export interface Conta {
  /** Fatura: dia em que cada fatura foi marcada como paga (mês da fatura → data), para o saldo em conta */
  pagasEm?: Record<string, string>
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

/** Dívida que eu tenho (devo) ou valor que alguém me deve (recebo), sem data certa para acertar. */
export interface Pendencia { id: string; tipo: 'devo' | 'recebo'; pessoa: string; descricao?: string; valor: number; criadaEm: string; obs?: string }
/** Planejamento de um ciclo (chave = mês em que o ciclo começa, YYYY-MM). Previsões, não certezas. */
export interface Planejamento {
  entradas: Record<string, number> // tipoId -> quanto espera receber no ciclo
  contas: Record<string, number> // contaId -> valor da conta neste ciclo (boleto do mês)
  pendencias: Record<string, number> // pendenciaId -> quanto pretende pagar/receber no ciclo
  investimentos?: Record<string, number> // investimentoId -> quanto pretende aplicar no ciclo
  revisadoEm?: string // data em que o planejamento foi concluído
}

/** Dinheiro guardado/investido. O saldo vem da última atualização informada mais os aportes e menos os resgates depois dela. */
export interface Investimento {
  id: string
  nome: string
  tipo: string // Reserva de emergência, Renda fixa, Tesouro Direto...
  instituicao?: string
  meta?: number
  obs?: string
  saldos: { data: string; valor: number; ajuste?: number }[] // o primeiro é o saldo inicial; os outros, atualizações (valor informado e a diferença = rendimento)
  rendimento?: Rendimento // como rende: usado para estimar o saldo bruto entre uma conferência e outra
}
/** Como um investimento rende. `taxa` em %: % do CDI (ex.: 100), % ao ano (pré) ou o X do IPCA + X%. */
export type TipoRendimento = 'cdi' | 'pre' | 'ipca' | 'poupanca' | 'variavel'
export interface Rendimento { tipo: TipoRendimento; taxa?: number }
export const NOME_RENDIMENTO: Record<TipoRendimento, string> = { cdi: '% do CDI', pre: 'Taxa fixa ao ano (pré)', ipca: 'IPCA + taxa', poupanca: 'Poupança', variavel: 'Variável (ações, fundos, cripto)' }
/** Taxas de referência informadas pelo usuário (% ao ano). */
export interface Taxas { cdi?: number; ipca?: number; atualizadoEm?: string }
/** Conferência semanal: dia da semana (0 = domingo) e a data da última feita. */
export interface Conferencia { dia: number; ultima?: string }

/** Saldo das contas (corrente, carteira digital…) informado pela pessoa numa data: é a referência do saldo atual. */
export interface SaldoConta { data: string; valor: number; em?: string /* momento em que foi informado */; ja?: string[] /* o que já estava lançado (e faturas já pagas) quando o saldo foi informado */ }

export interface Estado {
  versao: 2
  saldoConta?: SaldoConta[] // conferências do saldo em conta (a última até hoje é a referência)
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
  pendencias: Pendencia[]
  investimentos: Investimento[]
  planejamentos: Record<string, Planejamento>
  diaCiclo?: number // dia em que começa o ciclo financeiro (dia do salário); sem valor = dia 1
  taxas?: Taxas
  conferencia?: Conferencia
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
