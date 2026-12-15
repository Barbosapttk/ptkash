import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Conta, Estado, Investimento, ItemDespesa, Lancamento } from './types'
import { TIPO_RESGATE, TIPO_TERCEIROS, estadoBase, estadoInicial, migrar } from './seed'
import { hojeISO, mesDe, mesFatura, somaMes, uid, vencimentoDaFatura } from './util'
import { get, set, del } from 'idb-keyval'
import { baixarFoto, carregar, enviarFoto, removerFoto, sincronizar, supabase } from './db'

// Sem login, os dados ficam salvos neste computador (IndexedDB do navegador).
const CHAVE_LOCAL = 'ptkash:estado:v1'

export type Pagina = 'inicio' | 'lancamentos' | 'cartoes' | 'contas' | 'receber' | 'pendencias' | 'investimentos' | 'planos' | 'resumo' | 'ajustes'
export interface Rascunho { valor?: string; descricao?: string; categoriaId?: string; pendenciaId?: string; pag?: string; investimentoId?: string; desejoId?: string }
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
    const refazer = () => { if (hojeISO() !== dia) { dia = hojeISO(); setEstado({ ...atual.current }) } }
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

/** Mês da fatura em que cai a parcela i (0 = primeira) de uma compra. */
export function mesDaParcela(e: Estado, l: Lancamento, i: number) {
  const c = e.cartoes.find((x) => x.id === l.cartaoId)
  return somaMes(mesFatura(l.data, c?.diaFechamento), i)
}

export function itensDoMes(e: Estado, mes: string): ItemDespesa[] {
  const out: ItemDespesa[] = []
  for (const l of e.lancamentos) {
    if (l.pagamento !== 'cartao') {
      if (mesDe(l.data) === mes) out.push({ chave: l.id, data: l.data, descricao: l.descricao, categoriaId: l.categoriaId, valor: l.valor, origem: 'direto', lancamentoId: l.id, fotoId: l.fotoId })
      continue
    }
    const n = Math.max(1, l.parcelas ?? 1)
    const primeiro = mesDaParcela(e, l, 0)
    const i = diffMeses(primeiro, mes)
    if (i >= 0 && i < n) out.push({ chave: `${l.id}#${i}`, data: l.data, descricao: l.descricao, categoriaId: l.categoriaId, valor: valorParcela(l.valor, n, i), origem: n > 1 ? 'parcela' : 'direto', cartaoId: l.cartaoId, parcela: i + 1, parcelas: n, lancamentoId: l.id, fotoId: l.fotoId })
  }
  for (const rc of e.recorrentes) {
    if (rc.inicio <= mes && (!rc.fim || rc.fim >= mes)) out.push({ chave: `rec-${rc.id}-${mes}`, data: `${mes}-01`, descricao: rc.descricao, categoriaId: rc.categoriaId, valor: rc.valor, origem: 'recorrente', cartaoId: rc.cartaoId, recorrenteId: rc.id })
  }
  return out
}
export function diffMeses(de: string, ate: string) {
  const [a1, m1] = de.split('-').map(Number), [a2, m2] = ate.split('-').map(Number)
  return (a2 - a1) * 12 + (m2 - m1)
}

export function rendasDoMes(e: Estado, mes: string) {
  return e.rendas.filter((r) => mesDe(r.data) === mes)
}
export function faturaDoMes(e: Estado, cartaoId: string, mes: string) {
  return itensDoMes(e, mes).filter((x) => x.cartaoId === cartaoId)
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
  for (const l of e.lancamentos) if (!l.anterior) todos.add(l.pagamento === 'cartao' ? mesDaParcela(e, l, 0) : mesDe(l.data))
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
  let usado = 0
  for (const l of e.lancamentos) {
    if (l.pagamento !== 'cartao' || l.cartaoId !== cartaoId) continue
    const n = Math.max(1, l.parcelas ?? 1)
    for (let i = 0; i < n; i++) {
      const m = mesDaParcela(e, l, i)
      // Faturas deste mês em diante e a do mês anterior se ainda não foi paga (atrasada ou vencendo)
      if ((m >= mesAtual || m === anterior) && !pagas.has(m) && !antiga(m)) usado += valorParcela(l.valor, n, i)
    }
  }
  if (!pagas.has(mesAtual)) usado += soma(e.recorrentes.filter((r) => r.cartaoId === cartaoId && r.inicio <= mesAtual && (!r.fim || r.fim >= mesAtual)))
  return r2(usado)
}

/** Compras parceladas que ainda têm parcelas a partir de `mes`. */
export function parcelamentosAtivos(e: Estado, cartaoId: string, mes: string) {
  return e.lancamentos.filter((l) => l.pagamento === 'cartao' && l.cartaoId === cartaoId && (l.parcelas ?? 1) > 1).map((l) => {
    const n = l.parcelas!
    const atual = diffMeses(mesDaParcela(e, l, 0), mes) + 1
    return { l, n, atual, valorParcela: valorParcela(l.valor, n, 0), restante: r2(l.valor - soma(Array.from({ length: Math.min(Math.max(atual - 1, 0), n) }, (_, i) => ({ valor: valorParcela(l.valor, n, i) })))), ultimoMes: mesDaParcela(e, l, n - 1) }
  }).filter((x) => x.atual <= x.n)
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
export const saldoDaPendencia = (e: Estado, id: string) => Math.max(0, r2((e.pendencias.find((x) => x.id === id)?.valor ?? 0) - pagoDaPendencia(e, id)))
export const pendenciasAbertas = (e: Estado, tipo: 'devo' | 'recebo') => e.pendencias.filter((p) => p.tipo === tipo && saldoDaPendencia(e, p.id) > 0)

/** Valor de uma conta fixa num ciclo: o que foi planejado para o ciclo ou o valor padrão. */
export const valorContaNoCiclo = (e: Estado, contaId: string, ciclo: string) =>
  e.planejamentos[ciclo]?.contas?.[contaId] ?? e.contas.find((c) => c.id === contaId)?.valor ?? 0

export const mesAnterior = (m: string) => somaMes(m, -1)

// ---------- Contas a pagar do mês (painel e avisos) ----------
/** `aInformar`: conta fixa sem valor fixo cujo valor deste mês ainda não foi informado (fica fora dos totais). */
export interface ItemConta { chave: string; conta: Conta; mesRef: string; valor: number; pago: boolean; vence?: string; lancId?: string; fechadaAnterior?: boolean; aInformar?: boolean }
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
      const valor = lanc?.valor ?? valorContaNoCiclo(e, c.id, cicloDaData(e, vence ?? `${mes}-01`))
      lista.push({ chave: c.id, conta: c, mesRef: mes, valor, pago: !!lanc, vence, lancId: lanc?.id, aInformar: !lanc && semValorFixo(c) && !(valor > 0) })
    } else if (c.cartaoId) {
      lista.push({ chave: c.id, conta: c, mesRef: mes, valor: soma(faturaDoMes(e, c.cartaoId, mes)), pago: c.faturasPagas.includes(mes), vence })
      const ant = somaMes(mes, -1)
      const cartao = e.cartoes.find((k) => k.id === c.cartaoId)
      const temFechada = e.lancamentos.some((l) => l.contaId === c.id && l.cartaoId === c.cartaoId && mesFatura(l.data, cartao?.diaFechamento) === ant)
      if (temFechada && !c.faturasPagas.includes(ant)) lista.push({ chave: `${c.id}:${ant}`, conta: c, mesRef: ant, valor: soma(faturaDoMes(e, c.cartaoId, ant)), pago: false, vence: vencimentoDaFatura(ant, cartao?.diaFechamento, cartao?.diaVencimento), fechadaAnterior: true })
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
  return { ...s, lancamentos: [...s.lancamentos, { id: uid(), data, valor: item.valor, descricao: c.nome, categoriaId: c.categoriaId ?? s.categorias[0]?.id ?? 'diversos', pagamento: 'pix', contaId: c.id }] }
}

// ---------- Situação do cartão hoje (independe do mês aberto na tela) ----------
export interface FaturaHoje { mesRef: string; valor: number; fecha?: string; vence?: string; paga: boolean }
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
  return { mesRef, valor: soma(faturaDoMes(e, cartaoId, mesRef)), fecha: k?.diaFechamento ? fecha : undefined, vence, paga, situacao }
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
      if (dia && depois(`f:${c.id}:${m}`, dia, pago && pago.length > 10 ? pago : undefined)) faturas += soma(faturaDoMes(e, c.cartaoId, m))
    }
  }
  return { valor: r2(ref.valor + entrou - saiu - faturas), ref, entrou: r2(entrou), saiu: r2(saiu + faturas) }
}

export function situacaoCartao(e: Estado, cartaoId: string, hoje = hojeISO()) {
  const k = e.cartoes.find((x) => x.id === cartaoId)
  const conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const pagas = conta?.faturasPagas ?? []
  // Sem dia de fechamento cadastrado, a fatura é a do mês do calendário (como na planilha) e não há data de fechamento
  const fechaEm = (m: string) => k?.diaFechamento ? diaMes(m, k.diaFechamento) : undefined
  const info = (m: string): FaturaHoje => ({ mesRef: m, valor: soma(faturaDoMes(e, cartaoId, m)), fecha: fechaEm(m), vence: vencimentoDaFatura(m, k?.diaFechamento, k?.diaVencimento), paga: pagas.includes(m) })
  const mAberta = mesFatura(hoje, k?.diaFechamento)
  const aberta = info(mAberta)
  const ini = inicioUso(e)
  const fechadas = [somaMes(mAberta, -3), somaMes(mAberta, -2), somaMes(mAberta, -1)].map(info).filter((f) => f.valor > 0 && !f.paga && !(ini && f.vence && f.vence < ini))
  // Para pagar pelo mesmo caminho das contas ("Paguei" marca a fatura como paga)
  const item = (f: FaturaHoje): ItemConta | undefined => conta ? { chave: `${conta.id}:${f.mesRef}`, conta, mesRef: f.mesRef, valor: f.valor, pago: f.paga, vence: f.vence } : undefined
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
  let est = base.valor * cresce(base.data)
  for (const l of aportesDe(e, id)) if (l.data > base.data && l.data <= hoje) est += l.valor * cresce(l.data)
  for (const r of resgatesDe(e, id)) if (r.data > base.data && r.data <= hoje) est -= r.valor * cresce(r.data)
  const estimado = Math.round(est * 100) / 100
  return { conferido, estimado, rendeu: Math.round((estimado - conferido) * 100) / 100, desde: base.data }
}
/** Saldo para mostrar: o estimado (quando dá para estimar) ou o conferido. */
export const saldoAtualInvestimento = (e: Estado, id: string) => { const x = estimativaInvestimento(e, id); return x.estimado ?? x.conferido }
/** Quanto saiu do seu bolso (saldo inicial + aportes − resgates) e quanto rendeu além disso. */
export function rendimentoInvestimento(e: Estado, id: string) {
  const { saldo, rendimento } = contasInvestimento(e, id)
  return { investido: Math.round((saldo - rendimento) * 100) / 100, rendimento }
}
