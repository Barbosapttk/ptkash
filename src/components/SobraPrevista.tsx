import { useState } from 'react'
import { createPortal } from 'react-dom'
import { cicloAtual, nomeCiclo, useStore } from '../store'
import { dataBR, fmt } from '../util'
import { sobraDoCiclo, type LinhaSobra } from './PlanejarCiclo'
import { faltaDoOrcamento } from '../orcamentoCiclo'
import { Icone, Janela } from './ui'

const NOME: Record<LinhaSobra['tipo'], string> = { entrada: 'previsto', receber: 'quem me deve', conta: 'conta', fatura: 'fatura', aporte: 'planejado', divida: 'planejado', aInformar: 'valor a informar' }

/** Número "Sobra prevista" do painel: quanto deve sobrar até o fim do ciclo. Ao clicar, mostra a conta. */
export function SobraPrevista() {
  const { estado, abrirModal } = useStore()
  const [aberto, setAberto] = useState(false)
  const ciclo = cicloAtual(estado)
  const s = sobraDoCiclo(estado, ciclo)
  const fim = dataBR(s.fim).slice(0, 5)
  const semValor = s.vaiSair.filter((x) => x.tipo === 'aInformar').length
  const orc = faltaDoOrcamento(estado, ciclo)
  const depois = Math.round((s.sobra - orc.falta) * 100) / 100
  return (
    <>
      <button className="kpi kpi-link cor-amarela" style={{ borderTopColor: 'var(--yel)' }} onClick={() => setAberto(true)} title="Ver a conta da sobra prevista">
        <span className="label">Sobra prevista</span>
        <span className="v" style={{ color: s.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(s.sobra)}</span>
        <span className="sub">{s.sobra >= 0 ? `Até ${fim} · ${fmt(s.porSemana)} por semana` : `Até ${fim} · as saídas passam das entradas`}{semValor ? ` · ${semValor} conta${semValor > 1 ? 's' : ''} sem valor` : ''}</span>
        {orc.planejado > 0 && <span className="sub">Depois do orçamento: <span style={{ color: depois >= 0 ? 'inherit' : 'var(--red-txt)' }}>{fmt(depois)}</span></span>}
      </button>
      {aberto && createPortal(
        <Janela titulo={`Sobra prevista do ciclo ${nomeCiclo(estado, ciclo)}`} onFechar={() => setAberto(false)} largura={620}>
          <p className="muted" style={{ margin: 0 }}>De {dataBR(s.inicio)} a {dataBR(s.fim)}. Os gastos do dia a dia (mercado, comer fora, lazer…) saem da sobra.</p>
          <div className="sobra-conta">
            <div className="linha"><span>Já entrou</span><span className="forte verde">+ {fmt(s.entrou)}</span></div>
            <div className="linha"><span>Ainda vai entrar</span><span className="forte verde">+ {fmt(s.totalEntrar)}</span></div>
            {s.vaiEntrar.map((x, i) => <div className="linha sub-linha" key={`e${i}`}><span>{x.nome} <span className="sub">· {NOME[x.tipo]}</span></span><span>{fmt(x.valor)}</span></div>)}
            <div className="linha"><span>Já saiu <span className="sub">· gastos fora do cartão{s.faturasPagas ? ' e faturas pagas' : ''}</span></span><span className="forte vermelho">− {fmt(s.saiu)}</span></div>
            <div className="linha"><span>Ainda vai sair</span><span className="forte vermelho">− {fmt(s.totalSair)}</span></div>
            {s.vaiSair.map((x, i) => <div className="linha sub-linha" key={`s${i}`}><span>{x.nome} <span className="sub">· {x.data ? `vence ${dataBR(x.data).slice(0, 5)}` : NOME[x.tipo]}</span></span>{x.tipo === 'aInformar' ? <span className="sub amarelo">valor a informar</span> : <span>{fmt(x.valor)}</span>}</div>)}
            <div className="linha total"><span className="forte">Sobra prevista</span><span className="forte" style={{ color: s.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(s.sobra)}</span></div>
            {orc.planejado > 0 && <>
              <div className="linha"><span>Ainda falta gastar do orçamento <span className="sub">· {fmt(orc.planejado)} planejados</span></span><span className="forte vermelho">− {fmt(orc.falta)}</span></div>
              <div className="linha total"><span className="forte">Depois do orçamento</span><span className="forte" style={{ color: depois >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(depois)}</span></div>
            </>}
          </div>
          {semValor > 0 && <p className="nota" style={{ margin: 0 }}>Contas sem valor ainda não entram na conta. Informe o valor em A pagar quando o boleto chegar.</p>}
          {!s.planejado && <p className="sub" style={{ margin: 0 }}>Planejando o ciclo, os aportes e pagamentos de dívida que você pretende fazer também entram na conta.</p>}
          <div><button className="btn peq" onClick={() => { setAberto(false); abrirModal(`planejar:${ciclo}`) }}><Icone n="flag" s={14} /> {s.planejado ? 'Revisar o planejamento do ciclo' : 'Planejar o ciclo'}</button></div>
        </Janela>, document.body)}
    </>
  )
}
