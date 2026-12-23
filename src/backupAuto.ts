import { useEffect } from 'react'
import { useStore } from './store'
import type { Estado } from './types'
import { hojeISO } from './util'

/*
 * Backup automático (1.2, em teste): a pessoa escolhe uma pasta do computador uma vez (File System Access API, Chrome e
 * Edge) e o app grava ali um arquivo por dia quando é aberto, guardando as últimas N cópias. O "endereço" da pasta fica
 * no IndexedDB deste navegador; data do último backup e quantas cópias, em localStorage (ptkash:backup-auto).
 * App instalado guarda a permissão; no navegador comum ela pode precisar ser renovada com um clique.
 */

type Permissao = 'granted' | 'denied' | 'prompt'
interface Pasta {
  name: string
  queryPermission(o: { mode: 'readwrite' }): Promise<Permissao>
  requestPermission(o: { mode: 'readwrite' }): Promise<Permissao>
  getFileHandle(nome: string, o?: { create?: boolean }): Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }>
  removeEntry(nome: string): Promise<void>
  keys(): AsyncIterableIterator<string>
}
export interface ConfigBackup { ativo: boolean; ultima?: string; ultimaDia?: string; quantas: number; erro?: string }

const CHAVE = 'ptkash:backup-auto'
const PREFIXO = 'ptkash-backup-'
export const backupSuportado = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

export function lerConfig(): ConfigBackup {
  try { return { ativo: false, quantas: 10, ...JSON.parse(localStorage.getItem(CHAVE) || '{}') } } catch { return { ativo: false, quantas: 10 } }
}
export function gravarConfig(c: ConfigBackup) {
  try { localStorage.setItem(CHAVE, JSON.stringify(c)) } catch { /* sem armazenamento */ }
  window.dispatchEvent(new Event('ptkash:backup-auto'))
}

// IndexedDB: guarda o "endereço" da pasta (não dá para guardar em localStorage)
function db(): Promise<IDBDatabase> {
  return new Promise((ok, falha) => {
    const r = indexedDB.open('ptkash-backup', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('pasta')
    r.onsuccess = () => ok(r.result); r.onerror = () => falha(r.error)
  })
}
async function guardarPasta(p: Pasta | null) {
  const d = await db()
  await new Promise<void>((ok, falha) => { const t = d.transaction('pasta', 'readwrite'); p ? t.objectStore('pasta').put(p, 'pasta') : t.objectStore('pasta').delete('pasta'); t.oncomplete = () => ok(); t.onerror = () => falha(t.error) })
}
export async function pegarPasta(): Promise<Pasta | null> {
  try {
    const d = await db()
    return await new Promise((ok) => { const r = d.transaction('pasta').objectStore('pasta').get('pasta'); r.onsuccess = () => ok((r.result as Pasta) ?? null); r.onerror = () => ok(null) })
  } catch { return null }
}

/** Abre o seletor de pasta (precisa de um clique da pessoa). */
export async function escolherPasta(): Promise<Pasta | null | 'bloqueado'> {
  try {
    const p = await (window as unknown as { showDirectoryPicker(o: object): Promise<Pasta> }).showDirectoryPicker({ id: 'ptkash-backup', mode: 'readwrite', startIn: 'documents' })
    await guardarPasta(p)
    return p
  } catch (e) { return (e as Error)?.name === 'AbortError' ? null : 'bloqueado' } // null = cancelou
}
export async function desligarBackup() { await guardarPasta(null); gravarConfig({ ...lerConfig(), ativo: false, erro: undefined }) }

/** Permissão da pasta: só pergunta à pessoa quando `pedir` (precisa de um clique). */
export async function permissao(p: Pasta, pedir = false): Promise<boolean> {
  try {
    if ((await p.queryPermission({ mode: 'readwrite' })) === 'granted') return true
    return pedir && (await p.requestPermission({ mode: 'readwrite' })) === 'granted'
  } catch { return false }
}

/** Grava o backup de hoje na pasta e apaga as cópias mais antigas além de `quantas`. */
export async function gravarBackup(p: Pasta, estado: Estado, quantas: number) {
  const nome = `${PREFIXO}${hojeISO()}.json`
  const arq = await p.getFileHandle(nome, { create: true })
  const w = await arq.createWritable()
  await w.write(new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' }))
  await w.close()
  const nomes: string[] = []
  for await (const n of p.keys()) if (n.startsWith(PREFIXO) && n.endsWith('.json')) nomes.push(n)
  nomes.sort().reverse()
  for (const velho of nomes.slice(Math.max(1, quantas))) await p.removeEntry(velho).catch(() => undefined)
  gravarConfig({ ...lerConfig(), ativo: true, ultima: new Date().toISOString(), ultimaDia: hojeISO(), erro: undefined })
}

/** Uma vez por dia, com o app aberto e os dados carregados: grava o backup se a permissão ainda vale. */
export function useBackupAutomatico(ligado: boolean) {
  const { estado, pronto } = useStore()
  useEffect(() => {
    if (!ligado || !pronto || !estado.configurado || !backupSuportado()) return
    const c = lerConfig()
    if (!c.ativo || c.ultimaDia === hojeISO()) return // dia pelo relógio local
    const t = setTimeout(async () => {
      const p = await pegarPasta()
      if (!p) return
      if (!(await permissao(p))) { gravarConfig({ ...lerConfig(), erro: 'permissao' }); return }
      try { await gravarBackup(p, estado, c.quantas) } catch { gravarConfig({ ...lerConfig(), erro: 'gravar' }) }
    }, 5000) // espera os dados assentarem
    return () => clearTimeout(t)
  }, [ligado, pronto, estado])
}
