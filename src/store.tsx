import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { EM_TESTE } from './recursos'
import type { Conta, Desejo, Estado, Investimento, ItemDespesa, Lancamento, Plano, Repeticao } from './types'
import { TIPO_RESGATE, TIPO_TERCEIROS, estadoBase, estadoInicial, migrar } from './seed'
import { dataNaFatura, fmt, hojeISO, mesDe, mesFatura, somaMes, uid, vencimentoDaFatura } from './util'
import { get, set, del } from 'idb-keyval'
import { baixarFoto, carregar, enviarFoto, removerFoto, sincronizar, supabase } from './db'

// Sem login, os dados ficam salvos neste computador (IndexedDB do navegador).
const CHAVE_LOCAL = 'ptkash:estado:v1'

export type Pagina = 'inicio' | 'lancamentos' | 'cartoes' | 'contas' | 'receber' | 'orcamentos' | 'pendencias' | 'investimentos' | 'planos' | 'resumo' | 'ajustes'
  // Grupo Vida (1.2, em teste): as partes de Planos em abas próprias
  | 'semana' | 'tarefas' | 'rotinas' | 'habitos' | 'metas' | 'documentos'
export interface Rascunho { valor?: string; descricao?: string; categoriaId?: string; pendenciaId?: string; pag?: string; investimentoId?: string; desejoId?: string; planoId?: string; tarefa?: Partial<Plano> & { sugestoes?: string[] } }
export type StatusNuvem = 'salvo' | 'salvando' | 'erro'
export type Modal = string | null // 'gasto' | 'entrada' | 'entrada:<tipoId>'

interface Ctx {
  estado: Estado
  pronto: boolean
  erroCarga: string
  nuvem: StatusNuvem
  email: string
  modo: 'local' | 'nuvem'
  sair: () => void
  nome: string
  ofertaLocal: Estado | null
  levarLocal: () => Promise<void>
  ignorarLocal: () => void
  abrirLogin: () => void
  atualizar: (fn: (e: Estado) => Estado) => void
  substituir: (e: Estado) => void
  restaurarTeste: () => void
  mes: string
  setMes: (m: string) => void
  pagina: Pagina
  irPara: (p: Pagina) => void
  rascunho: Rascunho | null
  setRascunho: (r: Rascunho | null) => void
  modal: Modal
  abrirModal: (m: Modal) => void
  salvarFoto: (id: string, b: Blob) => Promise<void>
  lerFoto: (id: string) => Promise<Blob | undefined>
  apagarFoto: (id: string) => Promise<void>
}
const C = createContext<Ctx | null>(null)

/** Mês que o app abre: o atual; se ele ainda não tem nada e só há dados antigos (ex.: teste de novembro), o último mês com dados. */
function mesComDados(e: Estado) {
  const hoje = mesDe(hojeISO())
  if (itensDoMes(e, hoje).length || rendasDoMes(e, hoje).length) return hoje
  const meses = [...e.lancamentos.filter((l) => !l.anterior).map((l) => mesDe(l.data)), ...e.rendas.map((r) => mesDe(r.data))].filter((m) => m < hoje).sort()
  return meses.length ? meses[meses.length - 1] : hoje
}

export function StoreProvider({ session, abrirLogin, children }: { session: Session | null; abrirLogin: () => void; children: ReactNode }) {
  const uid = session?.user.id ?? ''
  const local = !session
  const [estado, setEstado] = useState<Estado>(estadoBase)
  const atual = useRef<Estado>(estadoBase())
  const fila = useRef<Promise<void>>(Promise.resolve())
  const pendentes = useRef(0)
  const [pronto, setPronto] = useState(false)
  const [erroCarga, setErroCarga] = useState('')
  const [nuvem, setNuvem] = useState<StatusNuvem>('salvo')
  const [mes, setMes] = useState(mesDe(hojeISO()))
  const [pagina, irPara] = useState<Pagina>('inicio')
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [modal, abrirModal] = useState<Modal>(null)
  const [ofertaLocal, setOfertaLocal] = useState<Estado | null>(null)

  const aplicar = useCallback((proximo: Estado) => {
    const anterior = atual.current
    atual.current = proximo
    setEstado(proximo)
    pendentes.current++
    setNuvem('salvando')
    fila.current = fila.current
      .then(() => (local ? set(CHAVE_LOCAL, proximo) : sincronizar(anterior, proximo, uid)))
      .then(() => { if (--pendentes.current === 0) setNuvem('salvo') })
      .catch((err) => { pendentes.current--; console.error(err); setNuvem('erro') })
  }, [uid, local])

  useEffect(() => {
    let vivo = true
    const fonte = local ? get<{ versao?: number }>(CHAVE_LOCAL).then((e) => (e && (e.versao === 1 || e.versao === 2) ? migrar(e as never) : null)) : carregar()
    fonte
      .then(async (salvo) => {
        if (!vivo) return
        // Conta nova (nuvem vazia): se este computador tem dados do modo sem conta, oferece levar para a conta
        if (!salvo && !local) {
          const loc = await get<{ versao?: number }>(CHAVE_LOCAL).catch(() => undefined)
          const e = loc && (loc.versao === 1 || loc.versao === 2) ? migrar(loc as never) : null
          if (vivo && e && (e.lancamentos.length || e.rendas.length || e.categorias.length)) setOfertaLocal(e)
        }
        if (!vivo) return
        // Sem nada salvo: usuário novo, começa pelo assistente de primeiro acesso.
        if (!salvo) { const e = estadoBase(); atual.current = e; setEstado(e); setMes(mesComDados(e)); setPronto(true); if (local) aplicar(e); return }
        const e = salvo
        atual.current = e
        setEstado(e)
        setMes(mesComDados(e))
        setPronto(true)
      })
      .catch((err) => vivo && setErroCarga(err instanceof Error ? err.message : String(err)))
    return () => { vivo = false }
  }, [aplicar, local])

  // Virada do dia com o app aberto: à meia-noite (e ao voltar para a janela) a tela é redesenhada com a data nova
  useEffect(() => {
    let dia = hojeISO()
    const refazer = () => {
      if (hojeISO() === dia) return
      const mesAntes = mesDe(dia)
      dia = hojeISO(); setEstado({ ...atual.current })
      // Virada do mês (1.2, em teste): quem estava vendo o mês que acabou passa para o mês novo
      if (EM_TESTE && mesDe(dia) !== mesAntes) setMes((m) => (m === mesAntes ? mesDe(dia) : m))
    }
    let t: ReturnType<typeof setTimeout>
    const agendar = () => { const a = new Date(), m = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1, 0, 0, 5); t = setTimeout(() => { refazer(); agendar() }, m.getTime() - a.getTime()) }
    agendar()
    const vis = () => { if (document.visibilityState === 'visible') refazer() }
    document.addEventListener('visibilitychange', vis); window.addEventListener('focus', refazer)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('focus', refazer) }
  }, [])

  // Todo gasto ou entrada novo ganha a data/hora em que foi lançado (a conferência da semana usa)
  const atualizar = useCallback((fn: (e: Estado) => Estado) => aplicar(carimbar(fn(atual.current))), [aplicar])
  const substituir = useCallback((e: Estado) => { aplicar(e); setMes(mesComDados(e)) }, [aplicar])
  const restaurarTeste = useCallback(() => {
    const b = estadoInicial()
    // Dados de teste contam como lançados no próprio dia (não entram todos na conferência da semana)
    const e = { ...b, configurado: true, lancamentos: b.lancamentos.map((l) => ({ ...l, criadoEm: `${l.data}T12:00:00` })), rendas: b.rendas.map((r) => ({ ...r, criadoEm: `${r.data}T12:00:00` })) }
    aplicar(e); setMes(mesComDados(e)); irPara('inicio')
  }, [aplicar])
  const sair = useCallback(() => { supabase.auth.signOut() }, [])
  /** Leva os dados guardados neste computador (modo sem conta) para a conta, com as fotos das notas. */
  const levarLocal = useCallback(async () => {
    const e = ofertaLocal
    if (!e) return
    for (const l of e.lancamentos) {
      if (!l.fotoId) continue
      const b = await get<Blob>(`ptkash:foto:${l.fotoId}`).catch(() => undefined)
      if (b) await enviarFoto(uid, l.fotoId, b).catch(() => undefined)
    }
    setOfertaLocal(null)
    aplicar({ ...e, configurado: true })
    setMes(mesComDados(e))
  }, [ofertaLocal, uid, aplicar])
  const ignorarLocal = useCallback(() => setOfertaLocal(null), [])

  const salvarFoto = useCallback(async (id: string, b: Blob) => { if (local) await set(`ptkash:foto:${id}`, b); else await enviarFoto(uid, id, b) }, [uid, local])
  const lerFoto = useCallback(async (id: string) => (local ? get<Blob>(`ptkash:foto:${id}`) : baixarFoto(uid, id)), [uid, local])
  const apagarFoto = useCallback(async (id: string) => { if (local) await del(`ptkash:foto:${id}`); else await removerFoto(uid, id) }, [uid, local])

  // Avisa antes de fechar a aba se ainda há algo sendo salvo.
  useEffect(() => {
    const h = (ev: BeforeUnloadEvent) => { if (pendentes.current > 0) ev.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [])

  const v = useMemo<Ctx>(() => ({
    estado, pronto, erroCarga, nuvem, email: session?.user.email ?? '', nome: (session?.user.user_metadata?.nome as string) ?? '', ofertaLocal, levarLocal, ignorarLocal, modo: local ? 'local' : 'nuvem', sair, abrirLogin, atualizar, substituir, restaurarTeste,
    mes, setMes, pagina, irPara, rascunho, setRascunho, modal, abrirModal, salvarFoto, lerFoto, apagarFoto,
  }), [estado, pronto, erroCarga, nuvem, session?.user.email, session?.user.user_metadata?.nome, ofertaLocal, levarLocal, ignorarLocal, local, sair, abrirLogin, atualizar, substituir, restaurarTeste, mes, pagina, rascunho, modal, salvarFoto, lerFoto, apagarFoto])
  return <C.Provider value={v}>{children}</C.Provider>
}

export function useStore() {
  const c = useContext(C)
  if (!c) throw new Error('useStore fora do StoreProvider')
  return c
}

// ---------- Cálculos derivados ----------
// Regra: compra à vista conta no mês da compra; compra no cartão conta no mês da fatura
// (cada parcela na fatura do seu mês); recorrentes do cartão contam em toda fatura enquanto ativas.

export const soma = (xs: { valor: number }[]) => Math.round(xs.reduce((s, x) => s + x.valor, 0) * 100) / 100
const r2 = (n: number) => Math.round(n * 100) / 100

/** Valor de cada parcela; a última absorve os centavos que sobram. */
export function valorParcela(total: number, n: number, i: number) {
  const base = Math.floor((total / n) * 100) / 100
  return i === n - 1 ? r2(total - base * (n - 1)) : base
}

/** Valor da parcela i de um lançamento, com o ajuste feito na fatura (quando o banco cobra centavos diferentes). */
export const parcelaDe = (l: Lancamento, i: number) => l.ajustesParcela?.[i] ?? valorParcela(l.valor, Math.max(1, l.parcelas ?? 1), i)
/** Quantas parcelas (as últimas) foram antecipadas. */
export const qtdAntecipadas = (l: Lancamento) => Math.min(Math.max(1, l.parcelas ?? 1), (l.antecipadas ?? []).reduce((t, a) => t + a.qtd, 0))
/** Total de fato de uma compra: a soma das parcelas (com os ajustes), e as antecipadas pelo valor pago. */
export const totalDe = (l: Lancamento) => {
  const n = Math.max(1, l.parcelas ?? 1), k = n - qtdAntecipadas(l)
  return r2(Array.from({ length: k }, (_, i) => parcelaDe(l, i)).reduce((t, v) => t + v, 0) + (l.antecipadas ?? []).reduce((t, a) => t + a.valor, 0))
}
/** Parte de juros da parcela i de um parcelamento de fatura (o resto é a dívida da fatura, que já contou nos gastos). */
export const jurosDaParcela = (l: Lancamento, i: number) => l.acordo ? Math.max(0, r2(parcelaDe(l, i) - valorParcela(l.acordo.principal, Math.max(1, l.parcelas ?? 1), i))) : parcelaDe(l, i)
/**
 * Tudo o que uma compra no cartão cobra, fatura por fatura: as parcelas normais (`i` = 0 é a primeira) e, para cada
 * antecipação, um item só na fatura em que foi feita (`i` negativo, `qtd` parcelas, valor com desconto).
 */
export function cobrancasDe(e: Estado, l: Lancamento): { i: number; mes: string; valor: number; qtd?: number }[] {
  const n = Math.max(1, l.parcelas ?? 1), k = n - qtdAntecipadas(l)
  const out: { i: number; mes: string; valor: number; qtd?: number }[] = []
  for (let i = 0; i < k; i++) out.push({ i, mes: mesDaParcela(e, l, i), valor: parcelaDe(l, i) })
  ;(l.antecipadas ?? []).forEach((a, j) => out.push({ i: -1 - j, mes: a.mes, valor: a.valor, qtd: a.qtd }))
  return out
}

/** Mês da fatura em que cai a parcela i (0 = primeira) de uma compra. */
export function mesDaParcela(e: Estado, l: Lancamento, i: number) {
  const c = e.cartoes.find((x) => x.id === l.cartaoId)
  return somaMes(mesFatura(l.data, c?.diaFechamento), i)
}

/**
 * Gastos do mês: o que saiu fora do cartão pela data e, no cartão, o que cai na fatura do mês.
 * `fatura` = true dá o valor cobrado na fatura; sem ele, o parcelamento de fatura conta só o juro (as compras já contaram).
 */
export function itensDoMes(e: Estado, mes: string, fatura = false): ItemDespesa[] {
  const out: ItemDespesa[] = []
  for (const l of e.lancamentos) {
    if (l.pagamento !== 'cartao') {
      if (mesDe(l.data) === mes) out.push({ chave: l.id, data: l.data, descricao: l.descricao, categoriaId: l.categoriaId, valor: l.valor, origem: 'direto', lancamentoId: l.id, fotoId: l.fotoId })
      continue
    }
    const n = Math.max(1, l.parcelas ?? 1)
    for (const c of cobrancasDe(e, l)) {
      if (c.mes !== mes) continue
      if (c.qtd) { out.push({ chave: `${l.id}#a${-1 - c.i}`, data: l.data, descricao: `${l.descricao} (${c.qtd} ${c.qtd > 1 ? 'parcelas antecipadas' : 'parcela antecipada'})`, categoriaId: l.categoriaId, valor: c.valor, origem: 'direto', cartaoId: l.cartaoId, lancamentoId: l.id, fotoId: l.fotoId, antecipadas: c.qtd }); continue }
      const valor = l.acordo && !fatura ? jurosDaParcela(l, c.i) : c.valor
      out.push({ chave: `${l.id}#${c.i}`, data: l.data, descricao: l.acordo && !fatura ? `${l.descricao} · juros` : l.descricao, categoriaId: l.categoriaId, valor, origem: n > 1 ? 'parcela' : 'direto', cartaoId: l.cartaoId, parcela: c.i + 1, parcelas: n, lancamentoId: l.id, fotoId: l.fotoId, ...(l.acordo ? { acordo: true } : {}) })
    }
  }
  for (const rc of e.recorrentes) {
    if (rc.inicio <= mes && (!rc.fim || rc.fim >= mes)) out.push({ chave: `rec-${rc.id}-${mes}`, data: cobrancaNaFatura(e, rc, mes) ?? `${mes}-01`, descricao: rc.descricao, categoriaId: rc.categoriaId, valor: rc.valor, origem: 'recorrente', cartaoId: rc.cartaoId, recorrenteId: rc.id })
  }
  return out
}
const diaDoMes = (mes: string, dia: number) => { const ult = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate(); return `${mes}-${String(Math.min(dia, ult)).padStart(2, '0')}` }
/** Data em que uma cobrança recorrente cai na fatura `mes` (só quando ela tem dia de cobrança). */
export function cobrancaNaFatura(e: Estado, rc: Estado['recorrentes'][0], mes: string) {
  if (!rc.dia) return undefined
  const F = e.cartoes.find((k) => k.id === rc.cartaoId)?.diaFechamento
  for (const m of [somaMes(mes, -1), mes]) { const d = diaDoMes(m, rc.dia); if (mesFatura(d, F) === mes) return d }
  return undefined
}
/**
 * Primeira fatura de uma cobrança recorrente cadastrada hoje: a da próxima cobrança. Se a cobrança deste mês já caiu
 * na fatura que ainda está aberta, começa nela; se caiu numa fatura que já fechou, começa na seguinte (a fechada já foi paga com ela).
 * Sem dia: a fatura aberta hoje.
 */
export function primeiraFaturaRecorrente(e: Estado, cartaoId: string, dia: number | undefined, hoje = hojeISO()) {
  const F = e.cartoes.find((k) => k.id === cartaoId)?.diaFechamento
  const aberta = mesFatura(hoje, F)
  if (!dia) return aberta
  const esteMes = diaDoMes(mesDe(hoje), dia)
  if (mesFatura(esteMes, F) >= aberta) return mesFatura(esteMes, F)
  return mesFatura(diaDoMes(somaMes(mesDe(hoje), 1), dia), F)
}
export function diffMeses(de: string, ate: string) {
  const [a1, m1] = de.split('-').map(Number), [a2, m2] = ate.split('-').map(Number)
  return (a2 - a1) * 12 + (m2 - m1)
}

export function rendasDoMes(e: Estado, mes: string) {
  return e.rendas.filter((r) => mesDe(r.data) === mes)
}
export function faturaDoMes(e: Estado, cartaoId: string, mes: string) {
  return itensDoMes(e, mes, true).filter((x) => x.cartaoId === cartaoId)
}
const contaDaFatura = (e: Estado, cartaoId: string) => e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
/** Quanto já foi pago antes (antecipado) de uma fatura. */
export const antecipadoNaFatura = (c: Conta | undefined, mesRef: string) => r2((c?.antecipacoes ?? []).filter((a) => a.mesRef === mesRef).reduce((t, a) => t + a.valor, 0))
/** Quanto de uma fatura virou parcelamento com o banco (sai das próximas faturas, não desta). */
export const financiadoNaFatura = (e: Estado, c: Conta | undefined, mesRef: string) =>
  r2((c?.acordos ?? []).filter((a) => a.mesRef === mesRef && e.lancamentos.some((l) => l.id === a.lancamentoId)).reduce((t, a) => t + (a.total - a.entrada), 0))
/**
 * Quanto falta pagar de uma fatura: o total menos o que foi antecipado, o que virou parcelamento e o crédito que
 * sobrou da fatura anterior (antecipou mais do que ela deu).
 */
export function aPagarDaFatura(e: Estado, cartaoId: string, mesRef: string) {
  const c = contaDaFatura(e, cartaoId)
  const total = soma(faturaDoMes(e, cartaoId, mesRef))
  const antecipado = antecipadoNaFatura(c, mesRef), financiado = financiadoNaFatura(e, c, mesRef)
  const ant = somaMes(mesRef, -1)
  const credito = c?.antecipacoes?.some((a) => a.mesRef === ant) ? Math.max(0, r2(antecipadoNaFatura(c, ant) - soma(faturaDoMes(e, cartaoId, ant)))) : 0
  return { total, antecipado, financiado, credito, aPagar: Math.max(0, r2(total - antecipado - financiado - credito)) }
}

/** Total por categoria no mês. */
export function porCategoria(itens: ItemDespesa[]) {
  const m: Record<string, number> = {}
  for (const x of itens) m[x.categoriaId] = r2((m[x.categoriaId] ?? 0) + x.valor)
  return m
}

/** Meses anteriores a `mes` que têm algum lançamento (os mais recentes primeiro, até `n`). */
export function mesesAnterioresComDados(e: Estado, mes: string, n = 3) {
  const todos = new Set<string>()
  // Conta só meses em que o app foi de fato usado (gasto ou entrada lançados naquele mês);
  // parcelas que apenas "caem" no mês ou parcelamentos anteriores ao app não contam.
  for (const l of e.lancamentos) if (!l.anterior && !l.acordo) todos.add(l.pagamento === 'cartao' ? mesDaParcela(e, l, 0) : mesDe(l.data))
  for (const r of e.rendas) todos.add(mesDe(r.data))
  return [...todos].filter((m) => m < mes).sort().reverse().slice(0, n)
}

/** Média mensal por categoria nos meses anteriores com dados. */
export function mediaPorCategoria(e: Estado, mes: string) {
  const meses = mesesAnterioresComDados(e, mes)
  const total: Record<string, number> = {}
  for (const m of meses) for (const [k, v] of Object.entries(porCategoria(itensDoMes(e, m)))) total[k] = (total[k] ?? 0) + v
  const media: Record<string, number> = {}
  for (const [k, v] of Object.entries(total)) media[k] = r2(v / meses.length)
  return { media, meses }
}

/**
 * Primeiro dia de uso do app (o lançamento ou entrada criado mais cedo). Contas, faturas e entradas
 * que venceram antes disso são de antes do PTKash: não aparecem como atrasadas nem ocupam o limite.
 */
export function inicioUso(e: Estado) {
  let m = ''
  for (const x of [...e.lancamentos, ...e.rendas]) if (x.criadoEm && (!m || x.criadoEm < m)) m = x.criadoEm
  return m.slice(0, 10)
}

/** Quanto do limite do cartão está comprometido: faturas a partir do mês atual que não foram pagas. */
export function limiteUsado(e: Estado, cartaoId: string, mesAtual: string) {
  const conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const pagas = new Set(conta?.faturasPagas ?? [])
  const anterior = somaMes(mesAtual, -1)
  const k = e.cartoes.find((x) => x.id === cartaoId), ini = inicioUso(e)
  // Fatura que venceu antes de começar a usar o app já foi paga lá fora
  const antiga = (m: string) => { const v = vencimentoDaFatura(m, k?.diaFechamento, k?.diaVencimento); return !!ini && !!v && v < ini }
  const porMes: Record<string, number> = {}
  const somar = (m: string, v: number) => { porMes[m] = (porMes[m] ?? 0) + v }
  for (const l of e.lancamentos) {
    if (l.pagamento !== 'cartao' || l.cartaoId !== cartaoId) continue
    for (const c of cobrancasDe(e, l)) {
      // Faturas deste mês em diante e a do mês anterior se ainda não foi paga (atrasada ou vencendo)
      if ((c.mes >= mesAtual || c.mes === anterior) && !pagas.has(c.mes) && !antiga(c.mes)) somar(c.mes, c.valor)
    }
  }
  // Cobranças recorrentes: só ocupam o limite depois de cobradas (a próxima cobrança ainda não usou o limite)
  const hoje = hojeISO(), aberta = mesFatura(hoje, k?.diaFechamento)
  for (const rc of e.recorrentes.filter((r) => r.cartaoId === cartaoId)) {
    for (const m of [...new Set([anterior, mesAtual, aberta])]) {
      if (pagas.has(m) || antiga(m) || rc.inicio > m || (rc.fim && rc.fim < m) || m > aberta) continue
      const cobrada = cobrancaNaFatura(e, rc, m)
      if (!cobrada || cobrada <= hoje) somar(m, rc.valor)
    }
  }
  // Pagamento antecipado libera o limite na hora (o que passar da fatura fica de crédito)
  let usado = 0
  for (const [m, v] of Object.entries(porMes)) usado += Math.max(0, v - antecipadoNaFatura(conta, m))
  return r2(usado)
}

/**
 * Previsão do limite: as cobranças de assinaturas que ainda vão cair na fatura aberta (até o fechamento) e quanto do "usado" são parcelas que ainda vão cair em faturas futuras.
 */
export function previsaoLimite(e: Estado, cartaoId: string) {
  const k = e.cartoes.find((x) => x.id === cartaoId)
  const conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const pagas = new Set(conta?.faturasPagas ?? [])
  const hoje = hojeISO(), aberta = mesFatura(hoje, k?.diaFechamento)
  const itens: { descricao: string; valor: number; data?: string }[] = []
  // Só o que ainda cai na fatura aberta (até o fechamento); cobrança depois do fechamento é da fatura seguinte
  for (const rc of e.recorrentes.filter((r) => r.cartaoId === cartaoId)) {
    if (pagas.has(aberta) || rc.inicio > aberta || (rc.fim && rc.fim < aberta)) continue
    const cobrada = cobrancaNaFatura(e, rc, aberta)
    // Sem dia ou já cobrada = já está no usado
    if (!cobrada || cobrada <= hoje) continue
    itens.push({ descricao: rc.descricao, valor: rc.valor, data: cobrada })
  }
  let parcelasFuturas = 0
  for (const l of e.lancamentos) {
    if (l.pagamento !== 'cartao' || l.cartaoId !== cartaoId || (l.parcelas ?? 1) < 2 || l.data > hoje) continue
    for (const c of cobrancasDe(e, l)) if (c.mes > aberta && !pagas.has(c.mes)) parcelasFuturas += c.valor
  }
  return { recorrentes: r2(itens.reduce((t, x) => t + x.valor, 0)), itens, parcelasFuturas: r2(parcelasFuturas) }
}

/** Compras parceladas que ainda têm parcelas a partir de `mes`. */
export function parcelamentosAtivos(e: Estado, cartaoId: string, mes: string) {
  return e.lancamentos.filter((l) => l.pagamento === 'cartao' && l.cartaoId === cartaoId && (l.parcelas ?? 1) > 1).map((l) => {
    const n = l.parcelas!
    const cs = cobrancasDe(e, l)
    const atual = diffMeses(mesDaParcela(e, l, 0), mes) + 1
    const normais = cs.filter((c) => c.i >= 0)
    return { l, n, atual, valorParcela: parcelaDe(l, Math.min(Math.max(atual - 1, 0), n - 1)), total: totalDe(l), restante: r2(cs.filter((c) => c.mes >= mes).reduce((t, c) => t + c.valor, 0)), ultimoMes: cs.reduce((m, c) => (c.mes > m ? c.mes : m), ''), antecipadas: qtdAntecipadas(l), ativo: normais.some((c) => c.mes >= mes) }
  }).filter((x) => x.ativo)
}

/** Parcelas de uma compra que ainda dá para antecipar: as que caem depois da fatura aberta (das últimas para trás). */
export function parcelasParaAntecipar(e: Estado, l: Lancamento, hoje = hojeISO()) {
  const k = e.cartoes.find((x) => x.id === l.cartaoId)
  const aberta = mesFatura(hoje, k?.diaFechamento)
  const futuras = cobrancasDe(e, l).filter((c) => c.i >= 0 && c.mes > aberta)
  return { aberta, futuras }
}
/** Antecipa as últimas `qtd` parcelas de uma compra: elas saem das faturas futuras e caem na fatura aberta pelo valor pago. */
export function anteciparParcelas(s: Estado, lancId: string, qtd: number, valor: number, hoje = hojeISO()): Estado {
  return { ...s, lancamentos: s.lancamentos.map((l) => {
    if (l.id !== lancId) return l
    const k = s.cartoes.find((x) => x.id === l.cartaoId)
    return { ...l, antecipadas: [...(l.antecipadas ?? []), { qtd, mes: mesFatura(hoje, k?.diaFechamento), valor: r2(valor), data: hoje }] }
  }) }
}
/** Desfaz a última antecipação de parcelas de uma compra. */
export function desfazerAntecipacaoParcelas(s: Estado, lancId: string): Estado {
  return { ...s, lancamentos: s.lancamentos.map((l) => (l.id !== lancId ? l : { ...l, antecipadas: l.antecipadas && l.antecipadas.length > 1 ? l.antecipadas.slice(0, -1) : undefined })) }
}

/** Conta "fatura" de um cartão (criada se ainda não existe). */
function comContaFatura(s: Estado, cartaoId: string): [Estado, Conta] {
  const c = s.contas.find((x) => x.tipo === 'fatura' && x.cartaoId === cartaoId)
  if (c) return [s, c]
  const k = s.cartoes.find((x) => x.id === cartaoId)
  const nova: Conta = { id: uid(), nome: `Fatura ${k?.nome ?? 'do cartão'}`, valor: 0, tipo: 'fatura', cartaoId, faturasPagas: [] }
  return [{ ...s, contas: [...s.contas, nova] }, nova]
}
/** Fatura já fechou hoje (as compras de hoje vão para uma fatura depois dela). */
const faturaFechou = (e: Estado, cartaoId: string, mesRef: string, hoje = hojeISO()) => mesRef < mesFatura(hoje, e.cartoes.find((x) => x.id === cartaoId)?.diaFechamento)
/** Pagamento antecipado de uma fatura. Se ela já fechou e ficou quitada, fica marcada como paga. */
export function anteciparPagamento(s0: Estado, cartaoId: string, mesRef: string, valor: number, data = hojeISO()): Estado {
  const [s, conta] = comContaFatura(s0, cartaoId)
  let n: Estado = { ...s, contas: s.contas.map((c) => (c.id === conta.id ? { ...c, antecipacoes: [...(c.antecipacoes ?? []), { id: uid(), mesRef, valor: r2(valor), data }] } : c)) }
  if (faturaFechou(n, cartaoId, mesRef) && aPagarDaFatura(n, cartaoId, mesRef).aPagar <= 0) n = marcarFaturaPaga(n, cartaoId, mesRef)
  return n
}
export function removerAntecipacao(s: Estado, cartaoId: string, id: string): Estado {
  return { ...s, contas: s.contas.map((c) => (c.tipo === 'fatura' && c.cartaoId === cartaoId ? { ...c, antecipacoes: (c.antecipacoes ?? []).filter((a) => a.id !== id) } : c)) }
}
function marcarFaturaPaga(s: Estado, cartaoId: string, mesRef: string): Estado {
  return { ...s, contas: s.contas.map((c) => (c.tipo === 'fatura' && c.cartaoId === cartaoId && !c.faturasPagas.includes(mesRef) ? { ...c, faturasPagas: [...c.faturasPagas, mesRef], pagasEm: { ...(c.pagasEm ?? {}), [mesRef]: new Date().toISOString() } } : c)) }
}
export const CAT_JUROS_CARTAO = { id: 'juros-cartao', nome: 'Juros e encargos do cartão', grupo: 'Obrigações' as const }
/**
 * Parcelamento da fatura com o banco: paga a entrada agora (a fatura fica paga), e as N parcelas com juros caem nas
 * próximas faturas do mesmo cartão. Nos gastos entra só o juro de cada parcela (as compras da fatura já contaram).
 */
export function parcelarFatura(s0: Estado, cartaoId: string, mesRef: string, a: { total: number; entrada: number; n: number; parcela: number; juros: number; tipo?: 'parcelado' | 'rotativo'; encargos?: number }): Estado {
  let [s, conta] = comContaFatura(s0, cartaoId)
  if (!s.categorias.some((c) => c.id === CAT_JUROS_CARTAO.id)) s = { ...s, categorias: [...s.categorias, CAT_JUROS_CARTAO] }
  const k = s.cartoes.find((x) => x.id === cartaoId)
  const prox = somaMes(mesRef, 1)
  const lancId = uid()
  const lanc: Lancamento = { id: lancId, data: dataNaFatura(prox, k?.diaFechamento), valor: r2(a.parcela * a.n), descricao: a.tipo === 'rotativo' ? `Saldo da fatura de ${nomeMesCurto(mesRef)}` : `Parcelamento da fatura de ${nomeMesCurto(mesRef)}`, categoriaId: CAT_JUROS_CARTAO.id, pagamento: 'cartao', cartaoId, parcelas: a.n, acordo: { contaId: conta.id, mesRef, principal: r2(a.total - a.entrada) } }
  const acordo = { id: uid(), mesRef, ...a, data: hojeISO(), lancamentoId: lancId }
  s = { ...s, lancamentos: [...s.lancamentos, lanc], contas: s.contas.map((c) => (c.id === conta.id ? { ...c, acordos: [...(c.acordos ?? []), acordo] } : c)) }
  return marcarFaturaPaga(s, cartaoId, mesRef)
}
/**
 * Pagou só uma parte de uma fatura fechada: o que pagou sai agora e o resto vai para a próxima fatura do mesmo cartão
 * ("Saldo da fatura anterior", que não é gasto novo) com os juros e impostos informados (esses entram nos gastos).
 */
export function pagarParteDaFatura(s: Estado, cartaoId: string, mesRef: string, total: number, pago: number, encargos: number): Estado {
  const resto = r2(total - pago)
  return parcelarFatura(s, cartaoId, mesRef, { total, entrada: pago, n: 1, parcela: r2(resto + encargos), juros: 0, tipo: 'rotativo', encargos: r2(encargos) })
}
/** Muda os juros e impostos do resto que foi para a próxima fatura (quando a fatura nova mostrar o valor certo). */
export function mudarEncargos(s: Estado, lancId: string, encargos: number): Estado {
  const l = s.lancamentos.find((x) => x.id === lancId)
  if (!l?.acordo) return s
  const valor = r2(l.acordo.principal + encargos)
  return { ...s, lancamentos: s.lancamentos.map((x) => (x.id === lancId ? { ...x, valor } : x)),
    contas: s.contas.map((c) => (c.id !== l.acordo!.contaId ? c : { ...c, acordos: (c.acordos ?? []).map((a) => (a.lancamentoId === lancId ? { ...a, parcela: valor, encargos: r2(encargos) } : a)) })) }
}
/** Desfaz um parcelamento de fatura: apaga as parcelas e a fatura volta a ficar a pagar. */
export function desfazerParcelamento(s: Estado, lancId: string): Estado {
  const l = s.lancamentos.find((x) => x.id === lancId)
  if (!l?.acordo) return s
  const { contaId, mesRef } = l.acordo
  return { ...s, lancamentos: s.lancamentos.filter((x) => x.id !== lancId), contas: s.contas.map((c) => (c.id !== contaId ? c : { ...c, acordos: (c.acordos ?? []).filter((a) => a.lancamentoId !== lancId), faturasPagas: c.faturasPagas.filter((m) => m !== mesRef), pagasEm: Object.fromEntries(Object.entries(c.pagasEm ?? {}).filter(([m]) => m !== mesRef)) })) }
}

/** Parcela de um parcelamento com juros (tabela Price): P = V·i / (1 − (1+i)^−n). Sem juros, V/n. */
export function parcelaComJuros(valor: number, n: number, jurosMes: number) {
  if (n < 1) return 0
  const i = jurosMes / 100
  return r2(i <= 0 ? valor / n : (valor * i) / (1 - Math.pow(1 + i, -n)))
}
/** O contrário: os juros ao mês (%) que dão essa parcela. */
export function jurosDaParcelaInformada(valor: number, n: number, parcela: number) {
  if (n < 1 || valor <= 0 || parcela * n <= valor) return 0
  let lo = 0, hi = 1
  for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (parcelaComJuros(valor, n, m * 100) > parcela) hi = m; else lo = m }
  return Math.round(((lo + hi) / 2) * 10000) / 100
}

/** Entradas fixas previstas para o mês que ainda não foram recebidas. */
// ---------- Ciclo financeiro ----------
// O ciclo começa no "dia do ciclo" (normalmente o dia do salário) e vai até a véspera do mesmo dia no mês seguinte.
// Ele é identificado pelo mês em que começa (YYYY-MM). Com dia 1, o ciclo é igual ao mês do calendário.
const ultimoDiaMes = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()
const diaNoMes = (mes: string, dia: number) => `${mes}-${String(Math.min(dia, ultimoDiaMes(mes))).padStart(2, '0')}`
export const diaCiclo = (e: Estado) => e.diaCiclo ?? 1
/** Põe `criadoEm` (agora) nos gastos e entradas que ainda não têm. */
function carimbar(e: Estado): Estado {
  if (e.lancamentos.every((l) => l.criadoEm) && e.rendas.every((r) => r.criadoEm)) return e
  const agora = new Date().toISOString()
  return {
    ...e,
    lancamentos: e.lancamentos.some((l) => !l.criadoEm) ? e.lancamentos.map((l) => (l.criadoEm ? l : { ...l, criadoEm: agora })) : e.lancamentos,
    rendas: e.rendas.some((r) => !r.criadoEm) ? e.rendas.map((r) => (r.criadoEm ? r : { ...r, criadoEm: agora })) : e.rendas,
  }
}
export function periodoCiclo(e: Estado, ciclo: string) {
  const inicio = diaNoMes(ciclo, diaCiclo(e))
  const d = new Date(diaNoMes(somaMes(ciclo, 1), diaCiclo(e)) + 'T12:00:00'); d.setDate(d.getDate() - 1)
  return { inicio, fim: d.toISOString().slice(0, 10) }
}
/** Ciclo em que cai uma data. */
export function cicloDaData(e: Estado, data: string) {
  const mes = mesDe(data)
  return data >= diaNoMes(mes, diaCiclo(e)) ? mes : somaMes(mes, -1)
}
export const cicloAtual = (e: Estado) => cicloDaData(e, hojeISO())
export const dataCurta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
export function nomeCiclo(e: Estado, ciclo: string) {
  const p = periodoCiclo(e, ciclo)
  return `${dataCurta(p.inicio)} a ${dataCurta(p.fim)}`
}

export interface Previsao { tipoId: string; nome: string; dia?: number; previsto?: number; recebido: number; falta: number; completa: boolean }
/** Entradas previstas do ciclo: quanto se espera de cada tipo e quanto já entrou. Previsão nunca conta como dinheiro recebido. */
export function previsoesDoCiclo(e: Estado, ciclo: string): Previsao[] {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const plano = e.planejamentos[ciclo]?.entradas ?? {}
  const recebidoDe = (id: string) => r2(e.rendas.filter((r) => r.tipoId === id && r.data >= inicio && r.data <= fim).reduce((s, r) => s + r.valor, 0))
  // Valor esperado: o do planejamento do ciclo ou, sem ele, o valor previsto do tipo (fixo ou não)
  const esperado = (t: Estado['tiposEntrada'][0]) => plano[t.id] ?? ((t.valorPrevisto ?? 0) > 0 ? t.valorPrevisto : undefined)
  const especial = (id: string) => id === TIPO_TERCEIROS.id || id === TIPO_RESGATE.id
  // Entra na lista: tem valor esperado, é fixo, ou já recebeu algo no ciclo (para o recebido sempre aparecer)
  return e.tiposEntrada
    .filter((t) => !especial(t.id) && ((esperado(t) ?? 0) > 0 || (t.fixa && plano[t.id] !== 0) || recebidoDe(t.id) > 0))
    .map((t) => {
      const previsto = (esperado(t) ?? 0) > 0 ? esperado(t) : undefined
      const recebido = recebidoDe(t.id)
      const falta = previsto ? Math.max(0, r2(previsto - recebido)) : 0
      return { tipoId: t.id, nome: t.nome, dia: t.dia, previsto, recebido, falta, completa: previsto ? recebido >= previsto : recebido > 0 }
    })
}

/** Quanto já foi pago (devo) ou recebido (recebo) de uma pendência. */
export function pagoDaPendencia(e: Estado, id: string) {
  const p = e.pendencias.find((x) => x.id === id)
  if (!p) return 0
  const lista = p.tipo === 'devo' ? e.lancamentos.filter((l) => l.pendenciaId === id) : e.rendas.filter((r) => r.pendenciaId === id)
  return r2(lista.reduce((s, x) => s + x.valor, 0))
}
export const saldoDaPendencia = (e: Estado, id: string) => { const p = e.pendencias.find((x) => x.id === id); return Math.max(0, r2((p?.valor ?? 0) - pagoDaPendencia(e, id) - (p?.perdoado?.valor ?? 0))) }
export const pendenciasAbertas = (e: Estado, tipo: 'devo' | 'recebo') => e.pendencias.filter((p) => p.tipo === tipo && saldoDaPendencia(e, p.id) > 0)

/** Valor de uma conta fixa num ciclo: o que foi planejado para o ciclo ou o valor padrão. */
export const valorContaNoCiclo = (e: Estado, contaId: string, ciclo: string) =>
  e.planejamentos[ciclo]?.contas?.[contaId] ?? e.contas.find((c) => c.id === contaId)?.valor ?? 0

export const mesAnterior = (m: string) => somaMes(m, -1)

// ---------- Contas a pagar do mês (painel e avisos) ----------
/** `aInformar`: conta fixa sem valor fixo cujo valor deste mês ainda não foi informado (fica fora dos totais). */
export interface ItemConta { chave: string; conta: Conta; mesRef: string; valor: number; pago: boolean; vence?: string; lancId?: string; fechadaAnterior?: boolean; aInformar?: boolean /** fatura: total e o que já foi pago antes */; total?: number; antecipado?: number }
/** Conta fixa cadastrada sem valor = o valor muda todo mês e é informado mês a mês. */
export const semValorFixo = (c: Conta) => c.tipo === 'despesa' && !(c.valor > 0)
/** Grava o valor de uma conta só para um ciclo (não muda o valor padrão nem marca o planejamento como feito). Vazio = apaga. */
export function informarValorConta(s: Estado, contaId: string, ciclo: string, v: number | undefined): Estado {
  const p = s.planejamentos[ciclo] ?? { entradas: {}, contas: {}, pendencias: {}, investimentos: {} }
  const contas = { ...p.contas }
  if (v === undefined) delete contas[contaId]; else contas[contaId] = v
  return { ...s, planejamentos: { ...s.planejamentos, [ciclo]: { ...p, contas } } }
}
const diaMes = (mes: string, dia: number) => {
  const ult = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()
  return `${mes}-${String(Math.min(dia, ult)).padStart(2, '0')}`
}
/** Contas fixas e faturas do mês, mais a fatura do mês anterior que ficou sem pagar (cadastrada como "fatura fechada"). */
export function contasDoMes(e: Estado, mes: string): ItemConta[] {
  const lista: ItemConta[] = []
  for (const c of e.contas) {
    // Fatura: vence no dia de vencimento do cartão
    const k = c.tipo === 'fatura' ? e.cartoes.find((x) => x.id === c.cartaoId) : undefined
    const vence = k ? vencimentoDaFatura(mes, k.diaFechamento, k.diaVencimento) : c.diaVencimento ? diaMes(mes, c.diaVencimento) : undefined
    if (c.tipo === 'despesa') {
      const lanc = e.lancamentos.find((l) => l.contaId === c.id && mesDe(l.data) === mes)
      // Parcela de dívida parcelada: some depois de quitada (só fica o mês em que foi paga)
      if (c.pendenciaId && !lanc && e.pendencias.some((p) => p.id === c.pendenciaId) && saldoDaPendencia(e, c.pendenciaId) <= 0) continue
      const valor = lanc?.valor ?? valorContaNoCiclo(e, c.id, cicloDaData(e, vence ?? `${mes}-01`))
      lista.push({ chave: c.id, conta: c, mesRef: mes, valor, pago: !!lanc, vence, lancId: lanc?.id, aInformar: !lanc && semValorFixo(c) && !(valor > 0) })
    } else if (c.cartaoId) {
      // Fatura: o valor é o que falta pagar (tira o antecipado e o que virou parcelamento)
      const f = aPagarDaFatura(e, c.cartaoId, mes)
      lista.push({ chave: c.id, conta: c, mesRef: mes, valor: f.aPagar, pago: c.faturasPagas.includes(mes) || (f.total > 0 && f.aPagar <= 0 && f.antecipado > 0 && faturaFechou(e, c.cartaoId, mes)), vence, total: f.total, antecipado: r2(f.antecipado + f.credito) })
      const ant = somaMes(mes, -1)
      const cartao = e.cartoes.find((k) => k.id === c.cartaoId)
      const temFechada = e.lancamentos.some((l) => l.contaId === c.id && l.cartaoId === c.cartaoId && mesFatura(l.data, cartao?.diaFechamento) === ant)
      if (temFechada && !c.faturasPagas.includes(ant) && aPagarDaFatura(e, c.cartaoId, ant).aPagar > 0) lista.push({ chave: `${c.id}:${ant}`, conta: c, mesRef: ant, valor: aPagarDaFatura(e, c.cartaoId, ant).aPagar, pago: false, vence: vencimentoDaFatura(ant, cartao?.diaFechamento, cartao?.diaVencimento), fechadaAnterior: true })
    }
  }
  return lista.sort((a, b) => (a.vence ?? '9').localeCompare(b.vence ?? '9'))
}
/** Marca uma conta como paga: conta fixa vira um gasto do mês; fatura só fica marcada (as compras já contam). */
export function pagarConta(s: Estado, item: ItemConta): Estado {
  const c = item.conta
  if (c.tipo === 'fatura') return { ...s, contas: s.contas.map((x) => (x.id === c.id ? { ...x, faturasPagas: [...x.faturasPagas, item.mesRef], pagasEm: { ...(x.pagasEm ?? {}), [item.mesRef]: new Date().toISOString() } } : x)) }
  const hoje = hojeISO()
  const data = mesDe(hoje) === item.mesRef ? hoje : item.vence ?? `${item.mesRef}-01`
  // Parcela de dívida parcelada: o gasto também fica ligado à pendência (desconta do saldo devedor)
  const pend = c.pendenciaId && s.pendencias.some((p) => p.id === c.pendenciaId) ? { pendenciaId: c.pendenciaId } : {}
  return { ...s, lancamentos: [...s.lancamentos, { id: uid(), data, valor: item.valor, descricao: c.nome, categoriaId: c.categoriaId ?? s.categorias[0]?.id ?? 'diversos', pagamento: 'pix', contaId: c.id, ...pend }] }
}

// ---------- Situação do cartão hoje (independe do mês aberto na tela) ----------
export interface FaturaHoje { mesRef: string; valor: number; fecha?: string; vence?: string; paga: boolean; antecipado: number; aPagar: number }
/**
 * As faturas que importam hoje num cartão, para qualquer dia de fechamento e vencimento:
 * `aberta` = a que recebe as compras de hoje; `fechadas` = as que já fecharam e ainda não foram pagas (com valor).
 * Fatura do mês M fecha no dia de fechamento de M (compras desse dia já vão para a seguinte) e vence em
 * `vencimentoDaFatura` (no mesmo mês ou no seguinte, quando o vencimento vem antes do fechamento).
 */
/** Uma fatura qualquer de um cartão (pelo mês da fatura), com a situação dela hoje. */
export type EstadoFatura = 'paga' | 'a pagar' | 'atrasada' | 'aberta' | 'prevista'
export function faturaDoCartao(e: Estado, cartaoId: string, mesRef: string, hoje = hojeISO()) {
  const k = e.cartoes.find((x) => x.id === cartaoId)
  const conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const fecha = k?.diaFechamento ? diaMes(mesRef, k.diaFechamento) : diaMes(mesRef, 31)
  const vence = vencimentoDaFatura(mesRef, k?.diaFechamento, k?.diaVencimento)
  const paga = (conta?.faturasPagas ?? []).includes(mesRef)
  const aberta = mesFatura(hoje, k?.diaFechamento)
  const situacao: EstadoFatura = paga ? 'paga' : mesRef === aberta ? 'aberta' : mesRef > aberta ? 'prevista' : vence && vence < hoje ? 'atrasada' : 'a pagar'
  const f = aPagarDaFatura(e, cartaoId, mesRef)
  return { mesRef, valor: f.total, antecipado: r2(f.antecipado + f.credito), financiado: f.financiado, aPagar: f.aPagar, fecha: k?.diaFechamento ? fecha : undefined, vence, paga, situacao }
}

/** Dia local (AAAA-MM-DD) de um momento ISO. */
const diaLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
/**
 * Saldo em conta hoje = último saldo informado + o que entrou − o que saiu fora do cartão − faturas pagas, DEPOIS dele.
 * "Depois" = com data posterior ao dia do saldo OU lançado/pago depois do momento em que o saldo foi informado
 * (pagar uma conta no mesmo dia em que informou o saldo também desconta).
 */
/** Quantos dias para trás o "já estava lançado" do saldo cobre (lançamento mais antigo que isso, feito depois, não mexe no saldo). */
const JANELA_SALDO = 90
const diasAntes = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10) }
/**
 * O que já está lançado no momento em que a pessoa informa o saldo (gastos fora do cartão, entradas e faturas pagas):
 * isso já está no saldo do banco e não conta de novo. Comparar pelo que existe (e não pelo relógio) evita erro
 * quando o relógio do computador e o do servidor não batem.
 */
export function jaNoSaldo(e: Estado, data: string): string[] {
  const ini = diasAntes(data, JANELA_SALDO)
  const ok = (d: string) => d >= ini && d <= data
  return [
    ...e.lancamentos.filter((l) => l.pagamento !== 'cartao' && ok(l.data)).map((l) => `l:${l.id}`),
    ...e.rendas.filter((r) => ok(r.data)).map((r) => `r:${r.id}`),
    ...e.contas.filter((c) => c.tipo === 'fatura').flatMap((c) => c.faturasPagas.map((m) => `f:${c.id}:${m}`)),
    ...e.contas.flatMap((c) => (c.antecipacoes ?? []).filter((a) => ok(a.data)).map((a) => `a:${a.id}`)),
  ]
}
/**
 * Saldo em conta hoje = último saldo informado + o que entrou − o que saiu fora do cartão − faturas pagas, DEPOIS dele.
 * "Depois" = com data posterior ao dia do saldo OU lançado/pago depois que o saldo foi informado (o que não estava em `ja`).
 */
export function saldoEmConta(e: Estado, hoje = hojeISO()) {
  const ref = [...(e.saldoConta ?? [])].filter((s) => s.data <= hoje).sort((a, b) => a.data.localeCompare(b.data) || (a.em ?? '').localeCompare(b.em ?? '')).pop()
  if (!ref) return null
  const ja = ref.ja ? new Set(ref.ja) : null
  const ini = diasAntes(ref.data, JANELA_SALDO)
  // Saldos antigos (sem a lista do que já estava lançado): compara pela hora; sem hora, o começo do dia
  const refEm = ref.em ?? new Date(`${ref.data}T00:00:00`).toISOString()
  const depois = (chave: string, data: string, criado?: string) => data <= hoje && (data > ref.data ||
    (ja ? !ja.has(chave) && data >= ini : !!criado && criado > refEm))
  // Conta paga antes do vencimento: o dinheiro saiu no dia em que foi marcada como paga
  const dataSaida = (l: Estado['lancamentos'][0]) => (l.contaId && l.criadoEm && diaLocal(l.criadoEm) < l.data ? diaLocal(l.criadoEm) : l.data)
  const entrou = e.rendas.filter((r) => depois(`r:${r.id}`, r.data, r.criadoEm)).reduce((s, r) => s + r.valor, 0)
  const saiu = e.lancamentos.filter((l) => l.pagamento !== 'cartao' && depois(`l:${l.id}`, dataSaida(l), l.criadoEm)).reduce((s, l) => s + l.valor, 0)
  let faturas = 0
  for (const c of e.contas) if (c.tipo === 'fatura' && c.cartaoId) {
    const k = e.cartoes.find((x) => x.id === c.cartaoId)
    for (const m of c.faturasPagas) {
      // Dia do pagamento: o registrado ao marcar como paga; sem registro, o vencimento
      const pago = c.pagasEm?.[m]
      const dia = pago ? (pago.length > 10 ? diaLocal(pago) : pago) : vencimentoDaFatura(m, k?.diaFechamento, k?.diaVencimento)
      // Sai do banco o que faltava pagar (o antecipado saiu no dia da antecipação; o parcelado sai nas próximas faturas)
      if (dia && depois(`f:${c.id}:${m}`, dia, pago && pago.length > 10 ? pago : undefined)) faturas += aPagarDaFatura(e, c.cartaoId, m).aPagar
    }
    for (const a of c.antecipacoes ?? []) if (depois(`a:${a.id}`, a.data)) faturas += a.valor
  }
  return { valor: r2(ref.valor + entrou - saiu - faturas), ref, entrou: r2(entrou), saiu: r2(saiu + faturas) }
}

export function situacaoCartao(e: Estado, cartaoId: string, hoje = hojeISO()) {
  const k = e.cartoes.find((x) => x.id === cartaoId)
  const conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const pagas = conta?.faturasPagas ?? []
  // Sem dia de fechamento cadastrado, a fatura é a do mês do calendário (como na planilha) e não há data de fechamento
  const fechaEm = (m: string) => k?.diaFechamento ? diaMes(m, k.diaFechamento) : undefined
  const info = (m: string): FaturaHoje => { const f = aPagarDaFatura(e, cartaoId, m); return { mesRef: m, valor: f.total, fecha: fechaEm(m), vence: vencimentoDaFatura(m, k?.diaFechamento, k?.diaVencimento), paga: pagas.includes(m), antecipado: r2(f.antecipado + f.credito), aPagar: f.aPagar } }
  const mAberta = mesFatura(hoje, k?.diaFechamento)
  const aberta = info(mAberta)
  const ini = inicioUso(e)
  const fechadas = [somaMes(mAberta, -3), somaMes(mAberta, -2), somaMes(mAberta, -1)].map(info).filter((f) => f.valor > 0 && f.aPagar > 0 && !f.paga && !(ini && f.vence && f.vence < ini))
  // Para pagar pelo mesmo caminho das contas ("Paguei" marca a fatura como paga)
  const item = (f: FaturaHoje): ItemConta | undefined => conta ? { chave: `${conta.id}:${f.mesRef}`, conta, mesRef: f.mesRef, valor: f.aPagar, pago: f.paga, vence: f.vence, total: f.valor, antecipado: f.antecipado } : undefined
  return { aberta, fechadas, item, semFechamento: !k?.diaFechamento }
}

// ---------- Investimentos ----------
export const aportesDe = (e: Estado, id: string) => e.lancamentos.filter((l) => l.investimentoId === id)
export const resgatesDe = (e: Estado, id: string) => e.rendas.filter((r) => r.investimentoId === id)
/** Saldo de hoje = saldo inicial + aportes − resgates + ajustes de rendimento (cada "Atualizar saldo" guarda a diferença). */
function contasInvestimento(e: Estado, id: string) {
  const inv = e.investimentos.find((i) => i.id === id)
  if (!inv || !inv.saldos.length) return { saldo: 0, rendimento: 0 }
  const ini = inv.saldos[0]
  const hoje = hojeISO()
  const dentro = (d: string) => d >= ini.data && d <= hoje
  const ap = aportesDe(e, id).filter((l) => dentro(l.data)).reduce((s, l) => s + l.valor, 0)
  const rs = resgatesDe(e, id).filter((r) => dentro(r.data)).reduce((s, r) => s + r.valor, 0)
  const rendimento = inv.saldos.slice(1).reduce((s, x) => s + (x.ajuste ?? 0), 0)
  return { saldo: Math.round((ini.valor + ap - rs + rendimento) * 100) / 100, rendimento: Math.round(rendimento * 100) / 100 }
}
export const saldoInvestimento = (e: Estado, id: string) => contasInvestimento(e, id).saldo
/** Taxa ao ano (fração, ex.: 0,1415) de um investimento; null = sem estimativa (variável ou falta a taxa de referência). */
export function taxaAnual(e: Estado, inv: Investimento): number | null {
  const r = inv.rendimento, cdi = (e.taxas?.cdi ?? NaN) / 100, ipca = (e.taxas?.ipca ?? NaN) / 100
  if (!r || r.tipo === 'variavel') return null
  let t: number
  // % do CDI vale sobre a taxa de cada dia útil: (1 + CDI diário × %)^252
  if (r.tipo === 'cdi') t = Math.pow(1 + (Math.pow(1 + cdi, 1 / 252) - 1) * ((r.taxa ?? 100) / 100), 252) - 1
  else if (r.tipo === 'pre') t = (r.taxa ?? NaN) / 100
  else if (r.tipo === 'ipca') t = (1 + ipca) * (1 + (r.taxa ?? 0) / 100) - 1
  else t = cdi > 0.085 ? Math.pow(1.005, 12) - 1 : 0.7 * cdi // poupança: 0,5% ao mês (Selic acima de 8,5%) ou 70% da taxa básica
  return Number.isFinite(t) ? t : null
}
/** Dias úteis (seg a sex) depois de `de` até `ate`, inclusive. Feriados não entram: é uma estimativa. */
export function diasUteis(de: string, ate: string) {
  let n = 0
  const d = new Date(de + 'T12:00:00'), fim = new Date(ate + 'T12:00:00')
  d.setDate(d.getDate() + 1)
  for (; d <= fim; d.setDate(d.getDate() + 1)) { const w = d.getDay(); if (w !== 0 && w !== 6) n++ }
  return n
}
/** Saldo bruto estimado para hoje: parte do último saldo conferido e faz render, dia útil a dia útil, ele e os aportes/resgates feitos depois.
 *  `conferido` é o saldo sem o rendimento estimado; `estimado` é null quando não dá para estimar. */
export function estimativaInvestimento(e: Estado, id: string) {
  const inv = e.investimentos.find((i) => i.id === id)
  const conferido = saldoInvestimento(e, id)
  const base = inv?.saldos[inv.saldos.length - 1]
  const t = inv ? taxaAnual(e, inv) : null
  if (!inv || !base || t === null) return { conferido, estimado: null as number | null, rendeu: 0, desde: base?.data }
  const hoje = hojeISO()
  const cresce = (data: string) => Math.pow(1 + t, diasUteis(data, hoje) / 252)
  // Ponto de partida = saldo calculado no dia do último saldo (inclui aportes e resgates desse mesmo dia),
  // igual ao que contasInvestimento usa. Assim um aporte no dia do saldo inicial não vira "perda".
  const ini = inv.saldos[0]
  const ate = (d: string) => d >= ini.data && d <= base.data
  const noDia = ini.valor
    + aportesDe(e, id).filter((l) => ate(l.data)).reduce((s, l) => s + l.valor, 0)
    - resgatesDe(e, id).filter((r) => ate(r.data)).reduce((s, r) => s + r.valor, 0)
    + inv.saldos.slice(1).reduce((s, x) => s + (x.ajuste ?? 0), 0)
  let est = noDia * cresce(base.data)
  for (const l of aportesDe(e, id)) if (l.data > base.data && l.data <= hoje) est += l.valor * cresce(l.data)
  for (const r of resgatesDe(e, id)) if (r.data > base.data && r.data <= hoje) est -= r.valor * cresce(r.data)
  const estimado = Math.round(est * 100) / 100
  return { conferido, estimado, rendeu: Math.round((estimado - conferido) * 100) / 100, desde: base.data }
}
// ---------- Rotina e metas (Planos) ----------
const isoDe = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const somaDiasISO = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDe(d) }
/** Último dia útil (seg a sex) de um mês AAAA-MM. Feriados não entram. */
export function ultimoDiaUtil(mes: string) {
  const d = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0, 12)
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() - 1)
  return isoDe(d)
}
/** Próxima data de uma tarefa que se repete. `concluidoEm` vale para "X dias depois de concluir". */
export function proximaData(data: string, r: Repeticao, opt: { repDias?: number[]; repIntervalo?: number; concluidoEm?: string } = {}) {
  const d = new Date(data + 'T12:00:00'), dia = d.getDate()
  if (r === 'diaria') d.setDate(dia + 1)
  else if (r === 'semanal') d.setDate(dia + 7)
  else if (r === 'quinzenal') d.setDate(dia + 14)
  else if (r === 'dias') {
    const dias = opt.repDias?.length ? opt.repDias : [d.getDay()]
    do d.setDate(d.getDate() + 1); while (!dias.includes(d.getDay()))
  } else if (r === 'ultimo-util') {
    const prox = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12)
    return ultimoDiaUtil(isoDe(prox).slice(0, 7))
  } else if (r === 'apos') return somaDiasISO(opt.concluidoEm ?? data, Math.max(1, opt.repIntervalo ?? 30))
  else {
    const n = r === 'meses' ? Math.max(1, opt.repIntervalo ?? 2) : r === 'mensal' ? 1 : r === 'trimestral' ? 3 : r === 'semestral' ? 6 : 12
    d.setDate(1); d.setMonth(d.getMonth() + n)
    d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())) // dia 31 em mês de 30 dias vira 30
  }
  return isoDe(d)
}
/** Marca a tarefa como feita (ou desfaz). Se ela se repete, cria a próxima (uma vez só). */
export function concluirTarefa(s: Estado, id: string): Estado {
  const p = s.planos.find((x) => x.id === id)
  if (!p) return s
  if (p.feito) return { ...s, planos: s.planos.map((x) => (x.id === id ? { ...x, feito: false, feitoEm: undefined } : x)) }
  const planos = s.planos.map((x) => (x.id === id ? { ...x, feito: true, feitoEm: hojeISO() } : x))
  if (p.repete && p.data) {
    const serie = p.serie ?? p.id
    const data = proximaData(p.data, p.repete, { repDias: p.repDias, repIntervalo: p.repIntervalo, concluidoEm: hojeISO() })
    // Se a próxima já existe (feito e desfeito), não duplica. A nova começa com o checklist desmarcado e sem anexo.
    if (!s.planos.some((x) => (x.serie ?? x.id) === serie && x.data === data))
      planos.push({ ...p, id: uid(), data, serie, feito: false, feitoEm: undefined, lancamentoId: undefined, fotoId: undefined, criadoEm: hojeISO(), checklist: p.checklist?.map((c) => ({ ...c, feito: false })) })
  }
  return { ...s, planos }
}
/** Adia a tarefa para amanhã, para a próxima segunda ou para o dia 1º do mês que vem. */
export function adiarTarefa(s: Estado, id: string, quando: 'amanha' | 'semana' | 'mes'): Estado {
  const hoje = hojeISO(), d = new Date(hoje + 'T12:00:00')
  const data = quando === 'amanha' ? somaDiasISO(hoje, 1) : quando === 'semana' ? somaDiasISO(hoje, ((8 - d.getDay()) % 7) || 7) : `${isoDe(new Date(d.getFullYear(), d.getMonth() + 1, 1, 12))}`
  return { ...s, planos: s.planos.map((x) => (x.id === id ? { ...x, prazo: 'data', data } : x)) }
}
/** Hábito: marca (ou desmarca) que foi feito naquele dia. */
export function registrarHabito(s: Estado, id: string, dia = hojeISO()): Estado {
  return { ...s, planos: s.planos.map((x) => {
    if (x.id !== id || !x.habito) return x
    const r = x.habito.registros.includes(dia) ? x.habito.registros.filter((d) => d !== dia) : [...x.habito.registros, dia]
    return { ...x, habito: { ...x.habito, registros: r.sort() } }
  }) }
}
/** Segunda-feira (AAAA-MM-DD) da semana de uma data. */
export const inicioSemana = (iso: string) => { const d = new Date(iso + 'T12:00:00'); return somaDiasISO(iso, -((d.getDay() + 6) % 7)) }
/** Quantas vezes o hábito foi feito na semana da data (segunda a domingo). */
export function feitosNaSemana(p: Plano, iso = hojeISO()) {
  const ini = inicioSemana(iso), fim = somaDiasISO(ini, 6)
  return (p.habito?.registros ?? []).filter((d) => d >= ini && d <= fim).length
}
/** Semanas seguidas em que o hábito bateu a meta (a semana atual conta só se já bateu). */
export function semanasSeguidas(p: Plano, iso = hojeISO()) {
  if (!p.habito) return 0
  let n = 0, ini = inicioSemana(iso)
  if (feitosNaSemana(p, ini) >= p.habito.vezes) n++
  for (let k = 0; k < 104; k++) {
    ini = somaDiasISO(ini, -7)
    if (p.pausadoAte && ini <= p.pausadoAte && somaDiasISO(ini, 6) >= (p.criadoEm ?? ini)) continue // semana pausada não quebra
    if (feitosNaSemana(p, ini) >= p.habito.vezes) n++; else break
  }
  return n
}
/** Quantas vezes seguidas a tarefa repetida foi feita (da mais recente para trás). */
export function sequencia(e: Estado, serie: string) {
  // Da mais recente para trás: conta as feitas; uma que ainda não chegou (e não foi feita) não quebra a sequência
  const hoje = hojeISO()
  const xs = e.planos.filter((x) => (x.serie ?? x.id) === serie && x.data).sort((a, b) => b.data!.localeCompare(a.data!))
  let n = 0
  for (const x of xs) {
    if (x.feito) n++
    else if (x.data! < hoje && !(x.pausadoAte && x.data! <= x.pausadoAte)) break
  }
  return n
}
/** Guardado de uma meta: o saldo do investimento ligado, ou o valor informado à mão. */
export function guardadoMeta(e: Estado, d: Desejo) {
  return d.investimentoId && e.investimentos.some((i) => i.id === d.investimentoId) ? saldoAtualInvestimento(e, d.investimentoId) : d.guardado
}
/** Meses até a data desejada (contando o atual) e quanto guardar por mês para chegar lá. */
export function porMesMeta(e: Estado, d: Desejo): number | undefined {
  if (!d.dataAlvo || d.comprado) return undefined
  const hoje = mesDe(hojeISO())
  const meses = Math.max(1, (Number(d.dataAlvo.slice(0, 4)) - Number(hoje.slice(0, 4))) * 12 + Number(d.dataAlvo.slice(5, 7)) - Number(hoje.slice(5, 7)) + 1)
  const pr = progressoMeta(e, d)
  if (pr.unidade !== 'reais' || pr.menorMelhor) return undefined
  const falta = Math.max(0, pr.alvo - pr.atual)
  return falta ? Math.round((falta / meses) * 100) / 100 : 0
}

/** Saldo para mostrar: o estimado (quando dá para estimar) ou o conferido. */
export const saldoAtualInvestimento = (e: Estado, id: string) => { const x = estimativaInvestimento(e, id); return x.estimado ?? x.conferido }
/** Quanto saiu do seu bolso (saldo inicial + aportes − resgates) e quanto rendeu além disso. */
export function rendimentoInvestimento(e: Estado, id: string) {
  const { saldo, rendimento } = contasInvestimento(e, id)
  return { investido: Math.round((saldo - rendimento) * 100) / 100, rendimento }
}

// ---------- Metas de vários tipos ----------
/** Parcelas de cartão que ainda vão cair (das faturas depois do mês de hoje). */
export function parcelasRestantes(e: Estado, hoje = hojeISO()) {
  let total = 0, ultimo = ''
  for (let i = 1; i <= 36; i++) {
    const m = somaMes(mesDe(hoje), i)
    const v = itensDoMes(e, m).filter((x) => x.origem === 'parcela').reduce((s, x) => s + x.valor, 0)
    if (v > 0) { total += v; ultimo = m }
  }
  return { total: r2(total), ultimo }
}
/** Média de despesas por mês (meses anteriores com dados). */
export function despesaMediaMensal(e: Estado, mes = mesDe(hojeISO())) {
  const { media } = mediaPorCategoria(e, mes)
  return r2(Object.values(media).reduce((s, v) => s + v, 0))
}
/** Quanto foi guardado (aportes − resgates) num período: meses de `de` até `ate` (AAAA-MM). */
export function guardadoNoPeriodo(e: Estado, de: string, ate: string) {
  const dentro = (d: string) => mesDe(d) >= de && mesDe(d) <= ate
  const ap = e.lancamentos.filter((l) => l.investimentoId && dentro(l.data)).reduce((s, l) => s + l.valor, 0)
  const rs = e.rendas.filter((r) => r.investimentoId && dentro(r.data)).reduce((s, r) => s + r.valor, 0)
  return r2(ap - rs)
}
/** Progresso de qualquer meta. `menorMelhor`: a meta é ficar abaixo do alvo (gastar menos). */
export interface Progresso { atual: number; alvo: number; unidade: 'reais' | 'pct'; menorMelhor?: boolean; detalhe: string; concluida: boolean; aoMes?: boolean }
export function progressoMeta(e: Estado, d: Desejo, hoje = hojeISO()): Progresso {
  const mes = mesDe(hoje)
  const reais = (atual: number, alvo: number, detalhe: string): Progresso => ({ atual: r2(atual), alvo: r2(alvo), unidade: 'reais', detalhe, concluida: alvo > 0 && atual >= alvo - 0.005 })
  switch (d.tipo) {
    case 'divida':
    case 'receber': {
      const p = e.pendencias.find((x) => x.id === d.refId)
      if (!p) return reais(0, d.preco, 'A pendência ligada foi apagada')
      const falta = saldoDaPendencia(e, p.id)
      return reais(p.valor - falta, p.valor, d.tipo === 'divida' ? `Pagamentos registrados em Pendências${falta ? '' : ' · quitada'}` : `Recebimentos registrados em Pendências${falta ? '' : ' · tudo recebido'}`)
    }
    case 'parcelamentos': {
      const { total, ultimo } = parcelasRestantes(e, hoje)
      return reais(Math.max(0, d.preco - total), d.preco, total ? `Ainda faltam ${fmt(total)} em parcelas${ultimo ? ` (a última na fatura de ${nomeMesCurto(ultimo)})` : ''}` : 'Nenhuma parcela pela frente')
    }
    case 'reserva': {
      const meses = d.pct ?? 6, media = despesaMediaMensal(e, mes)
      const alvo = media > 0 ? media * meses : d.preco
      return reais(guardadoMeta(e, d), alvo, `${meses} meses das suas despesas${media > 0 ? ` (média ${fmt(media)}/mês)` : ''}`)
    }
    case 'reduzir': {
      const { media } = mediaPorCategoria(e, mes)
      const m = media[d.refId ?? ''] ?? 0
      const alvo = m * (1 - (d.pct ?? 10) / 100)
      const atual = porCategoria(itensDoMes(e, mes))[d.refId ?? ''] ?? 0
      return { atual: r2(atual), alvo: r2(alvo), unidade: 'reais', menorMelhor: true, aoMes: true, concluida: false,
        detalhe: m ? `Até ${fmt(alvo)} neste mês (média ${fmt(m)}, ${d.pct ?? 10}% a menos)` : 'Ainda sem média: precisa de um mês com gastos nessa categoria' }
    }
    case 'poupanca': {
      const renda = rendasDoMes(e, mes).filter((r) => !r.investimentoId).reduce((s, r) => s + r.valor, 0)
      const guard = guardadoNoPeriodo(e, mes, mes)
      const pct = renda > 0 ? (guard / renda) * 100 : 0
      return { atual: Math.round(pct * 10) / 10, alvo: d.pct ?? 10, unidade: 'pct', aoMes: true, concluida: false,
        detalhe: renda > 0 ? `${fmt(guard)} guardados de ${fmt(renda)} recebidos neste mês` : 'Nenhuma entrada registrada neste mês' }
    }
    case 'anual': {
      const ano = d.ano ?? hoje.slice(0, 4)
      const g = guardadoNoPeriodo(e, `${ano}-01`, `${ano}-12`)
      return reais(g, d.preco, `Aportes menos resgates em ${ano}`)
    }
    default: // compra, investimento e juntar dinheiro
      return reais(guardadoMeta(e, d), d.preco, '')
  }
}
const nomeMesCurto = (m: string) => `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`
/** Meses até juntar o que falta guardando `porMes` (para o simulador). */
export function mesesParaMeta(falta: number, porMes: number) { return porMes > 0 ? Math.ceil(falta / porMes) : Infinity }
/** Resumo curto de uma meta para listas (painel, conferência): texto e % da barra. */
export function resumoMeta(e: Estado, d: Desejo) {
  const p = progressoMeta(e, d)
  const pct = p.alvo > 0 ? Math.min(100, (p.atual / p.alvo) * 100) : 0
  const pc = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')}%`
  const texto = p.unidade === 'pct' ? `${pc(p.atual)} da renda guardada de ${pc(p.alvo)} neste mês`
    : p.menorMelhor ? `${fmt(p.atual)} gastos de até ${fmt(p.alvo)} neste mês`
    : `${fmt(p.atual)} de ${fmt(p.alvo)}`
  return { pct, texto, estourou: !!p.menorMelhor && p.atual > p.alvo && p.alvo > 0 }
}
