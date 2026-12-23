import { useNovaTarefa } from '../components/Tarefas'
import { EM_TESTE } from '../recursos'
import { useState } from 'react'
import { pagoDaPendencia, saldoDaPendencia, somaDiasISO, useStore } from '../store'
import { CAT_DIVIDAS, TIPO_TERCEIROS } from '../seed'
import type { Estado, Pendencia } from '../types'
import { dataBR, fmt, hojeISO, mesDe, nomeMes, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { Icone, Kpi, confirmar, toast } from '../components/ui'

type Lado = 'devo' | 'recebo'

/** Dívida parcelada (1.2, em teste): a conta fixa da parcela ligada à pendência, quantas faltam e quando termina. */
export function parcelamentoDaDivida(e: Estado, p: Pendencia) {
  const conta = e.contas.find((c) => c.tipo === 'despesa' && c.pendenciaId === p.id)
  if (!conta || !(conta.valor > 0)) return null
  const saldo = saldoDaPendencia(e, p.id)
  const faltam = Math.ceil(Math.round((saldo / conta.valor) * 100) / 100)
  // Mês da última parcela: conta a partir da próxima ainda não paga
  const pagaEsteMes = e.lancamentos.some((l) => l.contaId === conta.id && mesDe(l.data) === mesDe(hojeISO()))
  const primeira = pagaEsteMes ? somaMes(mesDe(hojeISO()), 1) : mesDe(hojeISO())
  return { conta, faltam, termina: faltam > 0 ? somaMes(primeira, faltam - 1) : undefined }
}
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
      contas: s.contas.map((c) => (c.pendenciaId === p.id ? { ...c, pendenciaId: undefined } : c)),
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
  const { estado, atualizar } = useStore()
  const pago = pagoDaPendencia(estado, p.id)
  const saldo = saldoDaPendencia(estado, p.id)
  const historico = (p.tipo === 'devo'
    ? estado.lancamentos.filter((l) => l.pendenciaId === p.id).map((l) => ({ id: l.id, data: l.data, valor: l.valor }))
    : estado.rendas.filter((r) => r.pendenciaId === p.id).map((r) => ({ id: r.id, data: r.data, valor: r.valor }))
  ).sort((a, b) => b.data.localeCompare(a.data))
  const pct = p.valor ? Math.min(100, (pago / p.valor) * 100) : 0
  const parc = EM_TESTE && p.tipo === 'devo' ? parcelamentoDaDivida(estado, p) : null
  const mudar = (perdoado: Pendencia['perdoado']) => atualizar((s) => ({ ...s, pendencias: s.pendencias.map((x) => (x.id === p.id ? { ...x, perdoado } : x)) }))
  async function perdoar() {
    const txt = p.tipo === 'recebo'
      ? `Perdoar os ${fmt(saldo)} que ${p.pessoa} ainda te deve? A pendência fica como quitada, com o histórico guardado. Nenhuma entrada é lançada.`
      : `Registrar que ${p.pessoa} perdoou os ${fmt(saldo)} que faltavam? A dívida fica como quitada, com o histórico guardado. Nenhum gasto é lançado.`
    if (!(await confirmar(txt))) return
    mudar({ valor: Math.round(((p.perdoado?.valor ?? 0) + saldo) * 100) / 100, data: hojeISO() }); toast(p.tipo === 'recebo' ? 'Pendência perdoada' : 'Dívida perdoada')
  }
  return (
    <div className="pend">
      <div className="pend-topo">
        <div>
          <div className="forte">{p.pessoa}{saldo <= 0 && <span className="verde"> ✓</span>}</div>
          <div className="sub">{p.descricao ? `${p.descricao} · ` : ''}desde {dataBR(p.criadaEm)}</div>
        </div>
        <div className="pend-valor">
          <div className="forte">{saldo > 0 ? `Faltam ${fmt(saldo)}` : p.perdoado ? 'Perdoada' : p.tipo === 'devo' ? 'Quitada' : 'Recebida'}</div>
          <div className="sub">{fmt(pago)} de {fmt(p.valor)}</div>
        </div>
      </div>
      <div className="barra" aria-hidden="true"><div style={{ width: `${pct}%`, background: p.tipo === 'devo' ? 'var(--red)' : '#00a888' }} /></div>
      {parc && saldo > 0 && <div className="sub pend-parcela"><Icone n="cal" s={13} /> Parcela de {fmt(parc.conta.valor)} todo dia {parc.conta.diaVencimento ?? '—'} · faltam {parc.faltam} {parc.faltam === 1 ? 'parcela' : 'parcelas'}{parc.termina ? ` · termina em ${nomeMes(parc.termina).toLowerCase()}` : ''}</div>}
      {p.obs && <div className="sub">{p.obs}</div>}
      {p.perdoado && <div className="sub">{fmt(p.perdoado.valor)} perdoado em {dataBR(p.perdoado.data)} · <button className="link" onClick={() => { mudar(undefined); toast('Perdão desfeito') }}>Desfazer</button></div>}
      <div className="pend-acoes">
        {acao && <button className="btn peq red" onClick={onRegistrar}><Icone n={p.tipo === 'devo' ? 'saida' : 'entrada'} s={14} /> {acao}</button>}
        {EM_TESTE && saldo > 0 && <button className="btn peq" onClick={() => novaTarefa(p.tipo === 'recebo'
          ? { titulo: `Cobrar ${p.pessoa} (${fmt(saldo)})`, repete: 'quinzenal', data: somaDiasISO(hojeISO(), 3), area: 'financas', origem: { tipo: 'pendencia', id: p.id } }
          : { titulo: `Pagar ${p.pessoa} (${fmt(saldo)})`, area: 'financas', origem: { tipo: 'pendencia', id: p.id } })}><Icone n="bell" s={14} /> {p.tipo === 'recebo' ? 'Lembrar de cobrar' : 'Lembrete'}</button>}
        {saldo > 0 && <button className="link" onClick={perdoar}>{p.tipo === 'recebo' ? 'Perdoar o resto' : 'Perdoaram o resto'}</button>}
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
  const { estado, atualizar } = useStore()
  const [lado, setLado] = useState<Lado>(orig?.tipo ?? 'devo')
  // Dívida parcelada (1.2, em teste): parcela fixa todo mês, que aparece em A pagar
  const contaLigada = orig ? estado.contas.find((c) => c.tipo === 'despesa' && c.pendenciaId === orig.id) : undefined
  const [parcelada, setParcelada] = useState(!!contaLigada)
  const [usarConta, setUsarConta] = useState(contaLigada?.id ?? '')
  const [parcela, setParcela] = useState(contaLigada ? valorParaCampo(contaLigada.valor) : '')
  const [diaVenc, setDiaVenc] = useState(String(contaLigada?.diaVencimento ?? ''))
  const contasLivres = estado.contas.filter((c) => c.tipo === 'despesa' && (!c.pendenciaId || c.pendenciaId === orig?.id))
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
    const vp = parseValor(parcela), dv = Number(diaVenc)
    const comParcela = EM_TESTE && lado === 'devo' && parcelada
    if (comParcela && !usarConta && !(vp > 0)) { setErro('Digite o valor da parcela.'); return }
    if (comParcela && !usarConta && !(dv >= 1 && dv <= 31)) { setErro('Digite o dia do vencimento (1 a 31).'); return }
    const p: Pendencia = { id: orig?.id ?? uid(), tipo: lado, pessoa: pessoa.trim(), descricao: descricao.trim() || undefined, valor: v, criadaEm: desde, obs: obs.trim() || undefined }
    atualizar((s) => {
      let contas = s.contas.map((c) => (c.pendenciaId === p.id && (!comParcela || c.id !== usarConta) ? { ...c, pendenciaId: undefined } : c))
      let categorias = s.categorias
      if (comParcela) {
        if (!categorias.some((c) => c.id === CAT_DIVIDAS.id)) categorias = [...categorias, CAT_DIVIDAS]
        const dados = { ...(vp > 0 ? { valor: vp } : {}), ...(dv >= 1 && dv <= 31 ? { diaVencimento: dv } : {}), pendenciaId: p.id }
        contas = usarConta
          ? contas.map((c) => (c.id === usarConta ? { ...c, ...dados } : c))
          : [...contas, { id: uid(), nome: `Parcela: ${p.pessoa}`, valor: vp, diaVencimento: dv, tipo: 'despesa', categoriaId: CAT_DIVIDAS.id, faturasPagas: [], pendenciaId: p.id }]
      }
      return { ...s, categorias, contas, pendencias: orig ? s.pendencias.map((x) => (x.id === orig.id ? p : x)) : [...s.pendencias, p] }
    })
    toast(orig ? 'Pendência atualizada' : lado === 'devo' ? `Dívida com ${p.pessoa} adicionada` : `${p.pessoa} te deve ${fmt(v)}`)
    if (!orig) { setPessoa(''); setDescricao(''); setValor(''); setObs(''); setErro(''); setParcelada(false); setParcela(''); setDiaVenc(''); setUsarConta('') }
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
      {EM_TESTE && lado === 'devo' && <div className="campo largo">
        <label className="opcao-check"><input type="checkbox" checked={parcelada} onChange={(e) => setParcelada(e.target.checked)} /> Pago em parcelas fixas todo mês (empréstimo, acordo, financiamento)</label>
        {parcelada && <>
          <p className="sub" style={{ margin: '4px 0 8px' }}>A parcela aparece sozinha em A pagar, com aviso e Google Agenda. Cada "Paguei" desconta do valor que falta. Em "Valor total", coloque quanto falta pagar hoje.</p>
          <div className="grid3">
            <div className="campo"><label className="label" htmlFor={`pc-${id}`}>Já é uma conta fixa?</label>
              <select id={`pc-${id}`} className="input" value={usarConta} onChange={(e) => { setUsarConta(e.target.value); const c = estado.contas.find((x) => x.id === e.target.value); if (c) { setParcela(c.valor > 0 ? valorParaCampo(c.valor) : ''); setDiaVenc(String(c.diaVencimento ?? '')) } }}>
                <option value="">Não, criar a parcela</option>
                {contasLivres.map((c) => <option key={c.id} value={c.id}>Usar "{c.nome}"</option>)}
              </select></div>
            <div className="campo"><label className="label" htmlFor={`pa-${id}`}>Valor da parcela (R$)</label>
              <input id={`pa-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={parcela} onChange={(e) => setParcela(e.target.value)} /></div>
            <div className="campo"><label className="label" htmlFor={`pdv-${id}`}>Dia do vencimento</label>
              <input id={`pdv-${id}`} className="input" type="number" min={1} max={31} placeholder="Ex.: 16" value={diaVenc} onChange={(e) => setDiaVenc(e.target.value)} /></div>
          </div>
        </>}
      </div>}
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
