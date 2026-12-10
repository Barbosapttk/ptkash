import { useEffect, useRef, useState } from 'react'
import { aportesDe, rendimentoInvestimento, resgatesDe, saldoInvestimento, useStore } from '../store'
import { CAT_INVEST, TIPO_RESGATE, TIPOS_INVESTIMENTO } from '../seed'
import type { Investimento } from '../types'
import { dataBR, fmt, hojeISO, mesDe, parseValor, uid, valorParaCampo } from '../util'
import { Icone, Janela, Kpi, confirmar, toast } from '../components/ui'

const pct = (v: number, base: number) => (base > 0 ? `${v >= 0 ? '+' : ''}${((v / base) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '')

/** Investimentos: onde o dinheiro está guardado, quanto rendeu e quanto falta para a meta. */
export function Investimentos() {
  const { estado, atualizar, abrirModal } = useStore()
  const [editando, setEditando] = useState<string | null>(null)
  const lista = [...estado.investimentos].sort((a, b) => saldoInvestimento(estado, b.id) - saldoInvestimento(estado, a.id))
  const total = lista.reduce((s, i) => s + saldoInvestimento(estado, i.id), 0)
  const rend = lista.reduce((s, i) => s + rendimentoInvestimento(estado, i.id).rendimento, 0)
  const mes = mesDe(hojeISO())
  const aportesMes = estado.lancamentos.filter((l) => l.investimentoId && mesDe(l.data) === mes).reduce((s, l) => s + l.valor, 0)
  // Quanto há em cada tipo de investimento
  const porTipo = Object.entries(lista.reduce<Record<string, number>>((m, i) => ({ ...m, [i.tipo]: (m[i.tipo] ?? 0) + saldoInvestimento(estado, i.id) }), {})).sort((a, b) => b[1] - a[1])

  async function excluir(i: Investimento) {
    const movs = aportesDe(estado, i.id).length + resgatesDe(estado, i.id).length
    if (!(await confirmar(movs ? `Excluir "${i.nome}"? Os aportes e resgates já lançados continuam nos lançamentos, só deixam de estar ligados a ele.` : `Excluir "${i.nome}"?`))) return
    atualizar((s) => ({
      ...s,
      investimentos: s.investimentos.filter((x) => x.id !== i.id),
      lancamentos: s.lancamentos.map((l) => (l.investimentoId === i.id ? { ...l, investimentoId: undefined } : l)),
      rendas: s.rendas.map((r) => (r.investimentoId === i.id ? { ...r, investimentoId: undefined } : r)),
    }))
  }

  return (
    <>
      <header className="topo"><div><div className="sub">Seu dinheiro guardado e investido</div><h1>Investimentos</h1></div></header>

      <div className="kpis kpis-invest">
        <Kpi label="Total investido" valor={fmt(total)} nota={`${lista.length} ${lista.length === 1 ? 'aplicação' : 'aplicações'}`} />
        <Kpi label="Rendimento" valor={`${rend >= 0 ? '' : '−'}${fmt(Math.abs(rend))}`} nota={rend ? `${pct(rend, total - rend)} sobre o que você colocou` : 'Atualize o saldo para ver quanto rendeu'} cor={rend >= 0 ? '#5fc9ae' : 'var(--red-txt)'} />
        <Kpi label="Aportes este mês" valor={fmt(aportesMes)} nota="Entram nas despesas do mês" />
      </div>

      <div className="grid-invest">
        <section className="card">
          <div className="card-head"><h2>Suas aplicações</h2><span className="sub">Aporte sai do mês como gasto; resgate entra como entrada</span></div>
          {lista.length === 0 && <p className="vazio">Nenhum investimento ainda. Cadastre ao lado onde seu dinheiro está guardado.</p>}
          <div className="pend-lista">
            {lista.map((i) => editando === i.id
              ? <FormInvestimento key={i.id} orig={i} onFim={() => setEditando(null)} />
              : <ItemInvestimento key={i.id} i={i} onEditar={() => setEditando(i.id)} onExcluir={() => excluir(i)} abrir={(acao) => abrirModal(`invest:${acao}:${i.id}`)} />)}
          </div>
        </section>
        <div className="col-lado">
          <section className="card">
            <h2>Novo investimento</h2>
            {editando === null ? <FormInvestimento /> : <p className="sub" style={{ margin: 0 }}>Termine a edição para adicionar outro.</p>}
          </section>
          {porTipo.length > 0 && total > 0 && (
            <section className="card">
              <h2>Onde está o dinheiro</h2>
              {porTipo.map(([tipo, v]) => (
                <div className="tipo-invest" key={tipo}>
                  <div className="linha" style={{ padding: 0, border: 0 }}><span>{tipo}</span><span className="forte">{fmt(v)} <span className="sub">{Math.round((v / total) * 100)}%</span></span></div>
                  <div className="barra" aria-hidden="true"><div style={{ width: `${(v / total) * 100}%`, background: '#00a888' }} /></div>
                </div>
              ))}
            </section>
          )}
        </div>
      </div>
    </>
  )
}

function ItemInvestimento({ i, onEditar, onExcluir, abrir }: { i: Investimento; onEditar: () => void; onExcluir: () => void; abrir: (acao: 'aporte' | 'resgate' | 'saldo') => void }) {
  const { estado } = useStore()
  const saldo = saldoInvestimento(estado, i.id)
  const { investido, rendimento } = rendimentoInvestimento(estado, i.id)
  const ult = i.saldos.length > 1 ? i.saldos.at(-1) : undefined
  const historico = [
    ...aportesDe(estado, i.id).map((l) => ({ id: l.id, data: l.data, txt: 'Aporte', v: l.valor, sinal: '+' })),
    ...resgatesDe(estado, i.id).map((r) => ({ id: r.id, data: r.data, txt: 'Resgate', v: r.valor, sinal: '−' })),
    ...i.saldos.map((s, k) => ({ id: `s${k}`, data: s.data, txt: k === 0 ? 'Saldo inicial' : `Saldo conferido (${(s.ajuste ?? 0) >= 0 ? 'rendeu' : 'caiu'} ${fmt(Math.abs(s.ajuste ?? 0))})`, v: s.valor, sinal: '' })),
  ].sort((a, b) => b.data.localeCompare(a.data))
  return (
    <div className="pend">
      <div className="pend-topo">
        <div>
          <div className="forte">{i.nome}</div>
          <div className="sub">{i.tipo}{i.instituicao ? ` · ${i.instituicao}` : ''}</div>
        </div>
        <div className="pend-valor">
          <div className="forte valor-invest">{fmt(saldo)}</div>
          <div className="sub" style={{ color: rendimento > 0 ? '#5fc9ae' : rendimento < 0 ? 'var(--red-txt)' : undefined }}>
            {rendimento ? `${rendimento > 0 ? 'rendeu' : 'perdeu'} ${fmt(Math.abs(rendimento))} (${pct(rendimento, investido)})` : 'sem rendimento informado'}
          </div>
        </div>
      </div>
      {i.meta ? <>
        <div className="barra" aria-hidden="true"><div style={{ width: `${Math.min(100, (saldo / i.meta) * 100)}%`, background: '#00a888' }} /></div>
        <div className="sub">Meta {fmt(i.meta)} · {saldo >= i.meta ? 'meta alcançada ✓' : `faltam ${fmt(i.meta - saldo)} (${Math.round((saldo / i.meta) * 100)}%)`}</div>
      </> : null}
      {i.obs && <div className="sub">{i.obs}</div>}
      <div className="pend-acoes">
        <button className="btn peq red" onClick={() => abrir('aporte')}><Icone n="plus" s={14} /> Aporte</button>
        <button className="btn peq" onClick={() => abrir('resgate')}>Resgate</button>
        <button className="btn peq" title="Informe o saldo que aparece no banco/corretora para calcular o rendimento" onClick={() => abrir('saldo')}><Icone n="repetir" s={14} /> Atualizar saldo</button>
        <button className="icone-btn mini" aria-label={`Editar ${i.nome}`} title="Editar" onClick={onEditar}><Icone n="editar" s={16} /></button>
        <button className="icone-btn mini" aria-label={`Excluir ${i.nome}`} title="Excluir" onClick={onExcluir}><Icone n="lixo" s={16} /></button>
        <details className="pend-hist">
          <summary>Histórico{ult ? ` · saldo conferido em ${dataBR(ult.data)}` : ''}</summary>
          <ul>{historico.map((h) => <li key={h.id}><span>{dataBR(h.data)} · {h.txt}</span><span className="forte">{h.sinal}{fmt(h.v)}</span></li>)}</ul>
        </details>
      </div>
    </div>
  )
}

function FormInvestimento({ orig, onFim }: { orig?: Investimento; onFim?: () => void }) {
  const { atualizar } = useStore()
  const [nome, setNome] = useState(orig?.nome ?? '')
  const [tipo, setTipo] = useState(orig?.tipo ?? TIPOS_INVESTIMENTO[0])
  const [instituicao, setInstituicao] = useState(orig?.instituicao ?? '')
  const [saldo, setSaldo] = useState('')
  const [meta, setMeta] = useState(orig?.meta ? valorParaCampo(orig.meta) : '')
  const [obs, setObs] = useState(orig?.obs ?? '')
  const [erro, setErro] = useState('')
  const id = orig?.id ?? 'novo'
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) { setErro('Dê um nome (ex.: Reserva de emergência, CDB Inter).'); return }
    const s = parseValor(saldo)
    if (!orig && !(s >= 0)) { setErro('Digite quanto tem aplicado hoje (pode ser 0,00).'); return }
    const m = meta.trim() ? parseValor(meta) : undefined
    const novo: Investimento = { id: orig?.id ?? uid(), nome: nome.trim(), tipo, instituicao: instituicao.trim() || undefined, meta: m && m > 0 ? m : undefined, obs: obs.trim() || undefined, saldos: orig?.saldos ?? [{ data: hojeISO(), valor: s || 0 }] }
    atualizar((st) => ({ ...st, investimentos: orig ? st.investimentos.map((x) => (x.id === orig.id ? novo : x)) : [...st.investimentos, novo] }))
    toast(orig ? 'Investimento atualizado' : `${novo.nome} adicionado`)
    if (!orig) { setNome(''); setInstituicao(''); setSaldo(''); setMeta(''); setObs(''); setErro('') }
    onFim?.()
  }
  return (
    <form className="pend-form" onSubmit={salvar}>
      <div className="campo"><label className="label" htmlFor={`in-${id}`}>Nome</label>
        <input id={`in-${id}`} className="input" placeholder="Ex.: Reserva de emergência" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      <div className="campo"><label className="label" htmlFor={`it-${id}`}>Tipo</label>
        <select id={`it-${id}`} className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}>{TIPOS_INVESTIMENTO.map((t) => <option key={t}>{t}</option>)}</select></div>
      <div className="campo"><label className="label" htmlFor={`ii-${id}`}>Onde está (opcional)</label>
        <input id={`ii-${id}`} className="input" placeholder="Ex.: Nubank, XP, Inter" value={instituicao} onChange={(e) => setInstituicao(e.target.value)} /></div>
      {!orig && <div className="campo"><label className="label" htmlFor={`is-${id}`}>Quanto tem hoje (R$)</label>
        <input id={`is-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={saldo} onChange={(e) => setSaldo(e.target.value)} /></div>}
      <div className="campo"><label className="label" htmlFor={`im-${id}`}>Meta (opcional)</label>
        <input id={`im-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={meta} onChange={(e) => setMeta(e.target.value)} /></div>
      <div className="campo largo"><label className="label" htmlFor={`io-${id}`}>Observação (opcional)</label>
        <input id={`io-${id}`} className="input" placeholder="Ex.: rende 100% do CDI, liquidez diária" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
      {erro && <div className="erro largo" role="alert">{erro}</div>}
      <div className="largo" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="submit" className="btn red">{orig ? 'Salvar alterações' : 'Adicionar'}</button>
        {orig && <button type="button" className="btn" onClick={onFim}>Cancelar</button>}
      </div>
    </form>
  )
}

/** Janela de aporte, resgate ou atualização de saldo. */
export function MovimentoInvestimento({ acao, id, onFechar }: { acao: 'aporte' | 'resgate' | 'saldo'; id: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const inv = estado.investimentos.find((i) => i.id === id)
  const saldo = saldoInvestimento(estado, id)
  const [valor, setValor] = useState(acao === 'saldo' ? valorParaCampo(saldo) : '')
  const [data, setData] = useState(hojeISO())
  const [erro, setErro] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  if (!inv) return null
  const titulo = acao === 'aporte' ? `Aporte · ${inv.nome}` : acao === 'resgate' ? `Resgate · ${inv.nome}` : `Atualizar saldo · ${inv.nome}`
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0) && !(acao === 'saldo' && v === 0)) { setErro('Digite um valor maior que zero.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data.'); return }
    if (acao === 'resgate' && v > saldo + 0.001) { setErro(`O saldo é ${fmt(saldo)}. Atualize o saldo antes, se rendeu mais.`); return }
    if (acao === 'aporte') {
      // Aporte é dinheiro que sai do mês: vira gasto na categoria "Aportes em investimentos"
      atualizar((s) => ({
        ...s,
        categorias: s.categorias.some((c) => c.id === CAT_INVEST.id) ? s.categorias : [...s.categorias, CAT_INVEST],
        lancamentos: [...s.lancamentos, { id: uid(), data, valor: v, descricao: `Aporte: ${inv!.nome}`, categoriaId: CAT_INVEST.id, pagamento: 'pix', investimentoId: id }],
      }))
      toast(`Aporte de ${fmt(v)} em ${inv!.nome}`)
    } else if (acao === 'resgate') {
      atualizar((s) => ({
        ...s,
        tiposEntrada: s.tiposEntrada.some((t) => t.id === TIPO_RESGATE.id) ? s.tiposEntrada : [...s.tiposEntrada, TIPO_RESGATE],
        rendas: [...s.rendas, { id: uid(), data, valor: v, descricao: `Resgate: ${inv!.nome}`, tipoId: TIPO_RESGATE.id, investimentoId: id }],
      }))
      toast(`Resgate de ${fmt(v)} de ${inv!.nome}`)
    } else {
      // Guarda o valor informado e a diferença para o saldo calculado (é o rendimento do período)
      const dif = Math.round((v - saldo) * 100) / 100
      atualizar((s) => ({ ...s, investimentos: s.investimentos.map((x) => (x.id === id ? { ...x, saldos: [...x.saldos, { data, valor: v, ajuste: dif }] } : x)) }))
      toast(dif ? `Saldo atualizado: ${dif > 0 ? 'rendeu' : 'caiu'} ${fmt(Math.abs(dif))}` : 'Saldo atualizado')
    }
    onFechar()
  }
  return (
    <Janela titulo={titulo} onFechar={onFechar} largura={460}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sub">Saldo agora: <strong>{fmt(saldo)}</strong>{acao === 'aporte' ? ' · o aporte entra nas despesas do mês' : acao === 'resgate' ? ' · o resgate entra como entrada do mês' : ' · digite o valor que aparece no banco ou na corretora'}</div>
        <div className="campo"><label className="label" htmlFor="mv-valor">{acao === 'saldo' ? 'Saldo atual (R$)' : 'Valor (R$)'}</label>
          <input id="mv-valor" ref={ref} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        <div className="campo"><label className="label" htmlFor="mv-data">Data</label>
          <input id="mv-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div><button type="submit" className="btn red">Salvar</button></div>
      </form>
    </Janela>
  )
}
