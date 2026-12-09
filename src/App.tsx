import { useEffect } from 'react'
import { useStore, type Pagina } from './store'
import { Confirmacao, Icone, Toast, type NomeIcone } from './components/ui'
import { Inicio } from './pages/Inicio'
import { Lancamentos } from './pages/Lancamentos'
import { Cartoes } from './pages/Cartoes'
import { Contas } from './pages/Contas'
import { Planos } from './pages/Planos'
import { Ajustes } from './pages/Ajustes'

const MENU: [Pagina, NomeIcone, string][] = [
  ['inicio', 'home', 'Visão geral'],
  ['lancamentos', 'lista', 'Lançamentos'],
  ['cartoes', 'card', 'Cartões'],
  ['contas', 'cal', 'Contas a pagar'],
  ['planos', 'flag', 'Planos'],
  ['ajustes', 'ajustes', 'Ajustes'],
]

export default function App() {
  const { pagina, irPara, pronto, erroCarga, nuvem, modo } = useStore()
  useEffect(() => { window.scrollTo(0, 0) }, [pagina])

  const novoGasto = () => {
    irPara('inicio')
    setTimeout(() => document.getElementById('g-valor')?.focus(), 50)
  }

  return (
    <div className="app">
      <aside className="side">
        <div className="marca"><i />PTKash</div>
        <button className="btn red" onClick={novoGasto}><Icone n="plus" s={18} w={2.4} /> Novo gasto</button>
        <nav className="nav" aria-label="Menu principal">
          {MENU.map(([id, ic, nome]) => (
            <button key={id} className={pagina === id ? 'on' : ''} aria-current={pagina === id ? 'page' : undefined} onClick={() => irPara(id)}>
              <Icone n={ic} /><span>{nome}</span>
            </button>
          ))}
        </nav>
        <div className="rodape">
          <div className="aviso-side"><Icone n="cal" s={18} cor="var(--yel)" /><span>Google Agenda: conecta na etapa 4</span></div>
          <div className="aviso-side" role="status" style={nuvem === 'erro' ? { borderColor: 'var(--red)', color: 'var(--red-txt)' } : undefined}>
            <i style={{ width: 8, height: 8, borderRadius: 4, flex: 'none', background: nuvem === 'salvo' ? '#3ecf8e' : nuvem === 'salvando' ? 'var(--yel)' : 'var(--red)' }} />
            {nuvem === 'salvo' ? (modo === 'local' ? 'Salvo neste computador' : 'Tudo salvo na nuvem') : nuvem === 'salvando' ? 'Salvando…' : (modo === 'local' ? 'Erro ao salvar neste navegador.' : 'Erro ao salvar. Recarregue a página.')}
          </div>
        </div>
      </aside>
      <main className="main">
        {erroCarga ? <div className="card"><h2>Não consegui carregar seus dados</h2><p className="erro">{erroCarga}</p><button className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => location.reload()}>Tentar de novo</button></div> : !pronto ? <p className="muted">Carregando seus dados…</p> : (
          <>
            {pagina === 'inicio' && <Inicio />}
            {pagina === 'lancamentos' && <Lancamentos />}
            {pagina === 'cartoes' && <Cartoes />}
            {pagina === 'contas' && <Contas />}
            {pagina === 'planos' && <Planos />}
            {pagina === 'ajustes' && <Ajustes />}
          </>
        )}
      </main>
      <Toast />
      <Confirmacao />
    </div>
  )
}
