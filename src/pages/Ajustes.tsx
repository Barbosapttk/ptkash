import { useRef, useState } from 'react'
import { useStore } from '../store'
import type { Estado } from '../types'
import { hojeISO } from '../util'
import { confirmar, toast } from '../components/ui'

export function Ajustes() {
  const { estado, substituir, restaurarTeste, atualizar, email, sair, modo, abrirLogin } = useStore()
  const arq = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState('')
  async function copiar() {
    try { await navigator.clipboard.writeText(JSON.stringify(estado)); toast('Backup copiado. Cole num arquivo de texto para guardar.') }
    catch { setErro('O navegador não deixou copiar. Use "Baixar backup".') }
  }

  function exportar() {
    const blob = new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `ptkash-backup-${hojeISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  async function importar(f: File) {
    try {
      const e = JSON.parse(await f.text()) as Estado
      if (e?.versao !== 1 || !Array.isArray(e.lancamentos)) throw new Error()
      if (!(await confirmar('Substituir todos os dados atuais pelos do arquivo?'))) return
      substituir(e)
      toast('Backup importado')
    } catch {
      setErro('Esse arquivo não é um backup válido do PTKash.')
    }
  }

  return (
    <>
      <header className="topo"><div><div className="sub">Dados e testes</div><h1>Ajustes</h1></div></header>
      <section className="card" style={{ maxWidth: 720 }}>
        <h2>Onde os dados estão</h2>
        {modo === 'local' ? (<>
          <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Você está usando o PTKash <strong style={{ color: 'var(--txt)' }}>sem conta</strong>: tudo fica salvo só neste navegador, neste computador. Para usar no iPhone também, será preciso entrar com uma conta (etapa futura).</p>
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={abrirLogin}>Entrar / criar conta</button>
        </>) : (<>
          <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Conectado como <strong style={{ color: 'var(--txt)' }}>{email}</strong>. Os dados e as fotos das notas ficam na nuvem e aparecem iguais em qualquer aparelho em que você entrar.</p>
          <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={sair}>Sair da conta</button>
        </>)}
      </section>
      <section className="card" style={{ maxWidth: 720 }}>
        <h2>Backup</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Baixe um arquivo com todos os lançamentos, contas e planos (as fotos das notas não vão junto).</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn claro" onClick={exportar}>Baixar backup</button>
          <button className="btn" onClick={copiar}>Copiar backup</button>
          <button className="btn" onClick={() => arq.current?.click()}>Importar backup</button>
          <input ref={arq} type="file" accept="application/json,.json" className="sr" aria-label="Arquivo de backup" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
        </div>
        {erro && <div className="erro" role="alert">{erro}</div>}
      </section>
      <section className="card" style={{ maxWidth: 720 }}>
        <h2>Dados de teste</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Volta tudo para os números da planilha de novembro/2026, apagando o que você lançou nos testes (inclusive planos e categorias criadas).</p>
        <button className="btn red" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await confirmar('Apagar tudo o que foi lançado e voltar aos dados de novembro?')) { restaurarTeste(); toast('Dados de teste restaurados') } }}>Restaurar dados de novembro</button>
      </section>
      <section className="card" style={{ maxWidth: 720 }}>
        <h2>Começar para valer</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Apaga todos os gastos e entradas lançados, para começar do zero (por exemplo, em janeiro). Mantém categorias, cartões, contas fixas, orçamentos e planos.</p>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => {
          if (await confirmar('Apagar TODOS os gastos e entradas? Categorias, cartões, contas fixas, orçamentos e planos continuam.')) {
            atualizar((s) => ({ ...s, lancamentos: [], rendas: [], contas: s.contas.map((c) => ({ ...c, faturasPagas: [] })) }))
            toast('Lançamentos apagados')
          }
        }}>Apagar lançamentos e começar do zero</button>
      </section>
    </>
  )
}
