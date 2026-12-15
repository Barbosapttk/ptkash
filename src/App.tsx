import { useTaxasAutomaticas } from './pages/Investimentos'
import logo from './assets/logo.webp'
import { useEffect } from 'react'
import { useStore, type Pagina } from './store'
import { Confirmacao, Icone, Toast, type NomeIcone } from './components/ui'
import { LancarGasto } from './components/LancarGasto'
import { NovaEntrada, RecebiRapido } from './components/NovaEntrada'
import { PrimeiroAcesso, precisaPrimeiroAcesso } from './components/PrimeiroAcesso'
import { Novidades } from './components/Novidades'
import { Atualizacao } from './components/Atualizacao'
import { Inicio } from './pages/Inicio'
import { Lancamentos } from './pages/Lancamentos'
import { Cartoes } from './pages/Cartoes'
import { Contas } from './pages/Contas'
import { Receber } from './pages/Receber'
import { ConferenciaSemanal } from './components/ConferenciaSemanal'
import { NovaTarefaJanela } from './components/Tarefas'
import { Planos } from './pages/Planos'
import { PlanosOficial } from './pages/PlanosOficial'
import { EM_TESTE } from './recursos'
import { Ajustes } from './pages/Ajustes'
import { Resumo } from './pages/Resumo'
import { Pendencias } from './pages/Pendencias'
import { Investimentos, MovimentoInvestimento } from './pages/Investimentos'
import { PlanejarCiclo } from './components/PlanejarCiclo'
import { OfertaDadosLocais } from './components/Conta'
import icone from './assets/icone.png'
import { avisarPronto } from './components/JanelaUnica'

// [página, ícone, nome completo, legenda curta da barra lateral]
const MENU: [Pagina, NomeIcone, string, string][] = [
  ['inicio', 'home', 'Visão geral', 'Início'],
  ['lancamentos', 'lista', 'Lançamentos', 'Lançamentos'],
  ['cartoes', 'card', 'Cartões', 'Cartões'],
  ['contas', 'cal', 'Contas a pagar', 'A pagar'],
  ['receber', 'receber', 'Contas a receber', 'A receber'],
  ['pendencias', 'balanca', 'Pendências', 'Pendências'],
  ['investimentos', 'cresce', 'Investimentos', 'Investimentos'],
  ['planos', 'flag', 'Planos', 'Planos'],
  ['resumo', 'ano', 'Resumo do ano', 'Ano'],
  ['ajustes', 'ajustes', 'Ajustes', 'Ajustes'],
]

import { BotaoAvisos, useNotificacoes } from './components/CentralAvisos'
import { useMarcos } from './components/Metas'

export default function App() {
  const { pagina, irPara, pronto, erroCarga, nuvem, modo, modal, abrirModal, estado } = useStore()
  useEffect(() => { if (pronto || erroCarga) avisarPronto() }, [pronto, erroCarga])
  useEffect(() => { window.scrollTo(0, 0) }, [pagina])
  useNotificacoes()
  useTaxasAutomaticas()
  useMarcos(EM_TESTE)


  if (pronto && !erroCarga && precisaPrimeiroAcesso(estado)) return <><PrimeiroAcesso /><OfertaDadosLocais /><Toast /><Confirmacao /></>

  return (
    <div className="app">
      <Novidades />
      <aside className="side">
        <img className="logo" src={logo} alt="PTKash" />
        <img className="logo-icone" src={icone} alt="PTKash" />
        <div className="acoes-side">
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /><span className="txt">Novo gasto</span></button><span className="rotulo" aria-hidden="true">Gasto</span>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /><span className="txt">Nova entrada</span></button><span className="rotulo" aria-hidden="true">Entrada</span>
        </div>
        <nav className="nav" aria-label="Menu principal">
          {MENU.map(([id, ic, nome, curto]) => (
            <button key={id} title={nome} className={pagina === id ? 'on' : ''} aria-current={pagina === id ? 'page' : undefined} onClick={() => irPara(id)}>
              <Icone n={ic} /><span className="txt">{nome}</span><span className="rotulo" aria-hidden="true">{curto}</span>
            </button>
          ))}
          <BotaoAvisos />
        </nav>
        <div className="rodape">
          <Atualizacao />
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
            {pagina === 'receber' && <Receber />}
            {pagina === 'pendencias' && <Pendencias />}
            {pagina === 'investimentos' && <Investimentos />}
            {pagina === 'planos' && (EM_TESTE ? <Planos /> : <PlanosOficial />)}
            {pagina === 'resumo' && <Resumo />}
            {pagina === 'ajustes' && <Ajustes />}
          </>
        )}
      </main>
      {/* modal: 'gasto' | 'gasto:<id do lançamento>' | 'entrada' | 'entrada:<tipo>' | 'editar-entrada:<id da entrada>' */}
      {pronto && modal?.startsWith('gasto') && <LancarGasto key={modal} editarId={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('entrada') && <NovaEntrada key={modal} tipoInicial={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('invest:') && <MovimentoInvestimento key={modal} acao={modal.split(':')[1] as 'aporte' | 'resgate' | 'saldo'} id={modal.split(':')[2]} onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('planejar:') && <PlanejarCiclo key={modal} ciclo={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      {pronto && modal === 'conferir' && <ConferenciaSemanal onFechar={() => abrirModal(null)} />}
      {pronto && modal === 'tarefa' && <NovaTarefaJanela onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('recebi:') && <RecebiRapido key={modal} tipoId={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('receber:') && <NovaEntrada key={modal} pendenciaInicial={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      {pronto && modal?.startsWith('editar-entrada:') && <NovaEntrada key={modal} editarId={modal.split(':')[1]} onFechar={() => abrirModal(null)} />}
      <Toast />
      <Confirmacao />
      <OfertaDadosLocais />
    </div>
  )
}
