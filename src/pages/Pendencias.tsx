import { useNovaTarefa } from '../components/Tarefas'
import { EM_TESTE } from '../recursos'
import { useState } from 'react'
import { pagoDaPendencia, saldoDaPendencia, somaDiasISO, useStore } from '../store'
import { CAT_DIVIDAS, TIPO_TERCEIROS } from '../seed'
import type { Pendencia } from '../types'
import { dataBR, fmt, hojeISO, parseValor, uid, valorParaCampo } from '../util'
import { Icone, Kpi, confirmar, toast } from '../components/ui'

type Lado = 'devo' | 'recebo'
const TEXTO: Record<Lado, { aba: string; pessoa: string; exemplo: string; acao: string; vazio: string; quitada: string }> = {
  devo: { aba: 'Eu devo', pessoa: 'Para quem você deve', exemplo: 'Ex.: um banco, um amigo', acao: 'Registrar pagamento', vazio: 'Nenhuma dívida em aberto.', quitada: 'Quitadas' },
  recebo: { aba: 'Me devem', pessoa: 'Quem te deve', exemplo: 'Ex.: Ricardo', acao: 'Registrar recebimento', vazio: 'Ninguém te deve nada no momento.', quitada: 'Recebidas' },
}

/** Pendências: dívidas sem data certa para pagar (Eu devo) e valores que outras pessoas te devem (Me devem). */
export function Pendencias() {
  const { estado, atualizar, abrirModal, setRascunho } = useStore()
  const [editando, setEditando] = useState<string | null>(null)
  const total = (l: Lado) => estado.pendencias.filter((p) => p.tipo === l).reduce((s, p) => s + saldoDaPendencia(estado, p.id), 0)

  function registrar(p: Pendencia) {
    const saldo = saldoDaPendencia(estado, p.id)
    if (p.tipo === 'devo') {
      // Pagamento de dívida é um gasto do mês (categoria "Pagamento de dívidas")
      if (!estado.categorias.some((c) => c.id === CAT_DIVIDAS.id)) atualizar((s) => ({ ...s, categorias: [...s.categorias, CAT_DIVIDAS] }))
      setRascunho({ valor: valorParaCampo(saldo), descricao: `Pagamento: ${p.pessoa}${p.descricao ? ` (${p.descricao})` : ''}`, categoriaId: CAT_DIVIDAS.id, pendenciaId: p.id })
      abrirModal('gasto')
    } else {
      if (!estado.tiposEntrada.some((x) => x.id === TIPO_TERCEIROS.id)) atualizar((s) => ({ ...s, tiposEntrada: [...s.tiposEntrada, TIPO_TERCEIROS] }))
      abrirModal(`receber:${p.id}`)
    }
  }
  async function excluir(p: Pendencia) {
    const pagos = pagoDaPendencia(estado, p.id)
    if (!(await confirmar(pagos ? `Excluir "${p.pessoa}"? Os ${p.tipo === 'devo' ? 'pagamentos' : 'recebimentos'} já lançados (${fmt(pagos)}) continuam nos lançamentos, só deixam de estar ligados a esta pendência.` : `Excluir "${p.pessoa}"?`))) return
    atualizar((s) => ({
      ...s,
      pendencias: s.pendencias.filter((x) => x.id !== p.id),
      lancamentos: s.lancamentos.map((l) => (l.pendenciaId === p.id ? { ...l, pendenciaId: undefined } : l)),
      rendas: s.rendas.map((r) => (r.pendenciaId === p.id ? { ...r, pendenciaId: undefined } : r)),
    }))
  }

  /** Um quadro por lado: as pendências em aberto e, embaixo, as quitadas. */
  const quadro = (lado: Lado) => {
    const t = TEXTO[lado]
    const lista = estado.pendencias.filter((p) => p.tipo === lado)
    const abertas = lista.filter((p) => saldoDaPendencia(estado, p.id) > 0).sort((a, b) => saldoDaPendencia(estado, b.id) - saldoDaPendencia(estado, a.id))
    const quitadas = lista.filter((p) => saldoDaPendencia(estado, p.id) <= 0)
    return (
      <section className="card metade-card">
        <div className="card-head"><h2>{t.aba}</h2><span className="sub">{lado === 'devo' ? 'Cada pagamento entra como gasto do mês' : 'Cada valor recebido entra como entrada do mês'}</span></div>
        {abertas.length === 0 && <p className="vazio">{t.vazio}</p>}
        <div className="pend-lista">
          {abertas.map((p) => editando === p.id
            ? <FormPendencia key={p.id} orig={p} onFim={() => setEditando(null)} />
            : <ItemPendencia key={p.id} p={p} acao={t.acao} onRegistrar={() => registrar(p)} onEditar={() => setEditando(p.id)} onExcluir={() => excluir(p)} />)}
        </div>
        {quitadas.length > 0 && (
          <details>
            <summary className="forte">{t.quitada} ({quitadas.length})</summary>
            <div className="pend-lista" style={{ marginTop: 12 }}>
              {quitadas.map((p) => editando === p.id
                ? <FormPendencia key={p.id} orig={p} onFim={() => setEditando(null)} />
                : <ItemPendencia key={p.id} p={p} acao="" onEditar={() => setEditando(p.id)} onExcluir={() => excluir(p)} />)}
            </div>
          </details>
        )}
      </section>
    )
  }

  return (
    <>
      <header className="topo"><div><div className="sub">Dívidas e valores a receber, sem data certa</div><h1>Pendências</h1></div></header>

      <div className="kpis kpis-pend">
        <Kpi label="Eu devo" valor={fmt(total('devo'))} nota={`${estado.pendencias.filter((p) => p.tipo === 'devo' && saldoDaPendencia(estado, p.id) > 0).length} em aberto`} cor="var(--red-txt)" />
        <Kpi label="Me devem" valor={fmt(total('recebo'))} nota={`${estado.pendencias.filter((p) => p.tipo === 'recebo' && saldoDaPendencia(estado, p.id) > 0).length} em aberto`} cor="#5fc9ae" />
      </div>

      <div className="cols alinhar">
        <div className="metade">{quadro('devo')}</div>
        <div className="metade">{quadro('recebo')}</div>
      </div>

      <section className="card">
        <h2>Registrar pendência</h2>
        <FormPendencia />
      </section>
    </>
  )
}

function ItemPendencia({ p, acao, onRegistrar, onEditar, onExcluir }: { p: Pendencia; acao: string; onRegistrar?: () => void; onEditar: () => void; onExcluir: () => void }) {
  const novaTarefa = useNovaTarefa()
  const { estado } = useStore()
  const pago = pagoDaPendencia(estado, p.id)
  const saldo = saldoDaPendencia(estado, p.id)
  const historico = (p.tipo === 'devo'
    ? estado.lancamentos.filter((l) => l.pendenciaId === p.id).map((l) => ({ id: l.id, data: l.data, valor: l.valor }))
    : estado.rendas.filter((r) => r.pendenciaId === p.id).map((r) => ({ id: r.id, data: r.data, valor: r.valor }))
  ).sort((a, b) => b.data.localeCompare(a.data))
  const pct = p.valor ? Math.min(100, (pago / p.valor) * 100) : 0
  return (
    <div className="pend">
      <div className="pend-topo">
        <div>
          <div className="forte">{p.pessoa}{saldo <= 0 && <span className="verde"> ✓</span>}</div>
          <div className="sub">{p.descricao ? `${p.descricao} · ` : ''}desde {dataBR(p.criadaEm)}</div>
        </div>
        <div className="pend-valor">
          <div className="forte">{saldo > 0 ? `Faltam ${fmt(saldo)}` : p.tipo === 'devo' ? 'Quitada' : 'Recebida'}</div>
          <div className="sub">{fmt(pago)} de {fmt(p.valor)}</div>
        </div>
      </div>
      <div className="barra" aria-hidden="true"><div style={{ width: `${pct}%`, background: p.tipo === 'devo' ? 'var(--red)' : '#00a888' }} /></div>
      {p.obs && <div className="sub">{p.obs}</div>}
      <div className="pend-acoes">
        {acao && <button className="btn peq red" onClick={onRegistrar}><Icone n={p.tipo === 'devo' ? 'saida' : 'entrada'} s={14} /> {acao}</button>}
        {EM_TESTE && saldo > 0 && <button className="btn peq" onClick={() => novaTarefa(p.tipo === 'recebo'
          ? { titulo: `Cobrar ${p.pessoa} (${fmt(saldo)})`, repete: 'quinzenal', data: somaDiasISO(hojeISO(), 3), area: 'financas', origem: { tipo: 'pendencia', id: p.id } }
          : { titulo: `Pagar ${p.pessoa} (${fmt(saldo)})`, area: 'financas', origem: { tipo: 'pendencia', id: p.id } })}><Icone n="bell" s={14} /> {p.tipo === 'recebo' ? 'Lembrar de cobrar' : 'Lembrete'}</button>}
        <button className="icone-btn mini" aria-label={`Editar ${p.pessoa}`} title="Editar" onClick={onEditar}><Icone n="editar" s={16} /></button>
        <button className="icone-btn mini" aria-label={`Excluir ${p.pessoa}`} title="Excluir" onClick={onExcluir}><Icone n="lixo" s={16} /></button>
        {historico.length > 0 && (
          <details className="pend-hist">
            <summary>{historico.length} {p.tipo === 'devo' ? (historico.length === 1 ? 'pagamento' : 'pagamentos') : (historico.length === 1 ? 'recebimento' : 'recebimentos')}</summary>
            <ul>{historico.map((h) => <li key={h.id}><span>{dataBR(h.data)}</span><span className="forte">{fmt(h.valor)}</span></li>)}</ul>
          </details>
        )}
      </div>
    </div>
  )
}

function FormPendencia({ orig, onFim }: { orig?: Pendencia; onFim?: () => void }) {
  const { atualizar } = useStore()
  const [lado, setLado] = useState<Lado>(orig?.tipo ?? 'devo')
  const t = TEXTO[lado]
  const [pessoa, setPessoa] = useState(orig?.pessoa ?? '')
  const [descricao, setDescricao] = useState(orig?.descricao ?? '')
  const [valor, setValor] = useState(orig ? valorParaCampo(orig.valor) : '')
  const [desde, setDesde] = useState(orig?.criadaEm ?? hojeISO())
  const [obs, setObs] = useState(orig?.obs ?? '')
  const [erro, setErro] = useState('')
  const id = orig?.id ?? 'novo'
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!pessoa.trim()) { setErro(`Preencha ${lado === 'devo' ? 'para quem você deve' : 'quem te deve'}.`); return }
    if (!(v > 0)) { setErro('Digite o valor total, maior que zero.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(desde)) { setErro('Escolha a data.'); return }
    const p: Pendencia = { id: orig?.id ?? uid(), tipo: lado, pessoa: pessoa.trim(), descricao: descricao.trim() || undefined, valor: v, criadaEm: desde, obs: obs.trim() || undefined }
    atualizar((s) => ({ ...s, pendencias: orig ? s.pendencias.map((x) => (x.id === orig.id ? p : x)) : [...s.pendencias, p] }))
    toast(orig ? 'Pendência atualizada' : lado === 'devo' ? `Dívida com ${p.pessoa} adicionada` : `${p.pessoa} te deve ${fmt(v)}`)
    if (!orig) { setPessoa(''); setDescricao(''); setValor(''); setObs(''); setErro('') }
    onFim?.()
  }
  return (
    <form className="pend-form" onSubmit={salvar}>
      {!orig && <div className="campo largo"><span className="label" id="p-lado">Quem deve?</span>
        <div className="abas" role="radiogroup" aria-labelledby="p-lado">
          {(['devo', 'recebo'] as Lado[]).map((l) => (
            <button key={l} type="button" role="radio" aria-checked={lado === l} className={lado === l ? 'on' : ''} onClick={() => setLado(l)}>{l === 'devo' ? 'Eu devo para alguém' : 'Alguém me deve'}</button>
          ))}
        </div></div>}
      <div className="campo"><label className="label" htmlFor={`pp-${id}`}>{t.pessoa}</label>
        <input id={`pp-${id}`} className="input" placeholder={t.exemplo} value={pessoa} onChange={(e) => setPessoa(e.target.value)} /></div>
      <div className="campo"><label className="label" htmlFor={`pd-${id}`}>Do que se trata (opcional)</label>
        <input id={`pd-${id}`} className="input" placeholder={lado === 'devo' ? 'Ex.: cheque especial negociado' : 'Ex.: ingresso do show'} value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
      <div className="campo"><label className="label" htmlFor={`pv-${id}`}>Valor total (R$)</label>
        <input id={`pv-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
      <div className="campo"><label className="label" htmlFor={`pt-${id}`}>Desde</label>
        <input id={`pt-${id}`} type="date" className="input" value={desde} onChange={(e) => setDesde(e.target.value)} /></div>
      <div className="campo largo"><label className="label" htmlFor={`po-${id}`}>Observação (opcional)</label>
        <input id={`po-${id}`} className="input" placeholder="Ex.: combinei pagar quando der" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
      {erro && <div className="erro largo" role="alert">{erro}</div>}
      <div className="largo" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="submit" className="btn red">{orig ? 'Salvar alterações' : 'Registrar pendência'}</button>
        {orig && <button type="button" className="btn" onClick={onFim}>Cancelar</button>}
      </div>
    </form>
  )
}
