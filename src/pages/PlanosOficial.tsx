import { useState } from 'react'
import { useStore } from '../store'
import type { Desejo, Plano, Prazo } from '../types'
import { dataBR, fmt, hojeISO, parseValor, uid, valorParaCampo } from '../util'
import { Icone, confirmar, toast } from '../components/ui'
import { BotaoGoogle } from '../components/GoogleAgenda'

const PRIOR: Record<Desejo['prioridade'], string> = { alta: 'Prioridade alta', media: 'Média', baixa: 'Baixa' }

/** Planos do site oficial (A fazer e Quero comprar). A versão nova, com rotinas e metas, está em teste (Planos.tsx). */
export function PlanosOficial() {
  const { estado, atualizar, setRascunho, abrirModal } = useStore()
  const desejos = [...estado.desejos].sort((a, b) => Number(a.comprado) - Number(b.comprado) || 'amb'.indexOf(a.prioridade[0]) - 'amb'.indexOf(b.prioridade[0]))

  // Novo desejo
  const [dNome, setDNome] = useState(''), [dPreco, setDPreco] = useState(''), [dPrior, setDPrior] = useState<Desejo['prioridade']>('media'), [dErro, setDErro] = useState('')
  function addDesejo(e: React.FormEvent) {
    e.preventDefault()
    const p = parseValor(dPreco)
    if (!dNome.trim() || !(p > 0)) { setDErro('Preencha o item e um preço estimado.'); return }
    setDErro('')
    atualizar((s) => ({ ...s, desejos: [...s.desejos, { id: uid(), nome: dNome.trim(), preco: p, guardado: 0, prioridade: dPrior, comprado: false }] }))
    setDNome(''); setDPreco('')
  }
  function guardado(id: string, texto: string) {
    const v = texto.trim() === '' ? 0 : parseValor(texto)
    if (!(v >= 0)) return
    atualizar((s) => ({ ...s, desejos: s.desejos.map((d) => (d.id === id ? { ...d, guardado: v } : d)) }))
  }
  function comprei(d: Desejo) {
    // Só fica como comprado quando o gasto for salvo
    setRascunho({ valor: valorParaCampo(d.preco), descricao: d.nome, desejoId: d.id })
    abrirModal('gasto')
    toast('Confira o valor e a forma de pagamento e salve o gasto')
  }

  // ---------- A fazer: tarefas e compromissos ----------
  const hoje = hojeISO()
  const [pTit, setPTit] = useState(''), [pPrazo, setPPrazo] = useState<Prazo>('semana'), [pData, setPData] = useState(''), [pHora, setPHora] = useState(''), [pObs, setPObs] = useState(''), [pErro, setPErro] = useState('')
  function addPlano(e: React.FormEvent) {
    e.preventDefault()
    if (!pTit.trim()) { setPErro('Escreva o que você precisa fazer.'); return }
    if (pPrazo === 'data' && !pData) { setPErro('Escolha a data.'); return }
    setPErro('')
    atualizar((s) => ({ ...s, planos: [...s.planos, { id: uid(), titulo: pTit.trim(), prazo: pPrazo, data: pPrazo === 'data' ? pData : undefined, hora: pPrazo === 'data' && pHora ? pHora : undefined, obs: pObs.trim() || undefined, criadoEm: hoje, feito: false }] }))
    setPTit(''); setPData(''); setPHora(''); setPObs('')
  }
  const remover = async (tipo: 'desejos' | 'planos', id: string, nome: string) => {
    if (await confirmar(`Remover "${nome}"?`)) atualizar((s) => ({ ...s, [tipo]: (s[tipo] as { id: string }[]).filter((x) => x.id !== id) }))
  }
  const alternar = (id: string) => atualizar((s) => ({ ...s, planos: s.planos.map((x) => (x.id === id ? { ...x, feito: !x.feito } : x)) }))
  const pendentes = estado.planos.filter((p) => !p.feito)
  const grupos: [string, Plano[]][] = [
    ['Com data marcada', pendentes.filter((p) => p.prazo === 'data').sort((a, b) => `${a.data}${a.hora ?? ''}`.localeCompare(`${b.data}${b.hora ?? ''}`))],
    ['Esta semana', pendentes.filter((p) => p.prazo === 'semana')],
    ['Este mês', pendentes.filter((p) => p.prazo === 'mes')],
    ['Este ano', pendentes.filter((p) => p.prazo === 'ano')],
  ]
  const feitos = estado.planos.filter((p) => p.feito)

  return (
    <>
      <header className="topo"><div><div className="sub">O que vem pela frente</div><h1>Planos</h1></div><BotaoGoogle /></header>
      <div className="cols">
        <section className="col-2">
          <h2>A fazer</h2>
          <form className="card" onSubmit={addPlano} aria-label="Nova tarefa ou compromisso">
            <div className="campo"><label className="label" htmlFor="p-tit">O que precisa fazer</label>
              <input id="p-tit" className="input" placeholder="Ex.: atualizar documento no cartório, marcar cabeleireiro" value={pTit} onChange={(e) => setPTit(e.target.value)} /></div>
            <div className="campo"><span className="label">Quando</span>
              <div className="pills" role="group" aria-label="Quando">
                {PRAZOS.map(([id, nome]) => <button type="button" key={id} className={`pill${pPrazo === id ? ' on' : ''}`} onClick={() => setPPrazo(id)}>{nome}</button>)}
              </div></div>
            {pPrazo === 'data' && (
              <div className="grid2">
                <div className="campo"><label className="label" htmlFor="p-data">Data</label><input id="p-data" type="date" className="input" value={pData} onChange={(e) => setPData(e.target.value)} /></div>
                <div className="campo"><label className="label" htmlFor="p-hora">Horário (opcional)</label><input id="p-hora" type="time" className="input" value={pHora} onChange={(e) => setPHora(e.target.value)} /></div>
              </div>
            )}
            <div className="campo"><label className="label" htmlFor="p-obs">Observação (opcional)</label><input id="p-obs" className="input" value={pObs} onChange={(e) => setPObs(e.target.value)} /></div>
            {pErro && <div className="erro" role="alert">{pErro}</div>}
            <button className="btn claro" type="submit" style={{ alignSelf: 'flex-start' }}>Adicionar</button>
          </form>
          {pendentes.length === 0 && <p className="vazio">Nada pendente.</p>}
          {grupos.filter(([, xs]) => xs.length).map(([titulo, xs]) => (
            <div key={titulo} className="grupo-tarefas">
              <div className="sub-titulo">{titulo}</div>
              {xs.map((p) => <Tarefa key={p.id} p={p} hoje={hoje} onAlternar={() => alternar(p.id)} onRemover={() => remover('planos', p.id, p.titulo)} />)}
            </div>
          ))}
          {feitos.length > 0 && (
            <details className="grupo-tarefas">
              <summary className="sub-titulo">Feitos ({feitos.length})</summary>
              {feitos.map((p) => <Tarefa key={p.id} p={p} hoje={hoje} onAlternar={() => alternar(p.id)} onRemover={() => remover('planos', p.id, p.titulo)} />)}
            </details>
          )}
        </section>
        <section className="col-1">
          <h2>Quero comprar</h2>
          <form className="card" onSubmit={addDesejo} aria-label="Novo item para comprar">
            <div className="grid2">
              <div className="campo"><label className="label" htmlFor="d-nome">Item</label><input id="d-nome" className="input" value={dNome} onChange={(e) => setDNome(e.target.value)} /></div>
              <div className="campo"><label className="label" htmlFor="d-preco">Preço estimado</label><input id="d-preco" className="input" inputMode="decimal" placeholder="0,00" value={dPreco} onChange={(e) => setDPreco(e.target.value)} /></div>
            </div>
            <div className="pills" role="group" aria-label="Prioridade">
              {(['alta', 'media', 'baixa'] as const).map((p) => <button type="button" key={p} className={`pill${dPrior === p ? ' on' : ''}`} onClick={() => setDPrior(p)}>{PRIOR[p]}</button>)}
            </div>
            {dErro && <div className="erro" role="alert">{dErro}</div>}
            <button className="btn claro" type="submit">Adicionar item</button>
          </form>
          {desejos.length === 0 && <p className="vazio">Nada na lista ainda.</p>}
          {desejos.map((d) => {
            const pct = Math.min(100, (d.guardado / d.preco) * 100)
            return (
              <div key={d.id} className={`item${d.prioridade === 'alta' && !d.comprado ? ' alta' : ''}${d.comprado ? ' feito' : ''}`}>
                <div className="linha" style={{ alignItems: 'flex-start' }}>
                  <div><div className="forte" style={{ fontSize: 16 }}>{d.nome}</div><div className="sub">Estimado: {fmt(d.preco)}</div></div>
                  <span className={`tag${d.prioridade === 'alta' ? ' alta' : ''}`}>{d.comprado ? 'Comprado' : PRIOR[d.prioridade]}</span>
                </div>
                {!d.comprado && <>
                  <div className="linha sub">
                    <label htmlFor={`g-${d.id}`}>Guardado até agora (R$)</label>
                    <input id={`g-${d.id}`} key={`${d.id}-${d.guardado}`} className="input mini" inputMode="decimal" defaultValue={d.guardado ? valorParaCampo(d.guardado) : ''} placeholder="0,00" onBlur={(e) => guardado(d.id, e.target.value)} />
                  </div>
                  <div className="barra"><div className="yel" style={{ width: `${pct}%` }} /></div>
                </>}
                <div className="linha">
                  {!d.comprado ? <button className="btn peq" onClick={() => comprei(d)}>Comprei · lançar como gasto</button> : <span />}
                  <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Remover ${d.nome}`} onClick={() => remover('desejos', d.id, d.nome)}><Icone n="lixo" s={16} /></button>
                </div>
              </div>
            )
          })}
        </section>
      </div>
    </>
  )
}

const PRAZOS: [Prazo, string][] = [['data', 'Data marcada'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['ano', 'Este ano']]

/** Último dia do período em que a tarefa foi criada (domingo da semana, fim do mês ou do ano). */
function limite(p: Plano) {
  if (p.prazo === 'data') return p.data ?? ''
  const d = new Date(`${p.criadoEm}T12:00:00`)
  if (p.prazo === 'semana') d.setDate(d.getDate() + ((7 - d.getDay()) % 7))
  else if (p.prazo === 'mes') d.setMonth(d.getMonth() + 1, 0)
  else d.setMonth(12, 0)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function Tarefa({ p, hoje, onAlternar, onRemover }: { p: Plano; hoje: string; onAlternar: () => void; onRemover: () => void }) {
  const ate = limite(p)
  const atrasada = !p.feito && ate !== '' && ate < hoje
  return (
    <div className={`item tarefa${p.feito ? ' feito' : ''}${atrasada ? ' atrasada' : ''}`}>
      <button className={`check${p.feito ? ' on' : ''}`} aria-label={p.feito ? `Desmarcar ${p.titulo}` : `Marcar ${p.titulo} como feito`} aria-pressed={p.feito} onClick={onAlternar}><Icone n="check" s={14} w={2.8} /></button>
      <div className="tarefa-txt">
        <div className="forte" style={{ textDecoration: p.feito ? 'line-through' : undefined }}>{p.titulo}</div>
        <div className="sub">
          {p.prazo === 'data' ? <><Icone n="cal" s={14} /> {dataBR(p.data!)}{p.hora ? ` às ${p.hora}` : ''}</> : <>até {dataBR(ate)}</>}
          {atrasada && <span className="vermelho"> · atrasada</span>}
          {p.obs ? ` · ${p.obs}` : ''}
        </div>
      </div>
      <button className="icone-btn mini" aria-label={`Remover ${p.titulo}`} onClick={onRemover}><Icone n="lixo" s={16} /></button>
    </div>
  )
}
