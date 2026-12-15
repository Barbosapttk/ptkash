import { buscarTaxasBC } from '../taxas'
import { useEffect, useRef, useState } from 'react'
import { aportesDe, estimativaInvestimento, rendimentoInvestimento, resgatesDe, saldoAtualInvestimento, saldoInvestimento, taxaAnual, useStore } from '../store'
import { CAT_INVEST, TIPO_RESGATE, TIPOS_INVESTIMENTO } from '../seed'
import { NOME_RENDIMENTO, type Investimento, type Rendimento, type TipoRendimento } from '../types'
import { dataBR, fmt, hojeISO, mesDe, parseValor, uid, valorParaCampo } from '../util'
import { Icone, Janela, Kpi, confirmar, toast } from '../components/ui'

const pct = (v: number, base: number) => (base > 0 ? `${v >= 0 ? '+' : ''}${((v / base) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '')

/** Investimentos: onde o dinheiro está guardado, quanto rendeu e quanto falta para a meta. */
export function Investimentos() {
  const { estado, atualizar, abrirModal } = useStore()
  const [editando, setEditando] = useState<string | null>(null)
  const lista = [...estado.investimentos].sort((a, b) => saldoAtualInvestimento(estado, b.id) - saldoAtualInvestimento(estado, a.id))
  const total = lista.reduce((s, i) => s + saldoAtualInvestimento(estado, i.id), 0)
  const estimado = lista.reduce((s, i) => s + estimativaInvestimento(estado, i.id).rendeu, 0)
  const rend = lista.reduce((s, i) => s + rendimentoInvestimento(estado, i.id).rendimento, 0) + estimado
  const mes = mesDe(hojeISO())
  const aportesMes = estado.lancamentos.filter((l) => l.investimentoId && mesDe(l.data) === mes).reduce((s, l) => s + l.valor, 0)
  // Quanto há em cada tipo de investimento
  const porTipo = Object.entries(lista.reduce<Record<string, number>>((m, i) => ({ ...m, [i.tipo]: (m[i.tipo] ?? 0) + saldoAtualInvestimento(estado, i.id) }), {})).sort((a, b) => b[1] - a[1])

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
        <Kpi label="Rendimento" valor={`${rend >= 0 ? '' : '−'}${fmt(Math.abs(rend))}`} nota={rend ? `${pct(rend, total - rend)} sobre o que você colocou${estimado ? ` · ${fmt(estimado)} estimado` : ''}` : 'Diga como cada um rende ou confira o saldo'} cor={rend >= 0 ? '#5fc9ae' : 'var(--red-txt)'} />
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
          <TaxasReferencia />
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
  const est = estimativaInvestimento(estado, i.id)
  const saldo = est.estimado ?? est.conferido
  const { investido, rendimento: rendConferido } = rendimentoInvestimento(estado, i.id)
  const rendimento = Math.round((rendConferido + (est.estimado !== null ? est.rendeu : 0)) * 100) / 100
  const t = taxaAnual(estado, i)
  const comoRende = i.rendimento ? descreverRendimento(i.rendimento) : ''
  const faltaTaxa = i.rendimento && i.rendimento.tipo !== 'variavel' && t === null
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
          <div className="sub">{i.tipo}{i.instituicao ? ` · ${i.instituicao}` : ''}{comoRende ? ` · ${comoRende}` : ''}</div>
        </div>
        <div className="pend-valor">
          <div className="forte valor-invest">{fmt(saldo)}</div>
          <div className="sub" style={{ color: rendimento > 0 ? '#5fc9ae' : rendimento < 0 ? 'var(--red-txt)' : undefined }}>
            {rendimento ? `${rendimento > 0 ? 'rendeu' : 'perdeu'} ${fmt(Math.abs(rendimento))} (${pct(rendimento, investido)})` : 'sem rendimento informado'}
          </div>
          {est.estimado !== null && est.estimado !== est.conferido && <div className="sub" title="Estimativa bruta, antes do imposto. Confira com o banco na conferência da semana.">estimado · conferido {fmt(est.conferido)} em {dataBR(est.desde!)}</div>}
          {faltaTaxa && <div className="sub amarelo">{estado.taxas?.manual ? `informe o ${i.rendimento!.tipo === 'ipca' ? 'IPCA' : 'CDI'} para estimar` : `buscando o ${i.rendimento!.tipo === 'ipca' ? 'IPCA' : 'CDI'} no Banco Central`}</div>}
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
        <button className="btn peq" title="Confira com o saldo que aparece no banco ou na corretora" onClick={() => abrir('saldo')}><Icone n="check" s={14} /> Conferir saldo</button>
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
  const [rTipo, setRTipo] = useState<TipoRendimento>(orig ? orig.rendimento?.tipo ?? 'variavel' : 'cdi')
  const [rTaxa, setRTaxa] = useState(orig?.rendimento?.taxa !== undefined ? String(orig.rendimento.taxa).replace('.', ',') : '100')
  const [erro, setErro] = useState('')
  const id = orig?.id ?? 'novo'
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) { setErro('Dê um nome (ex.: Reserva de emergência, CDB do banco).'); return }
    // Em branco = começa do zero (o campo de valor não deixa digitar 0,00)
    const s = saldo.trim() === '' ? 0 : parseValor(saldo)
    if (!orig && !(s >= 0)) { setErro('Digite quanto tem aplicado hoje, ou deixe em branco se começa do zero.'); return }
    const m = meta.trim() ? parseValor(meta) : undefined
    const rend = montarRendimento(rTipo, rTaxa)
    if (typeof rend === 'string') { setErro(rend); return }
    const novo: Investimento = { rendimento: rend, id: orig?.id ?? uid(), nome: nome.trim(), tipo, instituicao: instituicao.trim() || undefined, meta: m && m > 0 ? m : undefined, obs: obs.trim() || undefined, saldos: orig?.saldos ?? [{ data: hojeISO(), valor: s || 0 }] }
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
      <CamposRendimento id={id} tipo={rTipo} taxa={rTaxa} onTipo={setRTipo} onTaxa={setRTaxa} />
      <div className="campo"><label className="label" htmlFor={`ii-${id}`}>Onde está (opcional)</label>
        <input id={`ii-${id}`} className="input" placeholder="Ex.: banco ou corretora" value={instituicao} onChange={(e) => setInstituicao(e.target.value)} /></div>
      {!orig && <div className="campo"><label className="label" htmlFor={`is-${id}`}>Quanto tem hoje (R$)</label>
        <input id={`is-${id}`} className="input" inputMode="decimal" placeholder="Em branco = 0,00" value={saldo} onChange={(e) => setSaldo(e.target.value)} /></div>}
      <div className="campo"><label className="label" htmlFor={`im-${id}`}>Meta (opcional)</label>
        <input id={`im-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={meta} onChange={(e) => setMeta(e.target.value)} /></div>
      <div className="campo largo"><label className="label" htmlFor={`io-${id}`}>Observação (opcional)</label>
        <input id={`io-${id}`} className="input" placeholder="Ex.: liquidez diária, vence em 2029" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
      {erro && <div className="erro largo" role="alert">{erro}</div>}
      <div className="largo" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="submit" className="btn red">{orig ? 'Salvar alterações' : 'Adicionar'}</button>
        {orig && <button type="button" className="btn" onClick={onFim}>Cancelar</button>}
      </div>
    </form>
  )
}

const TIPOS_REND: TipoRendimento[] = ['cdi', 'pre', 'ipca', 'poupanca', 'variavel']
const ROTULO_TAXA: Partial<Record<TipoRendimento, [string, string]>> = { cdi: ['Quantos % do CDI', '100'], pre: ['Taxa ao ano (%)', '12'], ipca: ['IPCA + quanto (% ao ano)', '6'] }
/** "110% do CDI", "12% ao ano", "IPCA + 6%", "Poupança", "Variável". */
export function descreverRendimento(r: Rendimento) {
  const n = (x?: number) => (x ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  return r.tipo === 'cdi' ? `${n(r.taxa ?? 100)}% do CDI` : r.tipo === 'pre' ? `${n(r.taxa)}% ao ano` : r.tipo === 'ipca' ? `IPCA + ${n(r.taxa)}%` : r.tipo === 'poupanca' ? 'Poupança' : 'Variável'
}
/** Valida o que foi digitado; devolve o rendimento ou a mensagem de erro. */
export function montarRendimento(tipo: TipoRendimento, taxa: string): Rendimento | string {
  if (!ROTULO_TAXA[tipo]) return { tipo }
  const v = Number(taxa.replace(/\./g, '').replace(',', '.'))
  if (!(v > 0) || v > 1000) return `Digite ${tipo === 'cdi' ? 'quantos % do CDI rende (ex.: 100)' : 'a taxa ao ano (ex.: 12)'}.`
  return { tipo, taxa: v }
}
/** "Como rende?" + a taxa, no cadastro do investimento. */
export function CamposRendimento({ id, tipo, taxa, onTipo, onTaxa }: { id: string; tipo: TipoRendimento; taxa: string; onTipo: (t: TipoRendimento) => void; onTaxa: (t: string) => void }) {
  const r = ROTULO_TAXA[tipo]
  return <>
    <div className="campo"><label className="label" htmlFor={`ir-${id}`}>Como rende</label>
      <select id={`ir-${id}`} className="input" value={tipo} onChange={(e) => { const t = e.target.value as TipoRendimento; onTipo(t); if (ROTULO_TAXA[t]) onTaxa(ROTULO_TAXA[t]![1]) }}>
        {TIPOS_REND.map((t) => <option key={t} value={t}>{NOME_RENDIMENTO[t]}</option>)}
      </select></div>
    {r && <div className="campo"><label className="label" htmlFor={`irt-${id}`}>{r[0]}</label>
      <input id={`irt-${id}`} className="input" inputMode="decimal" data-sem-mascara="1" placeholder={r[1]} value={taxa} onChange={(e) => onTaxa(e.target.value.replace(/[^\d,.]/g, ''))} /></div>}
  </>
}

const LS_TENTATIVA = 'ptkash:taxas-tentativa'
/**
 * Mantém o CDI e o IPCA em dia sozinho: uma vez por dia (com o app aberto e investimentos cadastrados), busca no
 * Banco Central. Não mexe se a pessoa preferiu informar à mão.
 */
export function useTaxasAutomaticas() {
  const { estado, atualizar, pronto } = useStore()
  const precisa = pronto && estado.investimentos.length > 0 && !estado.taxas?.manual && estado.taxas?.atualizadoEm !== hojeISO()
  useEffect(() => {
    if (!precisa) return
    let tentou: string | null = null
    try { tentou = localStorage.getItem(LS_TENTATIVA) } catch { /* sem armazenamento */ }
    if (tentou === hojeISO()) return // já tentou hoje (sem conseguir): tenta de novo amanhã
    try { localStorage.setItem(LS_TENTATIVA, hojeISO()) } catch { /* sem armazenamento */ }
    buscarTaxasBC().then((t) => {
      if (!t) return
      atualizar((s) => (s.taxas?.manual ? s : { ...s, taxas: { cdi: t.cdi ?? s.taxas?.cdi, ipca: t.ipca ?? s.taxas?.ipca, atualizadoEm: hojeISO(), fonte: 'bcb' } }))
    })
  }, [precisa, atualizar])
}

/** CDI e IPCA (% ao ano): automáticos do Banco Central ou informados à mão. Servem para estimar quanto os investimentos renderam. */
function TaxasReferencia() {
  const { estado, atualizar } = useStore()
  const tx = estado.taxas ?? {}
  const [cdi, setCdi] = useState(tx.cdi !== undefined ? String(tx.cdi).replace('.', ',') : '')
  const [ipca, setIpca] = useState(tx.ipca !== undefined ? String(tx.ipca).replace('.', ',') : '')
  const [buscando, setBuscando] = useState(false)
  const num = (t: string) => { const v = Number(t.replace(',', '.')); return t.trim() && v > 0 && v < 100 ? v : undefined }
  const mudou = num(cdi) !== tx.cdi || num(ipca) !== tx.ipca
  const pct = (v?: number) => (v !== undefined ? `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%` : '—')
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    atualizar((s) => ({ ...s, taxas: { cdi: num(cdi), ipca: num(ipca), atualizadoEm: hojeISO(), manual: true, fonte: 'manual' } }))
    toast('Taxas salvas: as estimativas já usam os novos valores')
  }
  async function automatico() {
    setBuscando(true)
    const t = await buscarTaxasBC()
    setBuscando(false)
    if (!t) { toast('Não consegui falar com o Banco Central agora. Tente de novo mais tarde.'); return }
    atualizar((s) => ({ ...s, taxas: { cdi: t.cdi ?? s.taxas?.cdi, ipca: t.ipca ?? s.taxas?.ipca, atualizadoEm: hojeISO(), fonte: 'bcb' } }))
    setCdi(t.cdi !== undefined ? String(t.cdi).replace('.', ',') : cdi); setIpca(t.ipca !== undefined ? String(t.ipca).replace('.', ',') : ipca)
    toast('CDI e IPCA atualizados pelo Banco Central')
  }
  if (!tx.manual) return (
    <section className="card" aria-label="Taxas de referência">
      <div className="card-head"><h2>Taxas de referência</h2>{tx.atualizadoEm && <span className="sub">atualizadas em {dataBR(tx.atualizadoEm)}</span>}</div>
      <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Vêm sozinhas do Banco Central, uma vez por dia. Com elas o app estima quanto cada investimento rendeu.</p>
      <div className="taxas-ref">
        <div><span className="label">CDI (ao ano)</span><div className="forte">{pct(tx.cdi)}</div></div>
        <div><span className="label">IPCA 12 meses</span><div className="forte">{pct(tx.ipca)}</div></div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn peq" onClick={automatico} disabled={buscando}>{buscando ? 'Buscando…' : 'Atualizar agora'}</button>
        <button className="btn peq" onClick={() => atualizar((s) => ({ ...s, taxas: { ...(s.taxas ?? {}), manual: true, fonte: 'manual' } }))}>Prefiro informar à mão</button>
      </div>
    </section>
  )
  return (
    <form className="card" onSubmit={salvar} aria-label="Taxas de referência">
      <div className="card-head"><h2>Taxas de referência</h2>{tx.atualizadoEm && <span className="sub">informadas em {dataBR(tx.atualizadoEm)}</span>}</div>
      <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Valores ao ano, informados por você. Para o app buscar sozinho no Banco Central, use "Voltar ao automático".</p>
      <div className="taxas-ref">
        <div className="campo"><label className="label" htmlFor="tx-cdi">CDI (% ao ano)</label>
          <input id="tx-cdi" className="input" inputMode="decimal" data-sem-mascara="1" placeholder="ex.: 14,15" value={cdi} onChange={(e) => setCdi(e.target.value.replace(/[^\d,.]/g, ''))} /></div>
        <div className="campo"><label className="label" htmlFor="tx-ipca">IPCA 12 meses (%)</label>
          <input id="tx-ipca" className="input" inputMode="decimal" data-sem-mascara="1" placeholder="ex.: 4,50" value={ipca} onChange={(e) => setIpca(e.target.value.replace(/[^\d,.]/g, ''))} /></div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className={`btn${mudou ? ' red' : ''}`} type="submit" disabled={!mudou}>Salvar taxas</button>
        <button type="button" className="btn" onClick={() => { atualizar((s) => ({ ...s, taxas: { ...(s.taxas ?? {}), manual: false } })); automatico() }}>Voltar ao automático</button>
      </div>
    </form>
  )
}

export function MovimentoInvestimento({ acao, id, onFechar }: { acao: 'aporte' | 'resgate' | 'saldo'; id: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const inv = estado.investimentos.find((i) => i.id === id)
  const saldo = saldoInvestimento(estado, id)
  const atual = saldoAtualInvestimento(estado, id)
  const [valor, setValor] = useState(acao === 'saldo' ? valorParaCampo(atual) : '')
  const [data, setData] = useState(hojeISO())
  const [erro, setErro] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  if (!inv) return null
  const titulo = acao === 'aporte' ? `Aporte · ${inv.nome}` : acao === 'resgate' ? `Resgate · ${inv.nome}` : `Conferir saldo · ${inv.nome}`
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0) && !(acao === 'saldo' && v === 0)) { setErro('Digite um valor maior que zero.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data.'); return }
    if (acao === 'resgate' && v > atual + 0.001) { setErro(`O saldo é ${fmt(atual)}. Confira o saldo antes, se rendeu mais.`); return }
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
        <div className="sub">{atual !== saldo ? <>Estimado agora: <strong>{fmt(atual)}</strong></> : <>Saldo agora: <strong>{fmt(saldo)}</strong></>}{acao === 'aporte' ? ' · o aporte entra nas despesas do mês' : acao === 'resgate' ? ' · o resgate entra como entrada do mês' : ' · se o banco mostra outro valor, digite o do banco'}</div>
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
