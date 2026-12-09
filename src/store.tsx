import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Estado, Lancamento } from './types'
import { estadoBase, estadoInicial } from './seed'
import { hojeISO, mesDe, mesFatura, somaMes } from './util'
import { get, set, del } from 'idb-keyval'
import { baixarFoto, carregar, enviarFoto, removerFoto, sincronizar, supabase } from './db'

// Sem login, os dados ficam salvos neste computador (IndexedDB do navegador).
const CHAVE_LOCAL = 'ptkash:estado:v1'

export type Pagina = 'inicio' | 'lancamentos' | 'cartoes' | 'contas' | 'planos' | 'ajustes'
export interface Rascunho { valor?: string; descricao?: string; categoriaId?: string }
export type StatusNuvem = 'salvo' | 'salvando' | 'erro'

interface Ctx {
  estado: Estado
  pronto: boolean
  erroCarga: string
  nuvem: StatusNuvem
  email: string
  modo: 'local' | 'nuvem'
  sair: () => void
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
    const fonte = local ? get<Estado>(CHAVE_LOCAL).then((e) => (e?.versao === 1 ? e : null)) : carregar()
    fonte
      .then((salvo) => {
        if (!vivo) return
        // Sem login e sem nada salvo: começa com os dados de teste de novembro.
        if (!salvo) { const e = estadoInicial(); atual.current = e; setEstado(e); setMes(mesComDados(e)); setPronto(true); aplicar(e); return }
        const e = salvo
        atual.current = e
        setEstado(e)
        setMes(mesComDados(e))
        setPronto(true)
        // Primeiro acesso: cria categorias, cartões e contas fixas padrão.
        if (e.categorias.length === 0) aplicar({ ...estadoBase(), lancamentos: e.lancamentos, rendas: e.rendas })
      })
      .catch((err) => vivo && setErroCarga(err instanceof Error ? err.message : String(err)))
    return () => { vivo = false }
  }, [aplicar, local])

  const atualizar = useCallback((fn: (e: Estado) => Estado) => aplicar(fn(atual.current)), [aplicar])
  const substituir = useCallback((e: Estado) => { aplicar(e); setMes(mesComDados(e)) }, [aplicar])
  const restaurarTeste = useCallback(() => { const e = estadoInicial(); aplicar(e); setMes(mesComDados(e)) }, [aplicar])
  const sair = useCallback(() => { supabase.auth.signOut() }, [])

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
    estado, pronto, erroCarga, nuvem, email: session?.user.email ?? '', modo: local ? 'local' : 'nuvem', sair, abrirLogin, atualizar, substituir, restaurarTeste,
    mes, setMes, pagina, irPara, rascunho, setRascunho, salvarFoto, lerFoto, apagarFoto,
  }), [estado, pronto, erroCarga, nuvem, session?.user.email, local, sair, abrirLogin, atualizar, substituir, restaurarTeste, mes, pagina, rascunho, salvarFoto, lerFoto, apagarFoto])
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
