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
  ajustesParcela?: Record<number, number> // parcela (0 = primeira) → valor cobrado de fato, quando difere em centavos
  pendenciaId?: string // pagamento que abate uma dívida (Pendências → Eu devo)
  investimentoId?: string // aporte em um investimento
  /** Parcelamento da fatura feito com o banco: as parcelas caem nas próximas faturas. Nos gastos conta só o juro (as compras já contaram). */
  acordo?: { contaId: string; mesRef: string; principal: number }
  /** Parcelas antecipadas (as últimas): saem das faturas futuras e caem numa fatura só (`mes`), pelo valor com desconto. */
  antecipadas?: ParcelasAntecipadas[]
}
export interface ParcelasAntecipadas { qtd: number; mes: string; valor: number; data: string }
/** Pagamento antecipado de uma fatura (aberta ou fechada): libera o limite na hora e desconta do que falta pagar. */
export interface Antecipacao { id: string; mesRef: string; valor: number; data: string }
/** Parcelamento de uma fatura fechada combinado com o banco: entrada agora e N parcelas com juros nas próximas faturas. */
/** `tipo` 'rotativo' = pagou só uma parte e o resto foi para a próxima fatura (1 "parcela" = o resto + juros e impostos). */
export interface AcordoFatura { id: string; mesRef: string; total: number; entrada: number; n: number; parcela: number; juros: number; data: string; lancamentoId: string; tipo?: 'parcelado' | 'rotativo'; encargos?: number }
/** Tipo de entrada de dinheiro (Salário, Comissão...). As entradas do mesmo tipo ficam ligadas entre si. */
export interface TipoEntrada { id: string; nome: string; fixa: boolean; valorPrevisto?: number; dia?: number }
export interface Renda { id: string; criadoEm?: string; data: string; descricao: string; valor: number; tipoId?: string; pendenciaId?: string /* recebimento de quem me deve */; investimentoId?: string /* resgate de um investimento */ }
export interface Cartao { id: string; nome: string; cor: string; limite?: number; diaFechamento?: number; diaVencimento?: number }
/** Compra que se repete todo mês no cartão (assinatura, mensalidade). */
/** Cobrança que se repete todo mês no cartão. `inicio`/`fim`: mês da primeira/última fatura em que entra. `dia`: dia do mês em que é cobrada. */
export interface Recorrente { id: string; cartaoId: string; descricao: string; valor: number; categoriaId: string; inicio: string; fim?: string; dia?: number }
export interface Conta {
  /** Parcela de uma dívida parcelada (Pendências → Eu devo): cada pagamento desconta do saldo devedor */
  pendenciaId?: string
  /** Fatura: dia em que cada fatura foi marcada como paga (mês da fatura → data), para o saldo em conta */
  pagasEm?: Record<string, string>
  /** Fatura: pagamentos antecipados e parcelamentos feitos com o banco (1.2) */
  antecipacoes?: Antecipacao[]
  acordos?: AcordoFatura[]
  id: string
  nome: string
  valor: number
  diaVencimento?: number
  tipo: 'despesa' | 'fatura'
  categoriaId?: string // contas do tipo despesa
  cartaoId?: string // contas do tipo fatura
  faturasPagas: string[] // meses YYYY-MM já pagos (tipo fatura)
}
/** Meta: algo para comprar ou juntar. Com `investimentoId`, o guardado é o saldo daquele investimento; com `dataAlvo`, o app calcula quanto guardar por mês. */
/** Tipo de meta: algumas acompanham sozinhas o progresso a partir do que já existe no app. */
export type TipoMeta = 'compra' | 'investimento' | 'divida' | 'receber' | 'parcelamentos' | 'reserva' | 'reduzir' | 'poupanca' | 'anual'
export interface Desejo {
  id: string; nome: string; preco: number; guardado: number; prioridade: 'alta' | 'media' | 'baixa'; comprado: boolean; dataAlvo?: string; investimentoId?: string
  tipo?: TipoMeta // sem tipo = 'compra' (juntar para comprar)
  refId?: string // pendência (dívida/receber) ou categoria (reduzir)
  pct?: number // reduzir: % abaixo da média · poupança: % da renda
  ano?: string // meta anual
  criadoEm?: string
  marcos?: number[] // marcos já comemorados (25, 50, 75, 100)
}
/** Tarefa ou compromisso: algo a fazer numa data marcada ou dentro de um período (semana, mês, ano). */
export type Prazo = 'data' | 'semana' | 'mes' | 'ano'
/** Repetição de uma tarefa com data: ao marcar como feita, a próxima aparece sozinha. */
export type Repeticao = 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | 'meses' | 'trimestral' | 'semestral' | 'anual' | 'dias' | 'ultimo-util' | 'apos'
export const NOME_REPETICAO: Record<Repeticao, string> = {
  diaria: 'Todo dia', semanal: 'Toda semana', quinzenal: 'A cada 15 dias', mensal: 'Todo mês', meses: 'A cada N meses', trimestral: 'A cada 3 meses', semestral: 'A cada 6 meses', anual: 'Todo ano',
  dias: 'Em dias da semana', 'ultimo-util': 'Último dia útil do mês', apos: 'X dias depois de concluir',
}
/** Área (etiqueta) de uma tarefa, para filtrar. */
export type Area = 'casa' | 'carro' | 'saude' | 'trabalho' | 'documentos' | 'financas' | 'pessoal' | 'pet'
export const NOME_AREA: Record<Area, string> = { casa: 'Casa', carro: 'Carro', saude: 'Saúde', trabalho: 'Trabalho', documentos: 'Documentos', financas: 'Finanças', pessoal: 'Pessoal', pet: 'Pet' }
export interface ItemChecklist { id: string; texto: string; feito: boolean }
export interface Plano {
  id: string; titulo: string; prazo: Prazo; data?: string; hora?: string; obs?: string; criadoEm: string; feito: boolean; feitoEm?: string
  repete?: Repeticao // só para prazo 'data'
  repDias?: number[] // repete 'dias': dias da semana (0 = domingo)
  repIntervalo?: number // repete 'apos': quantos dias depois de concluir; repete 'meses': de quantos em quantos meses
  serie?: string // id da primeira tarefa da repetição (para contar a sequência)
  pausadoAte?: string // rotina pausada até esta data (não cobra nem quebra a sequência)
  valor?: number // tarefa com valor previsto (ex.: pagar IPVA): ao concluir, oferece lançar o gasto
  categoriaId?: string
  lancamentoId?: string // gasto lançado a partir da tarefa
  area?: Area
  checklist?: ItemChecklist[]
  avisoDias?: number[] // avisar N dias antes da data (ex.: documento: 60, 30 e 7)
  fotoId?: string // anexo (foto do boleto, comprovante, documento)
  origem?: { tipo: 'lancamento' | 'conta' | 'pendencia'; id: string } // de onde a tarefa nasceu
  habito?: { vezes: number; registros: string[]; inicio?: string } // hábito: N vezes por semana; datas em que foi feito; `inicio`: só começa a contar nesta data
  pessoa?: string // para quem é a tarefa (ex.: Eu, Mãe), para filtrar
  pacote?: string // rotina pronta de onde veio (carro, casa, saude...)
}
/** Dívida que eu tenho (devo) ou valor que alguém me deve (recebo), sem data certa para acertar. */
export interface Pendencia { id: string; tipo: 'devo' | 'recebo'; pessoa: string; descricao?: string; valor: number; criadaEm: string; obs?: string
  perdoado?: { valor: number; data: string } // o resto que foi perdoado: sai do saldo sem lançar entrada nem gasto, e o histórico fica
}
/** Planejamento de um ciclo (chave = mês em que o ciclo começa, YYYY-MM). Previsões, não certezas. */
export interface Planejamento {
  entradas: Record<string, number> // tipoId -> quanto espera receber no ciclo
  contas: Record<string, number> // contaId -> valor da conta neste ciclo (boleto do mês)
  pendencias: Record<string, number> // pendenciaId -> quanto pretende pagar/receber no ciclo
  metas?: Record<string, number> // desejoId -> quanto separar para a meta no ciclo
  investimentos?: Record<string, number> // investimentoId -> quanto pretende aplicar no ciclo
  orcamento?: Orcamento // divisão da sobra entre os grupos do dia a dia (1.2, em teste)
  revisadoEm?: string // data em que o planejamento foi concluído
}

/** Orçamento do ciclo: guarda só porcentagens; os valores saem da sobra prevista, então se recalculam sozinhos. */
export interface Orcamento {
  grupos: Partial<Record<Grupo, number>> // % de cada grupo (os ativos somam 100)
  desmarcadas: string[] // categorias que a pessoa não pretende gastar no ciclo
  categorias?: Record<string, number> // % de cada categoria dentro do grupo (sem valor = dividido igual)
  /** Orçamento livre (1.2): gastos planejados do ciclo, com nome, categoria e valor. É o orçamento principal. */
  itens?: ItemOrcamento[]
}
export interface ItemOrcamento {
  id: string
  nome: string
  categoriaId: string
  valor: number
  /** Veio do "Orçamento automático" (um por categoria); aplicar de novo troca só esses */
  auto?: boolean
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
/** CDI e IPCA (% ao ano). Vêm sozinhos do Banco Central (uma vez por dia); `manual` = a pessoa preferiu informar à mão. */
export interface Taxas { cdi?: number; ipca?: number; atualizadoEm?: string; manual?: boolean; fonte?: 'bcb' | 'manual' }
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
  avisos?: PrefAvisos
}
/** Lembretes: avisos já vistos/dispensados, notificação no computador, resumo do dia e horário silencioso. */
export interface PrefAvisos { /** Guia de primeiros passos escondido (1.2) */ guiaOculto?: boolean; /** Passeio pelo app já visto (1.2) */ passeioVisto?: boolean; lidos?: string[]; notificar?: boolean; resumo?: boolean; silencio?: [string, string]; diasConta?: number }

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
  antecipadas?: number // item que junta parcelas antecipadas (quantas)
  acordo?: boolean // parcela de um parcelamento de fatura
}

export const NOME_PAGAMENTO: Record<Pagamento, string> = { pix: 'Pix', debito: 'Débito', dinheiro: 'Dinheiro', cartao: 'Cartão' }
