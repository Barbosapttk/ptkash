import { useTaxasAutomaticas } from './pages/Investimentos'
import logo from './assets/logo.webp'
import { useEffect, useState } from 'react'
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
import { Orcamentos } from './pages/Orcamentos'
import { ConferenciaSemanal } from './components/ConferenciaSemanal'
import { NovaTarefaJanela } from './components/Tarefas'
import { Planos, type AbaVida } from './pages/Planos'
import { Passeio } from './components/Passeio'
import { useBackupAutomatico } from './backupAuto'
import { PlanosOficial } from './pages/PlanosOficial'
import { EM_TESTE } from './recursos'
import { celularLiberado } from './google'
import { Ajustes } from './pages/Ajustes'
import { Resumo } from './pages/Resumo'
import { Pendencias } from './pages/Pendencias'
import { Investimentos, MovimentoInvestimento } from './pages/Investimentos'
import { PlanejarCiclo } from './components/PlanejarCiclo'
import { OfertaDadosLocais } from './components/Conta'
import icone from './assets/icone.png'
import { avisarPronto } from './components/JanelaUnica'

type ItemMenu = [Pagina, NomeIcone, string, string]
// [página, ícone, nome completo, legenda curta da barra lateral]
const MENU: ItemMenu[] = [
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

// Menu em grupos (1.2, em teste): Finanças e Vida abrem e fecham com a setinha
export const GRUPOS_MENU: { id: 'financas' | 'vida'; icone: NomeIcone; nome: string; itens: ItemMenu[] }[] = [
  { id: 'financas', icone: 'carteira', nome: 'Finanças', itens: [
    ['lancamentos', 'lista', 'Lançamentos', 'Lançamentos'],
    ['cartoes', 'card', 'Cartões', 'Cartões'],
    ['contas', 'cal', 'Contas a pagar', 'A pagar'],
    ['receber', 'receber', 'Contas a receber', 'A receber'],
    ['orcamentos', 'moeda', 'Orçamento', 'Orçamento'],
    ['pendencias', 'balanca', 'Pendências', 'Pendências'],
    ['investimentos', 'cresce', 'Investimentos', 'Investimentos'],
    ['resumo', 'ano', 'Resumo do ano', 'Ano'],
  ] },
  { id: 'vida', icone: 'vida', nome: 'Vida', itens: [
    ['semana', 'semana', 'Minha semana', 'Semana'],
    ['tarefas', 'tarefa', 'Tarefas', 'Tarefas'],
    ['rotinas', 'repetir', 'Rotinas', 'Rotinas'],
    ['habitos', 'check', 'Hábitos', 'Hábitos'],
    ['metas', 'alvo', 'Metas', 'Metas'],
    ['documentos', 'doc', 'Documentos', 'Documentos'],
  ] },
]
/** Celular (1.2, em teste): barra de baixo com Início, Finanças, +, Vida e Avisos. Grupos e + abrem uma folha com as opções. */
function BarraCelular() {
  const { pagina, irPara, abrirModal } = useStore()
  const [folha, setFolha] = useState<'financas' | 'vida' | 'mais' | null>(null)
  const grupoAtual = GRUPOS_MENU.find((g) => g.itens.some(([id]) => id === pagina))?.id
  const ir = (p: Pagina) => { setFolha(null); irPara(p) }
  const g = GRUPOS_MENU.find((x) => x.id === folha)
  return (
    <>
      <nav className="barra-celular" aria-label="Menu do celular">
        <button className={pagina === 'inicio' && !folha ? 'on' : ''} onClick={() => ir('inicio')}><Icone n="home" /><span>Início</span></button>
        <button className={grupoAtual === 'financas' || folha === 'financas' ? 'on' : ''} aria-expanded={folha === 'financas'} onClick={() => setFolha(folha === 'financas' ? null : 'financas')}><Icone n="carteira" /><span>Finanças</span></button>
        <button className="mais" aria-label="Lançar" aria-expanded={folha === 'mais'} onClick={() => setFolha(folha === 'mais' ? null : 'mais')}><Icone n="plus" s={26} w={2.4} /></button>
        <button className={grupoAtual === 'vida' || folha === 'vida' ? 'on' : ''} aria-expanded={folha === 'vida'} onClick={() => setFolha(folha === 'vida' ? null : 'vida')}><Icone n="vida" /><span>Vida</span></button>
        <BotaoAvisos />
      </nav>
      {folha && <div className="folha-fundo" onClick={() => setFolha(null)}>
        <div className="folha" role="dialog" aria-label={g ? g.nome : 'Lançar'} onClick={(e) => e.stopPropagation()}>
          {g ? <>
            <div className="folha-titulo">{g.nome}</div>
            <div className="folha-grade">
              {g.itens.map(([id, ic, nome]) => <button key={id} className={pagina === id ? 'on' : ''} onClick={() => ir(id)}><Icone n={ic} /><span>{nome}</span></button>)}
              <button className={pagina === 'ajustes' ? 'on' : ''} onClick={() => ir('ajustes')}><Icone n="ajustes" /><span>Ajustes</span></button>
            </div>
          </> : <>
            <div className="folha-titulo">Lançar</div>
            <div className="folha-grade tres">
              <button className="vermelho-btn" onClick={() => { setFolha(null); abrirModal('gasto') }}><Icone n="saida" /><span>Gasto</span></button>
              <button onClick={() => { setFolha(null); abrirModal('entrada') }}><Icone n="entrada" /><span>Entrada</span></button>
              <button onClick={() => { setFolha(null); abrirModal('tarefa') }}><Icone n="tarefa" /><span>Tarefa</span></button>
            </div>
          </>}
        </div>
      </div>}
    </>
  )
}

const PAGINAS_VIDA: Pagina[] = ['semana', 'tarefas', 'rotinas', 'habitos', 'metas', 'documentos']

function lerMenu(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem('ptkash:menu') ?? '{}') } catch { return {} } }
function MenuGrupos() {
  const { pagina, irPara } = useStore()
  const [abertos, setAbertos] = useState<Record<string, boolean>>(lerMenu)
  const grupoAtual = GRUPOS_MENU.find((g) => g.itens.some(([id]) => id === pagina))?.id
  function alternar(id: string, aberto: boolean) {
    const n = { ...abertos, [id]: !aberto }
    setAbertos(n)
    try { localStorage.setItem('ptkash:menu', JSON.stringify(n)) } catch { /* sem armazenamento */ }
  }
  const botao = ([id, ic, nome, curto]: ItemMenu, sub = false) => (
    <button key={id} title={nome} className={`${pagina === id ? 'on' : ''}${sub ? ' sub' : ''}`} aria-current={pagina === id ? 'page' : undefined} onClick={() => irPara(id)}>
      <Icone n={ic} s={sub ? 21 : 24} /><span className="txt">{nome}</span><span className="rotulo" aria-hidden="true">{curto}</span>
    </button>
  )
  return (
    <>
      {botao(['inicio', 'home', 'Visão geral', 'Início'])}
      {GRUPOS_MENU.map((g) => {
        // O grupo da tela aberta fica sempre aberto
        const aberto = abertos[g.id] ?? false
        const mostra = aberto || grupoAtual === g.id
        return (
          <div key={g.id} className={`grupo-menu${mostra ? ' aberto' : ''}${grupoAtual === g.id ? ' atual' : ''}`}>
            <button className="cab-grupo" aria-expanded={mostra} title={`${g.nome}: ${mostra ? 'recolher' : 'mostrar'}`} onClick={() => alternar(g.id, mostra)}>
              <Icone n={g.icone} s={24} /><span className="txt">{g.nome}</span><span className="rotulo" aria-hidden="true">{g.nome}<span className="seta-grupo"><Icone n="seta" s={11} w={2.4} /></span></span>
            </button>
            {mostra && <div className="itens-grupo">{g.itens.map((it) => botao(it, true))}</div>}
          </div>
        )
      })}
      {botao(['ajustes', 'ajustes', 'Ajustes', 'Ajustes'])}
    </>
  )
}

import { BotaoAvisos, useNotificacoes } from './components/CentralAvisos'
import { useMarcos } from './components/Metas'

export default function App() {
  const { pagina, irPara, pronto, erroCarga, nuvem, modo, modal, abrirModal, estado, email } = useStore()
  const celular = celularLiberado(email, modo)
  useEffect(() => { if (pronto || erroCarga) avisarPronto() }, [pronto, erroCarga])
  useEffect(() => { window.scrollTo(0, 0) }, [pagina])
  useNotificacoes()
  useTaxasAutomaticas()
  useBackupAutomatico(EM_TESTE)
  useMarcos(EM_TESTE)


  if (pronto && !erroCarga && precisaPrimeiroAcesso(estado)) return <><PrimeiroAcesso /><OfertaDadosLocais /><Toast /><Confirmacao /></>

  return (
    <div className={`app${celular ? ' com-celular' : ''}`}>
      <Novidades />
      <aside className="side">
        <img className="logo" src={logo} alt="PTKash" />
        <img className="logo-icone" src={icone} alt="PTKash" />
        <div className="acoes-side">
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /><span className="txt">Novo gasto</span></button><span className="rotulo" aria-hidden="true">Gasto</span>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /><span className="txt">Nova entrada</span></button><span className="rotulo" aria-hidden="true">Entrada</span>
          {EM_TESTE && <><button className="btn" onClick={() => abrirModal('tarefa')}><Icone n="tarefa" s={18} /><span className="txt">Nova tarefa</span></button><span className="rotulo" aria-hidden="true">Tarefa</span></>}
        </div>
        <nav className="nav" aria-label="Menu principal">
          {EM_TESTE ? <MenuGrupos /> : MENU.map(([id, ic, nome, curto]) => (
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
            {pagina === 'orcamentos' && EM_TESTE && <Orcamentos />}
            {pagina === 'pendencias' && <Pendencias />}
            {pagina === 'investimentos' && <Investimentos />}
            {pagina === 'planos' && (EM_TESTE ? <Planos aba="semana" /> : <PlanosOficial />)}
            {EM_TESTE && PAGINAS_VIDA.includes(pagina) && <Planos aba={pagina as AbaVida} />}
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
      {celular && <BarraCelular />}
      {EM_TESTE && <Passeio />}
      <Toast />
      <Confirmacao />
      <OfertaDadosLocais />
    </div>
  )
}
