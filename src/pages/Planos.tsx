import { useState } from 'react'
import { useStore } from '../store'
import type { Desejo } from '../types'
import { dataBR, fmt, parseValor, uid, valorParaCampo } from '../util'
import { Icone, confirmar, toast } from '../components/ui'

const PRIOR: Record<Desejo['prioridade'], string> = { alta: 'Prioridade alta', media: 'Média', baixa: 'Baixa' }

export function Planos() {
  const { estado, atualizar, setRascunho, abrirModal } = useStore()
  const desejos = [...estado.desejos].sort((a, b) => Number(a.comprado) - Number(b.comprado) || 'amb'.indexOf(a.prioridade[0]) - 'amb'.indexOf(b.prioridade[0]))
  const planos = [...estado.planos].sort((a, b) => Number(a.feito) - Number(b.feito) || (a.data ?? '9').localeCompare(b.data ?? '9'))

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
    atualizar((s) => ({ ...s, desejos: s.desejos.map((x) => (x.id === d.id ? { ...x, comprado: true } : x)) }))
    setRascunho({ valor: valorParaCampo(d.preco), descricao: d.nome, categoriaId: 'diversos' })
    abrirModal('gasto')
    toast('Confira o valor e a forma de pagamento e salve o gasto')
  }

  // Novo plano
  const [pTit, setPTit] = useState(''), [pData, setPData] = useState(''), [pCusto, setPCusto] = useState(''), [pErro, setPErro] = useState('')
  function addPlano(e: React.FormEvent) {
    e.preventDefault()
    const c = pCusto.trim() ? parseValor(pCusto) : undefined
    if (!pTit.trim()) { setPErro('Escreva o que você quer fazer.'); return }
    if (c !== undefined && !(c >= 0)) { setPErro('Custo inválido.'); return }
    setPErro('')
    atualizar((s) => ({ ...s, planos: [...s.planos, { id: uid(), titulo: pTit.trim(), data: pData || undefined, custo: c, feito: false }] }))
    setPTit(''); setPData(''); setPCusto('')
  }
  const remover = async (tipo: 'desejos' | 'planos', id: string, nome: string) => {
    if (await confirmar(`Remover "${nome}"?`)) atualizar((s) => ({ ...s, [tipo]: (s[tipo] as { id: string }[]).filter((x) => x.id !== id) }))
  }

  return (
    <>
      <header className="topo"><div><div className="sub">O que vem pela frente</div><h1>Planos</h1></div></header>
      <div className="cols">
        <section className="col-1" style={{ flexBasis: 420 }}>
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
        <section className="col-1" style={{ flexBasis: 420 }}>
          <h2>Quero fazer</h2>
          <form className="card" onSubmit={addPlano} aria-label="Novo plano">
            <div className="campo"><label className="label" htmlFor="p-tit">Plano ou compromisso</label><input id="p-tit" className="input" value={pTit} onChange={(e) => setPTit(e.target.value)} /></div>
            <div className="grid2">
              <div className="campo"><label className="label" htmlFor="p-data">Data (opcional)</label><input id="p-data" type="date" className="input" value={pData} onChange={(e) => setPData(e.target.value)} /></div>
              <div className="campo"><label className="label" htmlFor="p-custo">Custo previsto</label><input id="p-custo" className="input" inputMode="decimal" placeholder="0,00" value={pCusto} onChange={(e) => setPCusto(e.target.value)} /></div>
            </div>
            {pErro && <div className="erro" role="alert">{pErro}</div>}
            <button className="btn claro" type="submit">Adicionar plano</button>
          </form>
          {planos.length === 0 && <p className="vazio">Nenhum plano ainda.</p>}
          {planos.map((p) => (
            <div key={p.id} className={`item${p.feito ? ' feito' : ''}`} style={p.data && !p.feito ? { borderLeft: '3px solid var(--yel)' } : undefined}>
              <div className="forte" style={{ fontSize: 16, textDecoration: p.feito ? 'line-through' : undefined }}>{p.titulo}</div>
              <div className="sub" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icone n="cal" s={16} /> {p.data ? dataBR(p.data) : 'Sem data ainda'}{p.custo ? ` · custo previsto ${fmt(p.custo)}` : ''}
              </div>
              <div className="linha">
                {p.data ? <span className="tag">Vai para o Google Agenda na etapa 4</span> : <span />}
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className={`btn peq${p.feito ? ' claro' : ''}`} onClick={() => atualizar((s) => ({ ...s, planos: s.planos.map((x) => (x.id === p.id ? { ...x, feito: !x.feito } : x)) }))}>
                    <Icone n="check" s={14} w={2.6} /> {p.feito ? 'Feito' : 'Marcar feito'}
                  </button>
                  <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Remover ${p.titulo}`} onClick={() => remover('planos', p.id, p.titulo)}><Icone n="lixo" s={16} /></button>
                </div>
              </div>
            </div>
          ))}
        </section>
      </div>
    </>
  )
}
