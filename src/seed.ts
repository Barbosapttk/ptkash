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
  cat('gasolina', 'Gasolina', 'Vida diária'),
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
  cat('farmacia', 'Farmácia', 'Vida diária'),
  cat('transporte', 'Transporte (Uber, ônibus)', 'Vida diária'),
  cat('saude', 'Plano de saúde', 'Obrigações'),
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
  cat('fundo-emergencia', 'Fundo de emergência', 'Economias'),
  cat('carro', 'Carro', 'Economias'),
  cat('emprestimo-mp', 'Empréstimo / financiamento', 'Obrigações'),
  cat('cheque-especial', 'Cheque especial', 'Obrigações'),
  cat('fatura-importada', 'Fatura de cartão (importada da planilha)', 'Obrigações'),
  cat('diversos', 'Outros', 'Diversos'),
]

const tipo = (id: string, nome: string, fixa: boolean, valorPrevisto?: number, dia?: number): TipoEntrada => ({ id, nome, fixa, valorPrevisto, dia })
export const TIPOS_ENTRADA: TipoEntrada[] = [
  // Sugestões genéricas: sem valor previsto (a pessoa coloca o dela; com valor, a entrada passa a ser esperada todo mês)
  tipo('salario', 'Salário', false),
  tipo('comissao', 'Comissão', false),
  tipo('vale', 'Vale-alimentação', false),
  tipo('decimo', '13º salário', false),
  tipo('vendas', 'Vendas', false),
  tipo('aluguel-recebido', 'Aluguel recebido', false),
  tipo('juros', 'Renda de juros', false),
  tipo('dividendos', 'Dividendos', false),
  tipo('reembolsos', 'Reembolsos', false),
  tipo('outras', 'Outras entradas', false),
]

export const CAT_DIVIDAS = { id: 'pagamento-dividas', nome: 'Pagamento de dívidas', grupo: 'Obrigações' as const }
export const CAT_INVEST = { id: 'aportes-investimentos', nome: 'Aportes em investimentos', grupo: 'Economias' as const }
export const TIPO_RESGATE: TipoEntrada = { id: 'resgate-investimento', nome: 'Resgate de investimento', fixa: false }
export const TIPOS_INVESTIMENTO = ['Reserva de emergência', 'Renda fixa (CDB, LCI, LCA)', 'Tesouro Direto', 'Poupança', 'Ações e FIIs', 'Fundos', 'Previdência', 'Criptomoedas', 'Outro']
export const TIPO_TERCEIROS: TipoEntrada = { id: 'valores-recebidos', nome: 'Acerto de quem me devia', fixa: false }

/**
 * Dados de teste: a "Ana", que começou a usar o PTKash em 01/11/2026 e lançou tudo de novembro/2026 a fevereiro/2027.
 * Cobre todas as funções: ciclo que começa dia 5, dois cartões com fechamentos diferentes (um vence antes de fechar),
 * compra parcelada e assinatura, contas fixas (uma que varia), entradas fixa, variável e de vez em quando,
 * dívida e quem deve, investimentos com rendimento, planejamentos, metas de vários tipos, tarefas, rotina e hábito.
 * Nada aqui é dado real de ninguém.
 */
export function estadoInicial(): Estado {
  const L: Lancamento[] = []
  const R: Renda[] = []
  let n = 0
  const g = (data: string, valor: number, descricao: string, categoriaId: string, extra: Partial<Lancamento> = {}) =>
    L.push({ id: `t-g${++n}`, data, valor, descricao, categoriaId, pagamento: 'pix', criadoEm: data, ...extra })
  const r = (data: string, valor: number, descricao: string, tipoId: string, extra: Partial<Renda> = {}) =>
    R.push({ id: `t-r${++n}`, data, valor, descricao, tipoId, criadoEm: data, ...extra })
  const nub = { pagamento: 'cartao' as const, cartaoId: 'nubank' }, inter = { pagamento: 'cartao' as const, cartaoId: 'inter' }
  // Contas fixas pagas (a luz não tem valor fixo: o valor de cada mês é informado)
  const contas: [string, string, number, string][] = [['c-academia', 'Academia', 89.9, 'academia'], ['c-condominio', 'Condomínio', 420, 'condominio'], ['c-aluguel', 'Aluguel', 1500, 'aluguel'], ['c-internet', 'Internet', 99.9, 'internet']]
  const dias: Record<string, string> = { 'c-academia': '05', 'c-condominio': '08', 'c-aluguel': '10', 'c-internet': '20' }
  for (const m of ['2026-11', '2026-12', '2027-01']) for (const [id, nome, v, cat] of contas) g(`${m}-${dias[id]}`, v, nome, cat, { contaId: id })
  g('2026-11-15', 193.8, 'Conta de luz', 'luz', { contaId: 'c-luz' })
  g('2026-12-15', 214.7, 'Conta de luz', 'luz', { contaId: 'c-luz' })
  g('2027-01-15', 243.1, 'Conta de luz (verão)', 'luz', { contaId: 'c-luz' })
  // Fevereiro: só a academia paga até agora (o resto está para pagar)
  g('2027-02-05', 89.9, 'Academia', 'academia', { contaId: 'c-academia' })
  // Dia a dia: Pix, débito e os dois cartões
  const dia: [string, number, string, string, Partial<Lancamento>?][] = [
    ['2026-11-02', 98.4, 'Padaria e feira', 'supermercado', nub],
    ['2026-11-06', 234.5, 'Mercado da semana', 'supermercado', nub],
    ['2026-11-10', 89, 'Pizza', 'comer-fora', inter],
    ['2026-11-18', 45, 'Remédio', 'farmacia'],
    ['2026-11-22', 250, 'Gasolina', 'gasolina', { pagamento: 'debito' }],
    ['2026-11-28', 162.3, 'Roupas', 'roupas', inter],
    ['2026-12-02', 76.9, 'Lanche', 'comer-fora', nub],
    ['2026-12-13', 312.2, 'Mercado do mês', 'supermercado', nub],
    ['2026-12-13', 120, 'Ração', 'petshop', inter],
    ['2026-12-21', 180, 'Passeio no parque', 'passeios'],
    ['2026-12-23', 540, 'Presentes de Natal', 'roupas', nub],
    ['2026-12-27', 230, 'Gasolina', 'gasolina', { pagamento: 'debito' }],
    ['2027-01-04', 64.5, 'Farmácia', 'farmacia', nub],
    ['2027-01-09', 288.9, 'Mercado', 'supermercado', nub],
    ['2027-01-16', 145, 'Jantar de aniversário', 'comer-fora', inter],
    ['2027-01-24', 260, 'Gasolina', 'gasolina', { pagamento: 'debito' }],
    ['2027-01-27', 99, 'Ração', 'petshop', inter],
    ['2027-02-02', 205.4, 'Mercado', 'supermercado', nub],
    ['2027-02-06', 58, 'Lanche', 'comer-fora', inter],
  ]
  for (const [d, v, desc, cat, ex] of dia) g(d, v, desc, cat, ex ?? {})
  // Compra parcelada: notebook em 5x no Nubank
  g('2026-11-12', 1500, 'Notebook (5x)', 'roupas', { ...nub, parcelas: 5, categoriaId: 'eletronicos' })
  // Dívida parcelada com o banco: parcela de R$ 300 todo dia 15, paga pela conta fixa ligada à dívida
  for (const d of ['2026-11-15', '2026-12-15', '2027-01-15']) g(d, 300, 'Parcela: Banco', CAT_DIVIDAS.id, { pendenciaId: 'pd-banco', contaId: 'c-emprestimo' })
  // Aportes na reserva todo mês
  for (const d of ['2026-11-06', '2026-12-06', '2027-01-06', '2027-02-06']) g(d, 300, 'Aporte na reserva', CAT_INVEST.id, { investimentoId: 'inv-reserva' })
  // Entradas: salário fixo (dia 5), comissão que varia (dia 20), freela de vez em quando, acerto de quem devia
  for (const m of ['2026-11', '2026-12', '2027-01', '2027-02']) r(`${m}-05`, 5200, 'Salário', 'salario')
  r('2026-11-20', 930, 'Comissão', 'comissao'); r('2026-12-20', 710, 'Comissão', 'comissao'); r('2027-01-20', 1050, 'Comissão', 'comissao')
  r('2026-12-16', 600, 'Freela de design', 'freela')
  r('2026-12-22', 150, 'Bruno devolveu parte', TIPO_TERCEIROS.id, { pendenciaId: 'pr-bruno' })

  return {
    versao: 2, configurado: true, diaCiclo: 5,
    conferencia: { dia: 0, ultima: diaMais(-8) },
    taxas: { cdi: 14.9, ipca: 4.5, atualizadoEm: '2027-01-10' },
    categorias: [
      cat('aluguel', 'Aluguel', 'Moradia'), cat('condominio', 'Condomínio', 'Moradia'), cat('luz', 'Conta de luz', 'Moradia'), cat('internet', 'Internet', 'Moradia'),
      cat('supermercado', 'Supermercado', 'Vida diária'), cat('comer-fora', 'Jantar / comer fora', 'Vida diária'), cat('farmacia', 'Farmácia', 'Vida diária'),
      cat('roupas', 'Roupas', 'Vida diária'), cat('petshop', 'PetShop', 'Vida diária'), cat('academia', 'Academia', 'Vida diária'), cat('gasolina', 'Gasolina', 'Vida diária'),
      cat('eletronicos', 'Eletrônicos', 'Diversos'), cat('passeios', 'Passeios', 'Entretenimento'), cat('streaming', 'Streaming', 'Entretenimento'),
      CAT_DIVIDAS, CAT_INVEST,
    ],
    tiposEntrada: [
      { id: 'salario', nome: 'Salário', fixa: true, valorPrevisto: 5200, dia: 5 },
      { id: 'comissao', nome: 'Comissão', fixa: true, valorPrevisto: 800, dia: 20 },
      { id: 'freela', nome: 'Freela', fixa: false },
      TIPO_TERCEIROS, TIPO_RESGATE,
    ],
    lancamentos: L, rendas: R, orcamentos: {},
    cartoes: [
      { id: 'nubank', nome: 'Nubank', cor: '#5B2A86', limite: 6000, diaFechamento: 3, diaVencimento: 10 },
      { id: 'inter', nome: 'Inter', cor: '#C2561A', limite: 2500, diaFechamento: 25, diaVencimento: 5 },
    ],
    recorrentes: [
      { id: 'rec-streaming', cartaoId: 'nubank', descricao: 'Streaming de filmes', valor: 55.9, categoriaId: 'streaming', inicio: '2026-11', dia: 18 },
      { id: 'rec-musica', cartaoId: 'inter', descricao: 'Música', valor: 21.9, categoriaId: 'streaming', inicio: '2026-12', dia: 12 },
    ],
    contas: [
      { id: 'c-aluguel', nome: 'Aluguel', valor: 1500, diaVencimento: 10, tipo: 'despesa', categoriaId: 'aluguel', faturasPagas: [] },
      { id: 'c-condominio', nome: 'Condomínio', valor: 420, diaVencimento: 8, tipo: 'despesa', categoriaId: 'condominio', faturasPagas: [] },
      { id: 'c-luz', nome: 'Conta de luz', valor: 0, diaVencimento: 15, tipo: 'despesa', categoriaId: 'luz', faturasPagas: [] },
      { id: 'c-internet', nome: 'Internet', valor: 99.9, diaVencimento: 20, tipo: 'despesa', categoriaId: 'internet', faturasPagas: [] },
      { id: 'c-academia', nome: 'Academia', valor: 89.9, diaVencimento: 5, tipo: 'despesa', categoriaId: 'academia', faturasPagas: [] },
      { id: 'c-emprestimo', nome: 'Parcela: Banco', valor: 300, diaVencimento: 15, tipo: 'despesa', categoriaId: CAT_DIVIDAS.id, faturasPagas: [], pendenciaId: 'pd-banco' },
      // Faturas pagas até janeiro (a de fevereiro ainda não)
      { id: 'c-nubank', nome: 'Fatura Nubank', valor: 0, tipo: 'fatura', cartaoId: 'nubank', faturasPagas: ['2026-11', '2026-12', '2027-01'] },
      { id: 'c-inter', nome: 'Fatura Inter', valor: 0, tipo: 'fatura', cartaoId: 'inter', faturasPagas: ['2026-11', '2026-12'] },
    ],
    pendencias: [
      { id: 'pd-banco', tipo: 'devo', pessoa: 'Banco', descricao: 'Empréstimo pessoal', valor: 3000, criadaEm: '2026-11-01' },
      { id: 'pr-bruno', tipo: 'recebo', pessoa: 'Bruno', descricao: 'Ingresso do show', valor: 400, criadaEm: '2026-11-08' },
    ],
    investimentos: [
      { id: 'inv-reserva', nome: 'Reserva de emergência', tipo: 'Reserva de emergência', instituicao: 'Banco digital', meta: 15000, rendimento: { tipo: 'cdi', taxa: 100 }, saldos: [{ data: '2026-11-01', valor: 3000 }, { data: '2027-01-10', valor: 3955.4, ajuste: 55.4 }] },
      { id: 'inv-tesouro', nome: 'Tesouro IPCA+', tipo: 'Tesouro Direto', instituicao: 'Corretora', rendimento: { tipo: 'ipca', taxa: 6 }, saldos: [{ data: '2026-11-01', valor: 2000 }] },
    ],
    planejamentos: {
      '2026-11': { entradas: { salario: 5200, comissao: 800 }, contas: { 'c-luz': 190 }, pendencias: {}, investimentos: { 'inv-reserva': 300 }, metas: {}, revisadoEm: '2026-11-05' },
      '2026-12': { entradas: { salario: 5200, comissao: 930 }, contas: { 'c-luz': 214.7 }, pendencias: { 'pr-bruno': 150 }, investimentos: { 'inv-reserva': 300 }, metas: { 'meta-viagem': 200 }, revisadoEm: '2026-12-05' },
      '2027-01': { entradas: { salario: 5200, comissao: 820 }, contas: {}, pendencias: {}, investimentos: { 'inv-reserva': 300 }, metas: { 'meta-viagem': 200 }, revisadoEm: '2027-01-05',
        // Orçamento livre do ciclo: o que a Ana pretende gastar com a sobra
        orcamento: { grupos: {}, desmarcadas: [], itens: [
          { id: 'oi-1', nome: 'Mercado do mês', categoriaId: 'supermercado', valor: 700 },
          { id: 'oi-2', nome: 'Ração', categoriaId: 'petshop', valor: 110 },
          { id: 'oi-3', nome: 'Jantar de aniversário', categoriaId: 'comer-fora', valor: 150 },
          { id: 'oi-4', nome: 'Gasolina', categoriaId: 'gasolina', valor: 300 },
          { id: 'oi-5', nome: 'Remédios', categoriaId: 'farmacia', valor: 80 },
        ] } },
    },
    desejos: [
      { id: 'meta-reserva', nome: 'Reserva de emergência', preco: 15000, guardado: 0, prioridade: 'alta', comprado: false, tipo: 'reserva', pct: 6, investimentoId: 'inv-reserva', dataAlvo: '2028-06', criadoEm: '2026-11-05' },
      { id: 'meta-viagem', nome: 'Viagem de férias', preco: 6000, guardado: 1400, prioridade: 'media', comprado: false, dataAlvo: '2027-07', criadoEm: '2026-11-05' },
      { id: 'meta-divida', nome: 'Quitar o empréstimo', preco: 3000, guardado: 0, prioridade: 'alta', comprado: false, tipo: 'divida', refId: 'pd-banco', criadoEm: '2026-11-05' },
      { id: 'meta-comer', nome: 'Gastar menos comendo fora', preco: 0, guardado: 0, prioridade: 'media', comprado: false, tipo: 'reduzir', refId: 'comer-fora', pct: 15, criadoEm: '2026-12-01' },
      { id: 'meta-renda', nome: 'Guardar 10% da renda', preco: 0, guardado: 0, prioridade: 'media', comprado: false, tipo: 'poupanca', pct: 10, criadoEm: '2026-12-01' },
      { id: 'meta-ano', nome: 'Guardar em 2027', preco: 6000, guardado: 0, prioridade: 'baixa', comprado: false, tipo: 'anual', ano: '2027', dataAlvo: '2027-12', criadoEm: '2027-01-02' },
      { id: 'meta-celular', nome: 'Celular novo', preco: 2500, guardado: 0, prioridade: 'baixa', comprado: false, criadoEm: '2026-12-10' },
    ],
    // Tarefas e rotina: datas a partir de hoje, para a agenda sempre ter o que mostrar
    planos: [
      { id: 'pl-oleo-1', titulo: 'Trocar o óleo do carro', prazo: 'data', data: diaMais(-150), criadoEm: diaMais(-160), feito: true, feitoEm: diaMais(-150), repete: 'semestral', serie: 'pl-oleo', area: 'carro', pacote: 'carro' },
      { id: 'pl-oleo-2', titulo: 'Trocar o óleo do carro', prazo: 'data', data: diaMais(30), criadoEm: diaMais(-150), feito: false, repete: 'semestral', serie: 'pl-oleo', area: 'carro', pacote: 'carro', avisoDias: [7] },
      { id: 'pl-pneus', titulo: 'Calibrar os pneus', prazo: 'data', data: diaMais(1), criadoEm: diaMais(-14), feito: false, repete: 'quinzenal', area: 'carro', pacote: 'carro' },
      { id: 'pl-ipva', titulo: 'Pagar o IPVA', prazo: 'data', data: diaMais(4), criadoEm: diaMais(-10), feito: false, area: 'carro', valor: 1180, categoriaId: 'gasolina', obs: 'Cota única com desconto' },
      { id: 'pl-seguro', titulo: 'Renovar o seguro do carro', prazo: 'data', data: diaMais(52), criadoEm: diaMais(-5), feito: false, area: 'documentos', avisoDias: [60, 30, 7], valor: 1450, categoriaId: 'gasolina' },
      { id: 'pl-dentista', titulo: 'Marcar dentista', prazo: 'semana', criadoEm: diaMais(0), feito: false, area: 'saude' },
      { id: 'pl-cnh', titulo: 'Renovar a CNH', prazo: 'data', data: diaMais(33), criadoEm: diaMais(-20), feito: false, area: 'documentos', avisoDias: [60, 30, 7], valor: 380, checklist: [{ id: 'ck1', texto: 'Exame médico', feito: true }, { id: 'ck2', texto: 'Pagar a taxa do Detran', feito: false }, { id: 'ck3', texto: 'Agendar a foto', feito: false }] },
      { id: 'pl-cobrar', titulo: 'Cobrar o Bruno', prazo: 'data', data: diaMais(2), criadoEm: diaMais(-5), feito: false, repete: 'quinzenal', area: 'financas', origem: { tipo: 'pendencia', id: 'pr-bruno' } },
      { id: 'pl-assin', titulo: 'Revisar as assinaturas', prazo: 'mes', criadoEm: diaMais(-3), feito: false, area: 'financas' },
      { id: 'pl-academia', titulo: 'Academia', prazo: 'semana', criadoEm: diaMais(-30), feito: false, area: 'saude', habito: { vezes: 3, registros: [diaMais(-15), diaMais(-13), diaMais(-11), diaMais(-8), diaMais(-6), diaMais(-4), diaMais(-1)] } },
      { id: 'pl-presente', titulo: 'Comprar presente da mãe', prazo: 'data', data: diaMais(-2), criadoEm: diaMais(-12), feito: false, area: 'pessoal', valor: 150 },
    ],
  }
}
function diaMais(n: number) { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Usuário novo: tudo vazio. Categorias, entradas, cartões e contas são cadastrados por ele no primeiro acesso. */
export function estadoBase(): Estado {
  return { versao: 2, configurado: false, categorias: [], lancamentos: [], tiposEntrada: [], rendas: [], orcamentos: {}, cartoes: [], recorrentes: [], contas: [], desejos: [], planos: [], pendencias: [], planejamentos: {}, investimentos: [] }
}

/** Sugestões mostradas no primeiro acesso. Só entram se o usuário clicar. */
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
