import { hojeISO } from './util'
import type { Categoria, Estado, Grupo, Lancamento, Renda, TipoEntrada } from './types'

// Categorias e tipos de entrada da planilha de controle financeiro.
// Dados de teste: planilha de novembro/2026 (cada categoria com valor vira um lançamento "Total de novembro"),
// mais uma simulação de dezembro/2026 e janeiro/2027 para testar médias e comparações.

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
  tipo('salario', 'Salário', true, 3987.85, 10),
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
  { id: 'r1', data: `${NOV}-10`, descricao: 'Salário', valor: 3987.85, tipoId: 'salario' },
  { id: 'r2', data: `${NOV}-10`, descricao: 'Comissão', valor: 2695.01, tipoId: 'comissao' },
  { id: 'r3', data: `${NOV}-15`, descricao: 'TikTok Shop', valor: 7.47, tipoId: 'tiktok' },
  { id: 'r4', data: `${NOV}-15`, descricao: 'Dividendos', valor: 0.02, tipoId: 'dividendos' },
  { id: 'r5', data: `${NOV}-01`, descricao: 'Restante do mês passado', valor: 48.09, tipoId: 'restante' },
]

// Simulação de dezembro/2026 e janeiro/2027 a partir de novembro, com altos e baixos
// (Natal no supermercado e no cartão, 13º salário, luz mais cara no verão, IPVA e praia em janeiro).
const DEZ = '2026-12', JAN = '2027-01'
type Sim = [dia: number, categoriaId: string, valor: number, descricao: string, extra?: Partial<Lancamento>]
const SIM_DEZ: Sim[] = [
  [1, 'aluguel', 1000, 'Aluguel de dezembro', { contaId: 'c-aluguel' }],
  [8, 'luz', 338.4, 'Conta de luz', { contaId: 'c-luz' }],
  [8, 'agua', 92.1, 'Conta de água', { contaId: 'c-agua' }],
  [10, 'internet', 112.14, 'Internet', { contaId: 'c-internet' }],
  [5, 'academia', 109.9, 'Academia', { contaId: 'c-academia' }],
  [12, 'emprestimo-mp', 440.46, 'Parcela do empréstimo', { contaId: 'c-emprestimo' }],
  [3, 'supermercado', 142.3, 'Supermercado da semana'],
  [10, 'supermercado', 96.75, 'Supermercado'],
  [19, 'supermercado', 238.6, 'Compras de Natal no mercado'],
  [23, 'supermercado', 187.45, 'Ceia de Natal'],
  [6, 'comer-fora', 89.9, 'Pizza'],
  [13, 'comer-fora', 154, 'Jantar com amigos'],
  [27, 'comer-fora', 212.5, 'Confraternização'],
  [15, 'roupas', 289.9, 'Roupa para as festas'],
  [21, 'passeios', 120, 'Passeio de fim de ano'],
  [2, 'mac', 215, 'Mac'],
  [5, 'fundo-emergencia', 800, 'Fundo de emergência', { investimentoId: 'inv-reserva' }],
  [5, 'carro', 500, 'Carro'],
  [28, 'fatura-importada', 2480.9, 'Fatura Itaú de dezembro (simulação)', { pagamento: 'cartao', cartaoId: 'itau' }],
  [28, 'fatura-importada', 612.35, 'Fatura Mercado Pago de dezembro (simulação)', { pagamento: 'cartao', cartaoId: 'mp' }],
]
const SIM_JAN: Sim[] = [
  [1, 'aluguel', 1000, 'Aluguel de janeiro', { contaId: 'c-aluguel' }],
  [8, 'luz', 412.75, 'Conta de luz (ar-condicionado no verão)', { contaId: 'c-luz' }],
  [8, 'agua', 104.3, 'Conta de água', { contaId: 'c-agua' }],
  [10, 'internet', 112.14, 'Internet', { contaId: 'c-internet' }],
  [5, 'academia', 109.9, 'Academia', { contaId: 'c-academia' }],
  [12, 'emprestimo-mp', 440.46, 'Parcela do empréstimo', { contaId: 'c-emprestimo' }],
  [7, 'supermercado', 118.2, 'Supermercado'],
  [16, 'supermercado', 76.4, 'Supermercado'],
  [24, 'supermercado', 131.85, 'Supermercado do mês'],
  [9, 'comer-fora', 64.5, 'Lanche'],
  [22, 'comer-fora', 98, 'Restaurante'],
  [18, 'viagem', 380, 'Fim de semana na praia'],
  [15, 'carro', 412, 'IPVA 2027 (1ª parcela)'],
  [5, 'carro', 500, 'Carro'],
  [20, 'cheque-especial', 12.4, 'Juros do cheque especial'],
  [2, 'mac', 215, 'Mac'],
  [5, 'fundo-emergencia', 600, 'Fundo de emergência', { investimentoId: 'inv-reserva' }],
  [28, 'fatura-importada', 1640.1, 'Fatura Itaú de janeiro (simulação)', { pagamento: 'cartao', cartaoId: 'itau' }],
  [28, 'fatura-importada', 355.8, 'Fatura Mercado Pago de janeiro (simulação)', { pagamento: 'cartao', cartaoId: 'mp' }],
]
const dia = (mes: string, d: number) => `${mes}-${String(d).padStart(2, '0')}`
const simular = (mes: string, itens: Sim[], pref: string): Lancamento[] =>
  itens.map(([d, categoriaId, valor, descricao, extra], i) => ({ id: `${pref}-${i}`, data: dia(mes, d), valor, descricao, categoriaId, pagamento: 'pix', ...extra }))
const rendasSim: Renda[] = [
  { id: 'rd1', data: `${DEZ}-01`, descricao: 'Restante do mês passado', valor: 314.78, tipoId: 'restante' },
  { id: 'rd2', data: `${DEZ}-10`, descricao: 'Salário', valor: 3987.85, tipoId: 'salario' },
  { id: 'rd3', data: `${DEZ}-10`, descricao: 'Comissão', valor: 3120.4, tipoId: 'comissao' },
  { id: 'rd4', data: `${DEZ}-15`, descricao: 'TikTok Shop', valor: 22.9, tipoId: 'tiktok' },
  { id: 'rd4b', data: `${DEZ}-28`, descricao: 'TikTok Shop', valor: 118.4, tipoId: 'tiktok' },
  { id: 'rd5', data: `${DEZ}-15`, descricao: 'Dividendos', valor: 0.05, tipoId: 'dividendos' },
  { id: 'rd6', data: `${DEZ}-20`, descricao: '13º salário', valor: 1993.92, tipoId: 'outras' },
  { id: 'rj0', data: `${JAN}-01`, descricao: 'Restante do mês passado', valor: 937.25, tipoId: 'restante' },
  { id: 'rj1', data: `${JAN}-10`, descricao: 'Salário', valor: 3987.85, tipoId: 'salario' },
  { id: 'rj2', data: `${JAN}-10`, descricao: 'Comissão', valor: 1980.75, tipoId: 'comissao' },
  { id: 'rj3', data: `${JAN}-15`, descricao: 'TikTok Shop', valor: 4.1, tipoId: 'tiktok' },
  { id: 'rj3b', data: `${JAN}-05`, descricao: 'TikTok Shop', valor: 64.2, tipoId: 'tiktok' },
  { id: 'rj4', data: `${JAN}-15`, descricao: 'Dividendos', valor: 0.03, tipoId: 'dividendos' },
]

/** Categoria e tipo de entrada criados quando você registra o primeiro pagamento/recebimento de uma pendência. */
export const CAT_DIVIDAS = { id: 'pagamento-dividas', nome: 'Pagamento de dívidas', grupo: 'Obrigações' as const }
export const CAT_INVEST = { id: 'aportes-investimentos', nome: 'Aportes em investimentos', grupo: 'Economias' as const }
export const TIPO_RESGATE: TipoEntrada = { id: 'resgate-investimento', nome: 'Resgate de investimento', fixa: false }
export const TIPOS_INVESTIMENTO = ['Reserva de emergência', 'Renda fixa (CDB, LCI, LCA)', 'Tesouro Direto', 'Poupança', 'Ações e FIIs', 'Fundos', 'Previdência', 'Criptomoedas', 'Outro']
export const TIPO_TERCEIROS: TipoEntrada = { id: 'valores-recebidos', nome: 'Acerto de quem me devia', fixa: false }

export function estadoInicial(): Estado {
  const lancamentos: Lancamento[] = valoresNov.map(([categoriaId, valor, extra], i) => ({
    id: `seed-${i}`, data: `${NOV}-01`, valor, descricao: 'Total de novembro (planilha)', categoriaId, pagamento: 'pix', ...extra,
  }))
  lancamentos.push(...simular(DEZ, SIM_DEZ, 'sim-dez'), ...simular(JAN, SIM_JAN, 'sim-jan'))
  // Presentes de Natal parcelados em 3x no Itaú: uma parcela em dezembro, janeiro e fevereiro
  // Pagamento de parte da dívida do cheque especial em dezembro
  lancamentos.push({ id: 'sim-divida-dez', data: `${DEZ}-12`, valor: 300, descricao: 'Pagamento: Banco Itaú (cheque especial)', categoriaId: 'pagamento-dividas', pagamento: 'pix', pendenciaId: 'pd-itau' })
  lancamentos.push({ id: 'sim-presentes', data: `${DEZ}-18`, valor: 810, parcelas: 3, descricao: 'Presentes de Natal (3x)', categoriaId: 'diversos', pagamento: 'cartao', cartaoId: 'itau' })
  return {
    versao: 2,
    categorias: [...CATEGORIAS, CAT_DIVIDAS],
    lancamentos,
    // TikTok Shop: previsão de R$ 300 por ciclo, recebida aos poucos
    tiposEntrada: [...TIPOS_ENTRADA.map((t) => (t.id === 'tiktok' ? { ...t, fixa: true, valorPrevisto: 300 } : t)), TIPO_TERCEIROS],
    rendas: [...rendasNov, ...rendasSim, { id: 'rd-ricardo', data: `${DEZ}-22`, descricao: 'Ricardo devolveu parte', valor: 100, tipoId: TIPO_TERCEIROS.id, pendenciaId: 'pr-ricardo' }],
    diaCiclo: 10,
    pendencias: [
      { id: 'pd-itau', tipo: 'devo', pessoa: 'Banco Itaú', descricao: 'Cheque especial negociado', valor: 2400, criadaEm: '2026-10-15' },
      { id: 'pd-lucas', tipo: 'devo', pessoa: 'Lucas (irmão)', descricao: 'Empréstimo para o carro', valor: 500, criadaEm: '2026-11-03', obs: 'Combinei pagar quando der' },
      { id: 'pr-ricardo', tipo: 'recebo', pessoa: 'Ricardo', descricao: 'Ingresso do show', valor: 350, criadaEm: '2026-11-20' },
    ],
    planejamentos: {},
    investimentos: [
      { id: 'inv-reserva', nome: 'Reserva de emergência', tipo: 'Reserva de emergência', instituicao: 'Nubank (caixinha)', meta: 15000, rendimento: { tipo: 'cdi', taxa: 100 }, saldos: [{ data: '2026-11-30', valor: 4000 }, { data: '2026-12-08', valor: 4812.3, ajuste: 12.3 }] },
      { id: 'inv-tesouro', nome: 'Tesouro Selic 2029', tipo: 'Tesouro Direto', instituicao: 'XP', rendimento: { tipo: 'cdi', taxa: 100 }, saldos: [{ data: '2026-11-30', valor: 5200 }, { data: '2026-12-08', valor: 5231.2, ajuste: 31.2 }] },
    ],
    orcamentos: {},
    cartoes: [
      { id: 'itau', nome: 'Cartão Itaú', cor: '#7A1C1C', diaVencimento: 10 },
      { id: 'mp', nome: 'Cartão Mercado Pago', cor: '#2F3238', diaVencimento: 15 },
    ],
    recorrentes: [],
    contas: [
      { id: 'c-aluguel', nome: 'Aluguel', valor: 1000, diaVencimento: 5, tipo: 'despesa', categoriaId: 'aluguel', faturasPagas: [] },
      { id: 'c-luz', nome: 'Conta de luz', valor: 302.85, diaVencimento: 10, tipo: 'despesa', categoriaId: 'luz', faturasPagas: [] },
      { id: 'c-agua', nome: 'Conta de água', valor: 81.24, diaVencimento: 12, tipo: 'despesa', categoriaId: 'agua', faturasPagas: [] },
      { id: 'c-internet', nome: 'Internet', valor: 112.14, diaVencimento: 15, tipo: 'despesa', categoriaId: 'internet', faturasPagas: [] },
      { id: 'c-academia', nome: 'Academia', valor: 109.9, diaVencimento: 5, tipo: 'despesa', categoriaId: 'academia', faturasPagas: [] },
      { id: 'c-emprestimo', nome: 'Empréstimo Mercado Pago', valor: 440.46, diaVencimento: 20, tipo: 'despesa', categoriaId: 'emprestimo-mp', faturasPagas: [] },
      { id: 'c-itau', nome: 'Fatura Cartão Itaú', valor: 0, tipo: 'fatura', cartaoId: 'itau', faturasPagas: [NOV, DEZ] },
      { id: 'c-mp', nome: 'Fatura Cartão Mercado Pago', valor: 0, tipo: 'fatura', cartaoId: 'mp', faturasPagas: [NOV, DEZ] },
    ],
    desejos: [],
    planos: [],
  }
}

/** Usuário novo: tudo vazio. Categorias, entradas, cartões e contas são cadastrados por ele no primeiro acesso. */
export function estadoBase(): Estado {
  return { versao: 2, configurado: false, categorias: [], lancamentos: [], tiposEntrada: [], rendas: [], orcamentos: {}, cartoes: [], recorrentes: [], contas: [], desejos: [], planos: [], pendencias: [], planejamentos: {}, investimentos: [] }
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
  s.pendencias = s.pendencias ?? []
  s.investimentos = s.investimentos ?? []
  s.planejamentos = s.planejamentos ?? {}
  s.versao = 2
  return s
}
