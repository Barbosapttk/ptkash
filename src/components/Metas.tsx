import { useEffect, useState } from 'react'
import { cicloAtual, despesaMediaMensal, limiteUsado, mediaPorCategoria, mesesParaMeta, nomeCiclo, parcelasRestantes, pendenciasAbertas, porMesMeta, progressoMeta, saldoAtualInvestimento, saldoDaPendencia, useStore } from '../store'
import type { Desejo, Estado, TipoMeta } from '../types'
import { fmt, hojeISO, mesDe, nomeMes, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { resumoDoPlano } from './PlanejarCiclo'
import { Icone, confirmar, toast } from './ui'

const PRIOR: Record<Desejo['prioridade'], string> = { alta: 'Prioridade alta', media: 'Média', baixa: 'Baixa' }
/** Tipos de meta oferecidos no formulário, com o texto de ajuda de cada um. */
const TIPOS: [TipoMeta, string, string][] = [
  ['compra', 'Juntar dinheiro', 'Para comprar algo ou fazer uma viagem.'],
  ['reserva', 'Reserva de emergência', 'Alguns meses das suas despesas guardados. O valor acompanha a sua média de gastos.'],
  ['divida', 'Quitar uma dívida', 'Acompanha os pagamentos registrados em Pendências → Eu devo.'],
  ['receber', 'Receber de alguém', 'Acompanha o que já foi devolvido em Pendências → Me devem.'],
  ['parcelamentos', 'Sair dos parcelamentos', 'Acompanha as parcelas do cartão que ainda vão cair.'],
  ['reduzir', 'Gastar menos', 'Uma categoria abaixo da média, mês a mês.'],
  ['poupanca', 'Guardar parte da renda', 'Uma porcentagem do que entra, guardada nos investimentos todo mês.'],
  ['anual', 'Meta do ano', 'Quanto guardar nos investimentos até dezembro.'],
]
export const NOME_TIPO_META = Object.fromEntries(TIPOS.map(([t, n]) => [t, n])) as Record<TipoMeta, string>
const r2 = (n: number) => Math.round(n * 100) / 100
const fmtPct = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')}%`

/** Formulário de nova meta: o tipo decide o que é pedido. */
export function FormMeta({ onSalva }: { onSalva?: () => void }) {
  const { estado, atualizar } = useStore()
  const [tipo, setTipo] = useState<TipoMeta>('compra')
  const [nome, setNome] = useState(''), [valor, setValor] = useState(''), [data, setData] = useState(''), [inv, setInv] = useState('')
  const [ref, setRef] = useState(''), [pct, setPct] = useState(''), [prior, setPrior] = useState<Desejo['prioridade']>('media'), [erro, setErro] = useState('')
  const ano = hojeISO().slice(0, 4)
  const dividas = pendenciasAbertas(estado, 'devo'), devedores = pendenciasAbertas(estado, 'recebo')
  const media = mediaPorCategoria(estado, mesDe(hojeISO())).media
  const cats = estado.categorias.filter((c) => media[c.id] > 0).sort((a, b) => media[b.id] - media[a.id])
  const despesa = despesaMediaMensal(estado)
  const parc = parcelasRestantes(estado)

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor), n = Number(pct.replace(',', '.'))
    let d: Omit<Desejo, 'id' | 'guardado' | 'comprado' | 'prioridade'> | null = null
    if (tipo === 'compra') { if (!nome.trim() || !(v > 0)) return setErro('Preencha a meta e o valor.'); d = { nome: nome.trim(), preco: v, dataAlvo: data || undefined, investimentoId: inv || undefined } }
    if (tipo === 'reserva') { const m = n > 0 ? n : 6; d = { nome: nome.trim() || 'Reserva de emergência', preco: r2(despesa * m), pct: m, dataAlvo: data || undefined, investimentoId: inv || undefined } }
    if (tipo === 'divida' || tipo === 'receber') {
      const p = estado.pendencias.find((x) => x.id === ref)
      if (!p) return setErro(tipo === 'divida' ? 'Escolha a dívida.' : 'Escolha quem deve.')
      d = { nome: nome.trim() || (tipo === 'divida' ? `Quitar dívida com ${p.pessoa}` : `Receber de ${p.pessoa}`), preco: p.valor, refId: p.id, dataAlvo: data || undefined }
    }
    if (tipo === 'parcelamentos') { if (!parc.total) return setErro('Não há parcelas pela frente.'); d = { nome: nome.trim() || 'Sair dos parcelamentos', preco: parc.total, dataAlvo: parc.ultimo || undefined } }
    if (tipo === 'reduzir') { const c = estado.categorias.find((x) => x.id === ref); if (!c) return setErro('Escolha a categoria.'); d = { nome: nome.trim() || `Gastar menos com ${c.nome}`, preco: 0, refId: c.id, pct: n > 0 && n < 100 ? n : 10 } }
    if (tipo === 'poupanca') { d = { nome: nome.trim() || 'Guardar parte da renda', preco: 0, pct: n > 0 && n <= 100 ? n : 10 } }
    if (tipo === 'anual') { if (!(v > 0)) return setErro('Quanto quer guardar no ano?'); d = { nome: nome.trim() || `Guardar em ${ano}`, preco: v, ano, dataAlvo: `${ano}-12` } }
    if (!d) return
    if (d.dataAlvo && d.dataAlvo < mesDe(hojeISO())) return setErro('A data desejada já passou.')
    setErro('')
    const nova: Desejo = { id: uid(), guardado: 0, comprado: false, prioridade: prior, tipo, criadoEm: hojeISO(), ...d }
    atualizar((s) => ({ ...s, desejos: [...s.desejos, nova] }))
    toast(`Meta criada: ${nova.nome}`)
    setNome(''); setValor(''); setData(''); setInv(''); setRef(''); setPct('')
    onSalva?.()
  }
  const campoNome = (ph: string) => <div className="campo"><label className="label" htmlFor="m-nome">Nome (opcional)</label><input id="m-nome" className="input" placeholder={ph} value={nome} onChange={(e) => setNome(e.target.value)} /></div>
  const campoData = <div className="campo"><label className="label" htmlFor="m-data">Até quando (opcional)</label><input id="m-data" type="month" className="input" min={mesDe(hojeISO())} value={data} onChange={(e) => setData(e.target.value)} /></div>
  const campoInv = <div className="campo"><label className="label" htmlFor="m-inv">Guardando em (opcional)</label>
    <select id="m-inv" className="input" value={inv} onChange={(e) => setInv(e.target.value)}><option value="">Anoto à mão</option>{estado.investimentos.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}</select></div>

  return (
    <form className="card form-meta" onSubmit={salvar} aria-label="Nova meta">
      <div className="campo"><span className="label">Tipo de meta</span>
        <div className="pills" role="group" aria-label="Tipo de meta">{TIPOS.map(([t, n]) => <button type="button" key={t} className={`pill${tipo === t ? ' on' : ''}`} aria-pressed={tipo === t} onClick={() => { setTipo(t); setErro(''); setRef('') }}>{n}</button>)}</div>
        <span className="sub">{TIPOS.find(([t]) => t === tipo)![2]}</span></div>

      {tipo === 'compra' && <>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="m-nome">Meta</label><input id="m-nome" className="input" placeholder="Ex.: viagem, notebook" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="m-valor">Valor</label><input id="m-valor" className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        </div>
        <div className="grid2">{campoData}{campoInv}</div>
      </>}
      {tipo === 'reserva' && <>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="m-pct">Quantos meses de despesas</label><input id="m-pct" className="input" data-sem-mascara="1" inputMode="numeric" placeholder="6" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, ''))} /></div>
          {campoInv}
        </div>
        <div className="sub">{despesa > 0 ? `Sua média de despesas é ${fmt(despesa)}/mês: a reserva fica em ${fmt(despesa * (Number(pct) || 6))}.` : 'Ainda sem média de despesas: o valor aparece depois do primeiro mês completo.'}</div>
        {campoData}
      </>}
      {(tipo === 'divida' || tipo === 'receber') && <>
        {(tipo === 'divida' ? dividas : devedores).length === 0 ? <p className="vazio">{tipo === 'divida' ? 'Nenhuma dívida aberta em Pendências → Eu devo.' : 'Ninguém te deve em Pendências → Me devem.'}</p> : <>
          <div className="campo"><label className="label" htmlFor="m-ref">{tipo === 'divida' ? 'Qual dívida' : 'Quem deve'}</label>
            <select id="m-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)}><option value="">Escolha…</option>
              {(tipo === 'divida' ? dividas : devedores).map((p) => <option key={p.id} value={p.id}>{p.pessoa}{p.descricao ? ` · ${p.descricao}` : ''} · falta {fmt(saldoDaPendencia(estado, p.id))}</option>)}</select></div>
          <div className="grid2">{campoNome(tipo === 'divida' ? 'Ex.: ficar sem dívidas' : 'Ex.: receber o empréstimo')}{campoData}</div>
        </>}
      </>}
      {tipo === 'parcelamentos' && <>
        <div className="sub">{parc.total ? `Hoje faltam ${fmt(parc.total)} em parcelas, a última na fatura de ${nomeMes(parc.ultimo).toLowerCase()}.` : 'Você não tem parcelas pela frente.'}</div>
        {parc.total > 0 && campoNome('Ex.: cartão livre de parcelas')}
      </>}
      {tipo === 'reduzir' && <>
        {cats.length === 0 ? <p className="vazio">Ainda sem média por categoria: precisa de pelo menos um mês com gastos.</p> : <div className="grid2">
          <div className="campo"><label className="label" htmlFor="m-ref">Categoria</label>
            <select id="m-ref" className="input" value={ref} onChange={(e) => setRef(e.target.value)}><option value="">Escolha…</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.nome} · média {fmt(media[c.id])}</option>)}</select></div>
          <div className="campo"><label className="label" htmlFor="m-pct">Quanto a menos (%)</label><input id="m-pct" className="input" data-sem-mascara="1" inputMode="numeric" placeholder="10" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, ''))} /></div>
        </div>}
      </>}
      {tipo === 'poupanca' && <div className="grid2">
        <div className="campo"><label className="label" htmlFor="m-pct">Guardar quanto da renda (%)</label><input id="m-pct" className="input" data-sem-mascara="1" inputMode="numeric" placeholder="10" value={pct} onChange={(e) => setPct(e.target.value.replace(/\D/g, ''))} /></div>
        {campoNome('Ex.: guardar 10% todo mês')}
      </div>}
      {tipo === 'anual' && <div className="grid2">
        <div className="campo"><label className="label" htmlFor="m-valor">Guardar em {ano}</label><input id="m-valor" className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        {campoNome(`Ex.: guardar em ${ano}`)}
      </div>}

      <div className="pills" role="group" aria-label="Prioridade">
        {(['alta', 'media', 'baixa'] as const).map((p) => <button type="button" key={p} className={`pill${prior === p ? ' on' : ''}`} onClick={() => setPrior(p)}>{PRIOR[p]}</button>)}
      </div>
      {erro && <div className="erro" role="alert">{erro}</div>}
      <button className="btn claro" type="submit">Adicionar meta</button>
    </form>
  )
}

/** Metas sugeridas a partir do que já está cadastrado (investimento com meta, dívidas, parcelas, reserva). */
export function sugestoesDeMeta(e: Estado) {
  const tem = (f: (d: Desejo) => boolean) => e.desejos.some((d) => !d.comprado && f(d))
  const out: { chave: string; texto: string; meta: Omit<Desejo, 'id'> }[] = []
  const base = { guardado: 0, comprado: false, prioridade: 'media' as const, criadoEm: hojeISO() }
  for (const i of e.investimentos) if (i.meta && i.meta > 0 && !tem((d) => d.investimentoId === i.id))
    out.push({ chave: `inv:${i.id}`, texto: `${i.nome}: chegar a ${fmt(i.meta)}`, meta: { ...base, nome: i.nome, preco: i.meta, investimentoId: i.id, tipo: 'compra' } })
  for (const p of pendenciasAbertas(e, 'devo')) if (!tem((d) => d.refId === p.id))
    out.push({ chave: `div:${p.id}`, texto: `Quitar a dívida com ${p.pessoa} (${fmt(saldoDaPendencia(e, p.id))})`, meta: { ...base, nome: `Quitar dívida com ${p.pessoa}`, preco: p.valor, refId: p.id, tipo: 'divida', prioridade: 'alta' } })
  for (const p of pendenciasAbertas(e, 'recebo')) if (!tem((d) => d.refId === p.id))
    out.push({ chave: `rec:${p.id}`, texto: `Receber de ${p.pessoa} (${fmt(saldoDaPendencia(e, p.id))})`, meta: { ...base, nome: `Receber de ${p.pessoa}`, preco: p.valor, refId: p.id, tipo: 'receber' } })
  const parc = parcelasRestantes(e)
  if (parc.total > 0 && !tem((d) => d.tipo === 'parcelamentos'))
    out.push({ chave: 'parc', texto: `Sair dos parcelamentos (${fmt(parc.total)} pela frente)`, meta: { ...base, nome: 'Sair dos parcelamentos', preco: parc.total, dataAlvo: parc.ultimo || undefined, tipo: 'parcelamentos' } })
  const media = despesaMediaMensal(e)
  if (media > 0 && !tem((d) => d.tipo === 'reserva'))
    out.push({ chave: 'res', texto: `Reserva de emergência: 6 meses de despesas (${fmt(media * 6)})`, meta: { ...base, nome: 'Reserva de emergência', preco: r2(media * 6), pct: 6, tipo: 'reserva', investimentoId: e.investimentos.length === 1 ? e.investimentos[0].id : undefined } })
  return out
}
export function SugestoesMeta() {
  const { estado, atualizar } = useStore()
  const [fechado, setFechado] = useState(false)
  const lista = sugestoesDeMeta(estado)
  if (fechado || !lista.length) return null
  return (
    <section className="card sugestoes-meta">
      <div className="card-head"><h2>Metas a partir do que você já tem</h2><button className="icone-btn" aria-label="Fechar sugestões" onClick={() => setFechado(true)}><Icone n="x" s={14} /></button></div>
      {lista.slice(0, 5).map((s) => (
        <div className="linha" key={s.chave}>
          <span className="sub" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{s.texto}</span>
          <button className="btn peq" onClick={() => { atualizar((x) => ({ ...x, desejos: [...x.desejos, { id: uid(), ...s.meta }] })); toast(`Meta criada: ${s.meta.nome}`) }}><Icone n="plus" s={14} /> Criar</button>
        </div>
      ))}
    </section>
  )
}

/** Comemora quando uma meta passa de 25, 50, 75 e 100% (uma vez cada). */
/** `ligado`: só com as metas liberadas (no site oficial elas ainda estão em teste). */
export function useMarcos(ligado = true) {
  const { estado, atualizar } = useStore()
  useEffect(() => {
    if (!ligado) return
    const novos: [string, number, string][] = []
    for (const d of estado.desejos) {
      if (d.comprado) continue
      const p = progressoMeta(estado, d)
      if (p.unidade !== 'reais' || p.menorMelhor || p.alvo <= 0) continue
      const pct = (p.atual / p.alvo) * 100
      const marco = [100, 75, 50, 25].find((m) => pct >= m && !(d.marcos ?? []).includes(m))
      if (marco) novos.push([d.id, marco, d.nome])
    }
    if (!novos.length) return
    atualizar((s) => ({ ...s, desejos: s.desejos.map((d) => { const n = novos.find(([id]) => id === d.id); return n ? { ...d, marcos: [25, 50, 75, 100].filter((m) => m <= n[1]) } : d }) }))
    const [, m, nome] = novos[0]
    toast(m === 100 ? `Meta alcançada: ${nome}!` : `${nome}: ${m}% do caminho!`)
  }, [estado, atualizar, ligado])
}

/** Uma meta: progresso conforme o tipo, quanto por mês, simulador e "cabe no ciclo". */
export function MetaCard({ d, onGuardado, onComprei, onRemover }: { d: Desejo; onGuardado: (t: string) => void; onComprei: () => void; onRemover: () => void }) {
  const { estado, atualizar } = useStore()
  const [painel, setPainel] = useState<'' | 'cabe' | 'simular'>('')
  const inv = estado.investimentos.find((i) => i.id === d.investimentoId)
  const tipo = d.tipo ?? 'compra'
  const p = progressoMeta(estado, d)
  const reais = p.unidade === 'reais' && !p.menorMelhor
  const pct = p.alvo > 0 ? Math.min(100, (p.atual / p.alvo) * 100) : 0
  const falta = Math.max(0, r2(p.alvo - p.atual))
  const porMes = porMesMeta(estado, d)
  const manual = (tipo === 'compra' || tipo === 'reserva') && !inv
  const estourou = p.menorMelhor && p.atual > p.alvo && p.alvo > 0
  const concluir = () => atualizar((s) => ({ ...s, desejos: s.desejos.map((x) => (x.id === d.id ? { ...x, comprado: true } : x)) }))
  return (
    <div className={`item meta-card${d.prioridade === 'alta' && !d.comprado ? ' alta' : ''}${d.comprado ? ' feito' : ''}`}>
      <div className="linha" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}><div className="forte" style={{ fontSize: 16, overflowWrap: 'anywhere' }}>{d.nome}</div>
          <div className="sub">{[tipo !== 'compra' ? NOME_TIPO_META[tipo] : '', reais ? `${fmt(p.alvo)}${d.dataAlvo ? ` até ${nomeMes(d.dataAlvo).toLowerCase()}` : ''}` : p.unidade === 'pct' ? `meta de ${fmtPct(p.alvo)} ao mês` : '', inv ? `guardando em ${inv.nome}` : ''].filter(Boolean).join(' · ')}</div></div>
        <span className={`tag${d.prioridade === 'alta' ? ' alta' : ''}`}>{d.comprado ? 'Concluída' : PRIOR[d.prioridade]}</span>
      </div>
      {!d.comprado && <>
        {manual ? <div className="linha sub">
            <label htmlFor={`g-${d.id}`}>Guardado até agora (R$)</label>
            <input id={`g-${d.id}`} key={`${d.id}-${d.guardado}`} className="input mini" inputMode="decimal" defaultValue={d.guardado ? valorParaCampo(d.guardado) : ''} placeholder="0,00" onBlur={(e) => onGuardado(e.target.value)} />
          </div>
          : <div className="linha sub"><span>{p.menorMelhor ? 'Gasto neste mês' : p.unidade === 'pct' ? 'Guardado neste mês' : inv ? `Saldo de ${inv.nome}` : tipo === 'divida' ? 'Já pago' : tipo === 'receber' ? 'Já recebido' : tipo === 'parcelamentos' ? 'Parcelas já pagas' : 'Guardado'}</span>
            <span className={`forte${estourou ? ' vermelho' : ''}`}>{p.unidade === 'pct' ? fmtPct(p.atual) : fmt(p.atual)}</span></div>}
        <div className="barra"><div className={estourou ? 'red' : p.menorMelhor ? 'verde' : 'yel'} style={{ width: `${p.menorMelhor ? Math.min(100, p.alvo ? (p.atual / p.alvo) * 100 : 0) : pct}%` }} /></div>
        {p.detalhe && <div className="sub">{p.detalhe}</div>}
        <div className="linha sub">
          <span>{p.menorMelhor ? (p.alvo ? (estourou ? `Passou ${fmt(p.atual - p.alvo)} do limite` : `Ainda cabem ${fmt(p.alvo - p.atual)}`) : '') : p.unidade === 'pct' ? (p.atual >= p.alvo ? 'Meta do mês batida ✓' : `Faltam ${fmtPct(p.alvo - p.atual)} neste mês`) : falta ? `Faltam ${fmt(falta)}` : 'Valor completo ✓'}</span>
          {porMes ? <span className="amarelo forte">{fmt(porMes)}/mês</span> : null}</div>
        {painel === 'cabe' && <CabeNoCiclo valor={falta || d.preco} />}
        {painel === 'simular' && <Simulador falta={falta} />}
      </>}
      <div className="linha" style={{ flexWrap: 'wrap', gap: 8 }}>
        {!d.comprado ? <span style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {reais && falta > 0 && <button className="btn peq" onClick={() => setPainel(painel === 'simular' ? '' : 'simular')} aria-expanded={painel === 'simular'}>{painel === 'simular' ? 'Fechar' : 'Simular'}</button>}
          {tipo === 'compra' && <button className="btn peq" onClick={() => setPainel(painel === 'cabe' ? '' : 'cabe')} aria-expanded={painel === 'cabe'}>{painel === 'cabe' ? 'Fechar' : 'Cabe no meu ciclo?'}</button>}
          {tipo === 'compra' ? <button className="btn peq" onClick={onComprei}>Comprei · lançar gasto</button>
            : (p.concluida || p.unidade === 'pct' || p.menorMelhor) && <button className="btn peq" onClick={async () => { if (await confirmar(`Marcar "${d.nome}" como concluída?`)) concluir() }}>Concluir meta</button>}
        </span> : <span />}
        <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Remover ${d.nome}`} onClick={onRemover}><Icone n="lixo" s={16} /></button>
      </div>
    </div>
  )
}

/** "E se eu guardar R$ X por mês?": em quantos meses chega. */
function Simulador({ falta }: { falta: number }) {
  const [txt, setTxt] = useState('')
  const v = parseValor(txt)
  const meses = mesesParaMeta(falta, v)
  const chega = Number.isFinite(meses) ? somaMes(mesDe(hojeISO()), meses - 1) : ''
  return (
    <div className="cabe">
      <div className="linha sub"><label htmlFor="sim-v">Se eu guardar por mês</label><input id="sim-v" className="input mini" inputMode="decimal" placeholder="0,00" value={txt} onChange={(e) => setTxt(e.target.value)} /></div>
      {v > 0 ? <div className="forte verde">{meses === 1 ? 'Chega já neste mês' : `Chega em ${meses} meses, em ${nomeMes(chega).toLowerCase()}`}</div> : <div className="sub">Digite um valor para ver quando a meta fica completa.</div>}
    </div>
  )
}

/** Compara o valor com a sobra prevista do ciclo (à vista ou parcelado) e com o limite disponível dos cartões. */
function CabeNoCiclo({ valor }: { valor: number }) {
  const { estado, abrirModal } = useStore()
  const [n, setN] = useState(1)
  const ciclo = cicloAtual(estado)
  const plano = estado.planejamentos[ciclo]
  const sobra = plano?.revisadoEm ? resumoDoPlano(estado, ciclo, plano).sobra : null
  const parcela = Math.round((valor / n) * 100) / 100
  const mesHoje = mesDe(hojeISO())
  const cartoes = estado.cartoes.filter((k) => k.limite).map((k) => ({ k, livre: Math.max(0, k.limite! - limiteUsado(estado, k.id, mesHoje)) }))
  return (
    <div className="cabe">
      <div className="pills" role="group" aria-label="Como pagar">
        {[1, 3, 6, 10, 12].map((x) => <button type="button" key={x} className={`pill${n === x ? ' on' : ''}`} onClick={() => setN(x)}>{x === 1 ? 'À vista' : `${x}x`}</button>)}
      </div>
      <div className="sub">{n === 1 ? `Pagamento de ${fmt(valor)}` : `${n}x de ${fmt(parcela)}`} no ciclo {nomeCiclo(estado, ciclo)}</div>
      {sobra === null ? <div className="sub amarelo">Planeje o ciclo para saber quanto sobra. <button className="link" onClick={() => abrirModal(`planejar:${ciclo}`)}>Planejar agora</button></div>
        : parcela <= sobra ? <div className="verde forte">Cabe: sobram {fmt(sobra - parcela)} da sobra prevista ({fmt(sobra)})</div>
        : <div className="vermelho forte">Não cabe neste ciclo: faltam {fmt(parcela - sobra)} (sobra prevista {fmt(sobra)})</div>}
      {n > 1 && cartoes.length > 0 && <div className="sub">No cartão, o total ocupa o limite: {cartoes.map(({ k, livre }) => `${k.nome} ${livre >= valor ? 'tem' : 'não tem'} limite (${fmt(livre)} livre)`).join(' · ')}</div>}
      {sobra !== null && n === 1 && estado.investimentos.length > 0 && <div className="sub">Investido hoje: {fmt(estado.investimentos.reduce((t, i) => t + saldoAtualInvestimento(estado, i.id), 0))}</div>}
    </div>
  )
}

/** Divide `sobra` pelas metas com peso pela prioridade (alta 3, média 2, baixa 1), sem passar do que falta em cada uma. */
export function dividirSobra(metas: { id: string; prioridade: Desejo['prioridade']; falta: number }[], sobra: number) {
  const peso = { alta: 3, media: 2, baixa: 1 }
  let resto = sobra
  const parte: Record<string, number> = {}
  let abertas = metas.filter((x) => x.falta > 0)
  while (resto > 0.01 && abertas.length) {
    const soma = abertas.reduce((s, x) => s + peso[x.prioridade], 0)
    const rodada = resto
    for (const x of abertas) parte[x.id] = (parte[x.id] ?? 0) + (rodada * peso[x.prioridade]) / soma
    resto = 0
    for (const x of abertas) if (parte[x.id] > x.falta) { resto += parte[x.id] - x.falta; parte[x.id] = x.falta }
    abertas = abertas.filter((x) => parte[x.id] < x.falta - 0.005)
  }
  return { parte, resto: r2(resto) }
}

/** Sobra prevista do ciclo dividida entre as metas abertas (pela prioridade), para levar ao planejamento. */
export function DistribuirSobra() {
  const { estado, atualizar } = useStore()
  const [aberto, setAberto] = useState(false)
  const ciclo = cicloAtual(estado)
  const plano = estado.planejamentos[ciclo]
  if (!plano?.revisadoEm) return null
  const sobra = resumoDoPlano(estado, ciclo, plano).sobra
  const metas = estado.desejos.filter((d) => !d.comprado && ['compra', 'reserva', 'anual', undefined].includes(d.tipo)).map((d) => {
    const p = progressoMeta(estado, d)
    return { d, falta: Math.max(0, r2(p.alvo - p.atual)) }
  }).filter((x) => x.falta > 0)
  if (sobra <= 0 || !metas.length) return null
  const { parte, resto } = dividirSobra(metas.map((x) => ({ id: x.d.id, prioridade: x.d.prioridade, falta: x.falta })), sobra)
  function aplicar() {
    atualizar((s) => {
      const p = s.planejamentos[ciclo]
      const metasP = { ...(p.metas ?? {}) }, invP = { ...(p.investimentos ?? {}) }
      for (const x of metas) {
        const v = Math.floor((parte[x.d.id] ?? 0) * 100) / 100
        if (!v) continue
        if (x.d.investimentoId) invP[x.d.investimentoId] = r2((invP[x.d.investimentoId] ?? 0) + v)
        else metasP[x.d.id] = r2((metasP[x.d.id] ?? 0) + v)
      }
      return { ...s, planejamentos: { ...s.planejamentos, [ciclo]: { ...p, metas: metasP, investimentos: invP } } }
    })
    toast('Sobra distribuída no planejamento do ciclo')
    setAberto(false)
  }
  return (
    <section className="card sobra-metas">
      <div className="linha"><div style={{ minWidth: 0 }}><div className="forte">Sobra prevista do ciclo: {fmt(sobra)}</div><div className="sub">Dá para adiantar suas metas com ela.</div></div>
        <button className="btn peq" onClick={() => setAberto(!aberto)} aria-expanded={aberto}>{aberto ? 'Fechar' : 'Distribuir'}</button></div>
      {aberto && <>
        {metas.map((x) => <div className="linha sub" key={x.d.id}><span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{x.d.nome}{x.d.investimentoId ? ' (no investimento)' : ''}</span><span className="forte">{fmt(Math.floor((parte[x.d.id] ?? 0) * 100) / 100)}</span></div>)}
        {resto > 0.01 && <div className="sub">Ainda sobram {fmt(resto)} depois de completar as metas.</div>}
        <button className="btn red" onClick={aplicar}>Guardar no planejamento do ciclo {nomeCiclo(estado, ciclo)}</button>
      </>}
    </section>
  )
}
