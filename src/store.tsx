import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Estado, Lancamento } from './types'
import { estadoBase, estadoInicial } from './seed'
import { hojeISO, mesDe, mesFatura, somaMes } from './util'
import { baixarFoto, carregar, enviarFoto, removerFoto, sincronizar, supabase } from './db'

export type Pagina = 'inicio' | 'lancamentos' | 'cartoes' | 'contas' | 'planos' | 'ajustes'
export interface Rascunho { valor?: string; descricao?: string; categoriaId?: string }
export type StatusNuvem = 'salvo' | 'salvando' | 'erro'

interface Ctx {
  estado: Estado
  pronto: boolean
  erroCarga: string
  nuvem: StatusNuvem
  email: string
  sair: () => void
  atualizar: (fn: (e: Estado) => Estado) => void
  substituir: (e: Estado) => void
  restaurarTeste: () => void
  mes: string
  setMes: (m: string) => void
  pagina: Pagina
  irPara: (p: Pagina) => void
  rascunho: Rascunho | null
  setRascunho: (r: Rascunho | null) => void
  salvarFoto: (id: string, b: Blob) => Promise<void>
  lerFoto: (id: string) => Promise<Blob | undefined>
  apagarFoto: (id: string) => Promise<void>
}
const C = createContext<Ctx | null>(null)

function mesComDados(e: Estado) {
  const meses = [...e.lancamentos.map((l) => mesDe(l.data)), ...e.rendas.map((r) => mesDe(r.data))].sort()
  const hoje = mesDe(hojeISO())
  return meses.length && meses[meses.length - 1] < hoje ? meses[meses.length - 1] : hoje
}

export function StoreProvider({ session, children }: { session: Session; children: ReactNode }) {
  const uid = session.user.id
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

  const aplicar = useCallback((proximo: Estado) => {
    const anterior = atual.current
    atual.current = proximo
    setEstado(proximo)
    pendentes.current++
    setNuvem('salvando')
    fila.current = fila.current
      .then(() => sincronizar(anterior, proximo, uid))
      .then(() => { if (--pendentes.current === 0) setNuvem('salvo') })
      .catch((err) => { pendentes.current--; console.error(err); setNuvem('erro') })
  }, [uid])

  useEffect(() => {
    let vivo = true
    carregar()
      .then((e) => {
        if (!vivo) return
        atual.current = e
        setEstado(e)
        setMes(mesComDados(e))
        setPronto(true)
        // Primeiro acesso: cria categorias, cartões e contas fixas padrão.
        if (e.categorias.length === 0) aplicar({ ...estadoBase(), lancamentos: e.lancamentos, rendas: e.rendas })
      })
      .catch((err) => vivo && setErroCarga(err instanceof Error ? err.message : String(err)))
    return () => { vivo = false }
  }, [aplicar])

  const atualizar = useCallback((fn: (e: Estado) => Estado) => aplicar(fn(atual.current)), [aplicar])
  const substituir = useCallback((e: Estado) => { aplicar(e); setMes(mesComDados(e)) }, [aplicar])
  const restaurarTeste = useCallback(() => { const e = estadoInicial(); aplicar(e); setMes(mesComDados(e)) }, [aplicar])
  const sair = useCallback(() => { supabase.auth.signOut() }, [])

  const salvarFoto = useCallback((id: string, b: Blob) => enviarFoto(uid, id, b), [uid])
  const lerFoto = useCallback((id: string) => baixarFoto(uid, id), [uid])
  const apagarFoto = useCallback((id: string) => removerFoto(uid, id), [uid])

  // Avisa antes de fechar a aba se ainda há algo sendo salvo.
  useEffect(() => {
    const h = (ev: BeforeUnloadEvent) => { if (pendentes.current > 0) ev.preventDefault() }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [])

  const v = useMemo<Ctx>(() => ({
    estado, pronto, erroCarga, nuvem, email: session.user.email ?? '', sair, atualizar, substituir, restaurarTeste,
    mes, setMes, pagina, irPara, rascunho, setRascunho, salvarFoto, lerFoto, apagarFoto,
  }), [estado, pronto, erroCarga, nuvem, session.user.email, sair, atualizar, substituir, restaurarTeste, mes, pagina, rascunho, salvarFoto, lerFoto, apagarFoto])
  return <C.Provider value={v}>{children}</C.Provider>
}

export function useStore() {
  const c = useContext(C)
  if (!c) throw new Error('useStore fora do StoreProvider')
  return c
}

// ---------- Cálculos derivados ----------

export function gastosDoMes(e: Estado, mes: string) {
  return e.lancamentos.filter((l) => mesDe(l.data) === mes)
}
export function rendasDoMes(e: Estado, mes: string) {
  return e.rendas.filter((r) => mesDe(r.data) === mes)
}
export const soma = (xs: { valor: number }[]) => Math.round(xs.reduce((s, x) => s + x.valor, 0) * 100) / 100

/** Orçamento do mês; se o mês não tiver, usa o último mês anterior que tiver. */
export function orcamentoDoMes(e: Estado, mes: string): { valores: Record<string, number>; herdadoDe?: string } {
  if (e.orcamentos[mes]) return { valores: e.orcamentos[mes] }
  const anteriores = Object.keys(e.orcamentos).filter((m) => m < mes).sort()
  const ult = anteriores[anteriores.length - 1]
  return ult ? { valores: e.orcamentos[ult], herdadoDe: ult } : { valores: {} }
}

export function compraDoCartaoNaFatura(e: Estado, l: Lancamento, cartaoId: string, mes: string) {
  if (l.pagamento !== 'cartao' || l.cartaoId !== cartaoId) return false
  const c = e.cartoes.find((x) => x.id === cartaoId)
  return mesFatura(l.data, c?.diaFechamento) === mes
}
export function faturaDoMes(e: Estado, cartaoId: string, mes: string) {
  return e.lancamentos.filter((l) => compraDoCartaoNaFatura(e, l, cartaoId, mes))
}

export const mesAnterior = (m: string) => somaMes(m, -1)
