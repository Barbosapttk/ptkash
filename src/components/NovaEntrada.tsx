import { useEffect, useRef, useState } from 'react'
import { cicloDaData, nomeCiclo, pendenciasAbertas, previsoesDoCiclo, saldoDaPendencia, useStore } from '../store'
import { TIPO_RESGATE, TIPO_TERCEIROS } from '../seed'
import { fmt, hojeISO, mesDe, parseValor, uid, valorParaCampo } from '../util'
import { Janela, toast } from './ui'

const NOVO = '__novo__'

/** Janela "Nova entrada": dinheiro recebido, ligado a um tipo (Salário, Comissão...). */
export function NovaEntrada({ onFechar, tipoInicial, editarId, pendenciaInicial }: { onFechar: () => void; tipoInicial?: string; editarId?: string; pendenciaInicial?: string }) {
  const { estado, atualizar, mes } = useStore()
  const orig = editarId ? estado.rendas.find((r) => r.id === editarId) : undefined
  const primeiraVez = useRef(true)
  const tipos = [...estado.tiposEntrada].filter((t) => t.id !== TIPO_TERCEIROS.id).sort((a, b) => Number(b.fixa) - Number(a.fixa))
  const [pendenciaId, setPendenciaId] = useState(orig?.pendenciaId ?? pendenciaInicial ?? '')
  const [investimentoId, setInvestimentoId] = useState(orig?.investimentoId ?? '')
  const [tipoId, setTipoId] = useState(orig?.tipoId ?? tipoInicial ?? (pendenciaInicial ? TIPO_TERCEIROS.id : tipos[0]?.id) ?? NOVO)
  const abertas = pendenciasAbertas(estado, 'recebo').filter((p) => p.id !== orig?.pendenciaId)
  const listaPend = [...(orig?.pendenciaId ? estado.pendencias.filter((p) => p.id === orig.pendenciaId) : []), ...abertas]
  const [novoNome, setNovoNome] = useState('')
  const [valor, setValor] = useState(orig ? valorParaCampo(orig.valor) : '')
  const [data, setData] = useState(orig?.data ?? (mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`))
  const [obs, setObs] = useState(orig && orig.descricao !== estado.tiposEntrada.find((t) => t.id === orig.tipoId)?.nome ? orig.descricao : '')
  const [erro, setErro] = useState('')
  const valorRef = useRef<HTMLInputElement>(null)
  const tipo = estado.tiposEntrada.find((t) => t.id === tipoId) ?? (tipoId === TIPO_TERCEIROS.id ? TIPO_TERCEIROS : tipoId === TIPO_RESGATE.id ? TIPO_RESGATE : undefined)
  const ciclo = cicloDaData(estado, /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hojeISO())
  const prev = previsoesDoCiclo(estado, ciclo).find((p) => p.tipoId === tipoId)

  // Valor previsto do tipo já vem preenchido.
  useEffect(() => {
    // Ao editar, mantém o que já estava preenchido na primeira abertura.
    if (orig && primeiraVez.current) { primeiraVez.current = false; valorRef.current?.focus(); return }
    // Sugere o que falta da previsão do ciclo (ou o saldo da pendência)
    const sug = pendenciaId && tipoId === TIPO_TERCEIROS.id ? saldoDaPendencia(estado, pendenciaId) : prev?.previsto ? prev.falta : tipo?.valorPrevisto
    setValor(sug ? valorParaCampo(sug) : '')
    // O dia previsto do tipo só sugere a data em outro mês; no mês atual fica a data de hoje (o que entrou hoje, entrou hoje).
    if (tipo?.dia && /^\d{4}-\d{2}/.test(data) && data !== hojeISO()) setData(`${data.slice(0, 7)}-${String(Math.min(tipo.dia, 28)).padStart(2, '0')}`)
    valorRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoId])

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite um valor maior que zero.'); valorRef.current?.focus(); return }
    if (tipoId === NOVO && !novoNome.trim()) { setErro('Dê um nome para o novo tipo de entrada.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data.'); return }
    if (tipoId === TIPO_TERCEIROS.id && !pendenciaId) { setErro('Escolha quem pagou.'); return }
    if (tipoId === TIPO_RESGATE.id && estado.investimentos.length > 0 && !investimentoId) { setErro('Escolha de qual investimento saiu o resgate.'); return }
    const inv = tipoId === TIPO_RESGATE.id ? investimentoId || undefined : undefined
    setErro('')
    const idTipo = tipoId === NOVO ? uid() : tipoId
    const nome = tipoId === NOVO ? novoNome.trim() : tipo!.nome
    const pend = tipoId === TIPO_TERCEIROS.id ? estado.pendencias.find((p) => p.id === pendenciaId) : undefined
    atualizar((s) => ({
      ...s,
      tiposEntrada: tipoId === NOVO ? [...s.tiposEntrada, { id: idTipo, nome, fixa: false }] : [TIPO_TERCEIROS, TIPO_RESGATE].reduce((ts, t) => (idTipo === t.id && !ts.some((x) => x.id === t.id) ? [...ts, t] : ts), s.tiposEntrada),
      rendas: orig
        ? s.rendas.map((r) => (r.id === orig.id ? { ...r, data, valor: v, descricao: obs.trim() || (pend ? `${pend.pessoa} devolveu` : nome), tipoId: idTipo, pendenciaId: pend?.id, investimentoId: inv } : r))
        : [...s.rendas, { id: uid(), data, valor: v, descricao: obs.trim() || (pend ? `${pend.pessoa} devolveu` : nome), tipoId: idTipo, pendenciaId: pend?.id, investimentoId: inv }],
    }))
    toast(orig ? 'Entrada atualizada' : `${nome}: ${fmt(v)} recebido`)
    onFechar()
  }

  return (
    <Janela titulo={orig ? 'Editar entrada' : 'Nova entrada'} onFechar={onFechar}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="campo">
          <span className="label">Tipo de entrada</span>
          <div className="pills" role="group" aria-label="Tipo de entrada">
            {tipos.map((t) => <button type="button" key={t.id} className={`pill${tipoId === t.id ? ' on' : ''}`} onClick={() => { setTipoId(t.id); setPendenciaId('') }}>{t.nome}{t.fixa ? ' · fixa' : ''}</button>)}
            {estado.investimentos.length > 0 && !tipos.some((t) => t.id === TIPO_RESGATE.id) && <button type="button" className={`pill${tipoId === TIPO_RESGATE.id ? ' on' : ''}`} onClick={() => { setTipoId(TIPO_RESGATE.id); setPendenciaId('') }}>{TIPO_RESGATE.nome}</button>}
            {(listaPend.length > 0 || tipoId === TIPO_TERCEIROS.id) && <button type="button" className={`pill${tipoId === TIPO_TERCEIROS.id ? ' on' : ''}`} onClick={() => { setTipoId(TIPO_TERCEIROS.id); if (!pendenciaId && listaPend.length === 1) setPendenciaId(listaPend[0].id) }}>{TIPO_TERCEIROS.nome}</button>}
            <button type="button" className={`pill${tipoId === NOVO ? ' on' : ''}`} onClick={() => setTipoId(NOVO)}>+ Novo tipo</button>
          </div>
          {tipoId === NOVO && <input className="input" aria-label="Nome do novo tipo" placeholder="Ex.: Freela" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />}
        </div>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="e-valor">Valor (R$)</label>
            <input id="e-valor" ref={valorRef} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="e-data">Data</label>
            <input id="e-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        <div className="campo"><label className="label" htmlFor="e-obs">Observação (opcional)</label>
          <input id="e-obs" className="input" placeholder="Ex.: salário de dezembro" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
        {tipoId === TIPO_RESGATE.id && estado.investimentos.length > 0 && (
          <div className="campo"><label className="label" htmlFor="e-inv">De qual investimento?</label>
            <select id="e-inv" className="input" value={investimentoId} onChange={(e) => setInvestimentoId(e.target.value)}>
              <option value="">Escolha…</option>
              {estado.investimentos.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select></div>
        )}
        {tipoId === TIPO_TERCEIROS.id && (
          <div className="campo"><label className="label" htmlFor="e-pend">Quem pagou?</label>
            <select id="e-pend" className="input" value={pendenciaId} onChange={(e) => { setPendenciaId(e.target.value); if (e.target.value && !orig) setValor(valorParaCampo(saldoDaPendencia(estado, e.target.value))) }}>
              <option value="">Escolha…</option>
              {listaPend.map((p) => <option key={p.id} value={p.id}>{p.pessoa}{p.descricao ? ` · ${p.descricao}` : ''} (falta {fmt(saldoDaPendencia(estado, p.id))})</option>)}
            </select></div>
        )}
        {prev?.previsto ? <div className="nota">Previsão de {tipo?.nome} no ciclo {nomeCiclo(estado, ciclo)}: {fmt(prev.previsto)} · já recebido {fmt(prev.recebido)}{prev.falta > 0 ? ` · falta ${fmt(prev.falta)}` : ''}. Pode lançar aos poucos, quantas vezes precisar.</div> : null}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button type="submit" className="btn red">{orig ? 'Salvar alterações' : 'Salvar entrada'}</button>
      </form>
    </Janela>
  )
}

/** "Recebi" das Entradas previstas: a entrada já é conhecida, só falta o valor. */
export function RecebiRapido({ tipoId, onFechar }: { tipoId: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const tipo = estado.tiposEntrada.find((t) => t.id === tipoId)
  const [data, setData] = useState(hojeISO())
  const ciclo = cicloDaData(estado, /^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hojeISO())
  const prev = previsoesDoCiclo(estado, ciclo).find((p) => p.tipoId === tipoId)
  const sugerido = prev?.previsto ? prev.falta : tipo?.valorPrevisto ?? 0
  const [valor, setValor] = useState(sugerido ? valorParaCampo(sugerido) : '')
  const [obs, setObs] = useState('')
  const [erro, setErro] = useState('')
  const valorRef = useRef<HTMLInputElement>(null)
  useEffect(() => { valorRef.current?.focus() }, [])
  if (!tipo) return null

  function gravar(v: number) {
    if (!(v > 0)) { setErro('Digite um valor maior que zero.'); valorRef.current?.focus(); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data.'); return }
    atualizar((s) => ({ ...s, rendas: [...s.rendas, { id: uid(), data, valor: v, descricao: obs.trim() || tipo!.nome, tipoId }] }))
    toast(`${tipo!.nome}: ${fmt(v)} recebido`)
    onFechar()
  }
  return (
    <Janela titulo={`Recebi · ${tipo.nome}`} onFechar={onFechar} largura={460}>
      <form onSubmit={(e) => { e.preventDefault(); gravar(parseValor(valor)) }} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {prev?.previsto
          ? <div className="sub">Previsto no ciclo {nomeCiclo(estado, ciclo)}: <strong>{fmt(prev.previsto)}</strong> · já recebido {fmt(prev.recebido)}{prev.falta > 0 ? ` · falta ${fmt(prev.falta)}` : ''}</div>
          : prev?.recebido ? <div className="sub">Já recebido no ciclo {nomeCiclo(estado, ciclo)}: <strong>{fmt(prev.recebido)}</strong></div> : null}
        {prev && prev.recebido > 0 && (prev.previsto ? prev.falta === 0 : true) && <div className="nota" style={{ margin: 0 }}>Já existe recebimento de {tipo.nome} neste ciclo. Salve só se entrou um valor a mais; se foi registrado duas vezes, apague o repetido clicando no valor recebido em A receber (ou em Lançamentos).</div>}
        <div className="campo"><label className="label" htmlFor="rr-valor">Quanto entrou (R$)</label>
          <input id="rr-valor" ref={valorRef} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        <details className="mais-opcoes">
          <summary>Mais opções (data {data === hojeISO() ? 'de hoje' : data.split('-').reverse().join('/')})</summary>
          <div className="grid2" style={{ marginTop: 10 }}>
            <div className="campo"><label className="label" htmlFor="rr-data">Data</label>
              <input id="rr-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
            <div className="campo"><label className="label" htmlFor="rr-obs">Observação</label>
              <input id="rr-obs" className="input" placeholder="Opcional" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
          </div>
        </details>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          {prev?.previsto && prev.falta > 0 && <button type="button" className="btn" onClick={() => gravar(prev.falta)}>Recebi o valor todo ({fmt(prev.falta)})</button>}
        </div>
      </form>
    </Janela>
  )
}
