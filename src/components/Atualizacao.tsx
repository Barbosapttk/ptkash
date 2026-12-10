import { useCallback, useEffect, useState } from 'react'
import { Icone, toast } from './ui'

type Estado = 'atual' | 'verificando' | 'nova' | 'indisponivel'

/** Pergunta ao servidor qual é a versão publicada e compara com a que está aberta. */
async function versaoPublicada(): Promise<string | null> {
  try {
    const r = await fetch(`/versao.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    return ((await r.json()) as { versao?: string }).versao ?? null
  } catch {
    return null
  }
}

/** Recarrega buscando tudo de novo no servidor (sem usar a cópia guardada pelo navegador). */
async function atualizarAgora() {
  try { await fetch('/', { cache: 'reload' }) } catch { /* segue para recarregar */ }
  location.reload()
}

const dataVersao = (v: string) => {
  const d = new Date(v)
  return isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

/** Bloco do menu lateral: mostra a versão e o botão de atualizar. Verifica sozinho ao abrir, ao voltar para o app e a cada 30 min. */
export function Atualizacao() {
  const [estado, setEstado] = useState<Estado>('atual')
  const verificar = useCallback(async (manual = false) => {
    setEstado((e) => (e === 'nova' ? e : 'verificando'))
    const v = await versaoPublicada()
    if (v === null) { setEstado('indisponivel'); if (manual) toast('Não consegui verificar agora. Confira a internet.'); return }
    if (v !== __VERSAO__) setEstado('nova')
    else { setEstado('atual'); if (manual) toast('Você já está na versão mais recente') }
  }, [])

  useEffect(() => {
    verificar()
    const t = setInterval(() => verificar(), 30 * 60 * 1000)
    const foco = () => document.visibilityState === 'visible' && verificar()
    document.addEventListener('visibilitychange', foco)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', foco) }
  }, [verificar])

  if (estado === 'nova') {
    return (
      <button className="btn atualizar nova" title="Nova versão: atualizar agora" onClick={atualizarAgora}>
        <Icone n="repetir" s={16} /><span className="txt">Nova versão · Atualizar agora</span>
      </button>
    )
  }
  return (
    <div className="aviso-side versao">
      <span>Versão de {dataVersao(__VERSAO__)}</span>
      <button className="link" onClick={() => verificar(true)} disabled={estado === 'verificando'}>
        {estado === 'verificando' ? 'Verificando…' : 'Verificar atualização'}
      </button>
    </div>
  )
}
