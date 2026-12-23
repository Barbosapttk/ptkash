import { useEffect, useState } from 'react'
import { backupSuportado, desligarBackup, escolherPasta, gravarBackup, gravarConfig, lerConfig, pegarPasta, permissao, type ConfigBackup } from '../backupAuto'
import { useStore } from '../store'
import { dataBR } from '../util'
import { toast } from './ui'

/** Ajustes → Dados: backup automático numa pasta do computador (1.2, em teste). */
export function BackupAutomatico() {
  const { estado } = useStore()
  const [cfg, setCfg] = useState<ConfigBackup>(lerConfig)
  const [pasta, setPasta] = useState('')
  const [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    const ler = () => setCfg(lerConfig())
    window.addEventListener('ptkash:backup-auto', ler)
    pegarPasta().then((p) => setPasta(p?.name ?? ''))
    return () => window.removeEventListener('ptkash:backup-auto', ler)
  }, [])
  if (!backupSuportado()) return (
    <section className="card">
      <h2>Backup automático</h2>
      <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Disponível no Chrome ou no Edge do computador (de preferência com o PTKash instalado). Neste navegador, use "Baixar backup" acima de vez em quando.</p>
    </section>
  )
  async function fazer(p: Awaited<ReturnType<typeof pegarPasta>>, quantas = cfg.quantas) {
    if (!p) return
    setOcupado(true)
    try {
      if (!(await permissao(p, true))) { toast('Sem permissão para gravar na pasta'); return }
      await gravarBackup(p, estado, quantas)
      toast(`Backup salvo em "${p.name}"`)
    } catch { gravarConfig({ ...lerConfig(), erro: 'gravar' }); toast('Não foi possível gravar o backup nessa pasta') }
    finally { setOcupado(false) }
  }
  async function escolher() {
    const p = await escolherPasta()
    if (p === 'bloqueado') { toast('Esta janela não deixou escolher uma pasta. Abra o PTKash direto no Chrome ou Edge (ou instalado) e tente de novo.'); return }
    if (!p) return
    setPasta(p.name)
    gravarConfig({ ...lerConfig(), ativo: true })
    await fazer(p)
  }
  const ultima = cfg.ultima ? `${dataBR(cfg.ultimaDia ?? cfg.ultima.slice(0, 10))} às ${new Date(cfg.ultima).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''
  return (
    <section className="card">
      <h2>Backup automático</h2>
      <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Escolha uma pasta do computador e o PTKash guarda ali uma cópia dos seus dados todo dia em que for aberto. Dica: uma pasta do OneDrive ou do Google Drive no computador também guarda a cópia na sua nuvem.</p>
      {cfg.ativo && pasta ? <>
        <div className="backup-info">
          <div><span className="sub">Pasta</span><div className="forte">{pasta}</div></div>
          <div><span className="sub">Último backup</span><div className="forte">{ultima || 'ainda não feito'}</div></div>
          <label className="campo" style={{ margin: 0 }}><span className="sub">Guardar</span>
            <select className="input" value={cfg.quantas} onChange={(e) => { const n = Number(e.target.value); gravarConfig({ ...lerConfig(), quantas: n }) }}>
              {[5, 10, 30].map((n) => <option key={n} value={n}>últimas {n} cópias</option>)}
            </select></label>
        </div>
        {cfg.erro === 'permissao' && <div className="nota" role="status">O navegador pediu para confirmar a permissão da pasta. Clique em "Fazer backup agora" e permita.</div>}
        {cfg.erro === 'gravar' && <div className="erro" role="alert">O último backup não foi gravado. A pasta pode ter sido movida ou apagada: escolha outra.</div>}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn" disabled={ocupado} onClick={async () => fazer(await pegarPasta())}>{ocupado ? 'Gravando…' : 'Fazer backup agora'}</button>
          <button className="link" onClick={escolher}>Trocar pasta</button>
          <button className="link" onClick={async () => { await desligarBackup(); setPasta(''); toast('Backup automático desligado') }}>Desligar</button>
        </div>
        <p className="sub" style={{ margin: 0 }}>Os arquivos se chamam "ptkash-backup-data.json" e podem ser trazidos de volta em "Importar backup". As fotos dos comprovantes não vão no backup.</p>
      </> : <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={escolher}>Escolher pasta do backup</button>}
    </section>
  )
}
