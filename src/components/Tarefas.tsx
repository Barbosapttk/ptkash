import { useRef, useState } from 'react'
import { adiarTarefa, concluirTarefa, feitosNaSemana, inicioSemana, registrarHabito, semanasSeguidas, sequencia, somaDiasISO, useStore } from '../store'
import { NOME_AREA, NOME_REPETICAO, type Area, type Plano, type Prazo, type Repeticao } from '../types'
import { dataBR, fmt, hojeISO, parseValor, uid, valorParaCampo } from '../util'
import { Icone, Janela, VerFoto, confirmar, toast } from './ui'

const SEMANA_CURTA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const SEMANA_NOME = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** Opções de "avisar antes" (em dias). O documento avisa 60, 30 e 7 dias antes. */
export const AVISOS: [string, number[]][] = [['Só no dia', []], ['1 dia antes', [1]], ['1 semana antes', [7]], ['30 dias antes', [30]], ['Documento: 60, 30 e 7 dias', [60, 30, 7]]]

/** Concluir uma tarefa: cria a próxima (se repete) e, se tem valor, abre o Novo gasto preenchido. */
export function useConcluir() {
  const { atualizar, setRascunho, abrirModal } = useStore()
  return (p: Plano) => {
    atualizar((s) => concluirTarefa(s, p.id))
    if (p.feito) return
    if (p.valor && !p.lancamentoId) {
      setRascunho({ valor: valorParaCampo(p.valor), descricao: p.titulo, categoriaId: p.categoriaId, planoId: p.id })
      abrirModal('gasto')
      toast('Tarefa feita. Confira e salve o gasto')
    } else if (p.repete) toast(`Feito. A próxima já está na agenda (${NOME_REPETICAO[p.repete].toLowerCase()})`)
    else toast('Feito')
  }
}

/** Formulário de tarefa (aba Planos e janela "Nova tarefa"). `inicial` preenche; `sugestoes` vira atalhos de título. */
export function FormTarefa({ inicial, sugestoes, onSalvo, compacto }: { inicial?: Partial<Plano>; sugestoes?: string[]; onSalvo?: () => void; compacto?: boolean }) {
  const { estado, atualizar } = useStore()
  const hoje = hojeISO()
  const [tit, setTit] = useState(inicial?.titulo ?? '')
  const [prazo, setPrazo] = useState<Prazo | 'habito'>(inicial?.habito ? 'habito' : inicial?.prazo ?? 'semana')
  const [data, setData] = useState(inicial?.data ?? ''), [hora, setHora] = useState(inicial?.hora ?? '')
  const [rep, setRep] = useState<Repeticao | ''>(inicial?.repete ?? ''), [repDias, setRepDias] = useState<number[]>(inicial?.repDias ?? []), [repInt, setRepInt] = useState(String(inicial?.repIntervalo ?? 30)), [repMeses, setRepMeses] = useState(String(inicial?.repete === 'meses' ? inicial.repIntervalo ?? 2 : 2))
  const [aviso, setAviso] = useState(JSON.stringify(inicial?.avisoDias ?? []))
  const [area, setArea] = useState<Area | ''>(inicial?.area ?? '')
  const [valor, setValor] = useState(inicial?.valor ? valorParaCampo(inicial.valor) : ''), [cat, setCat] = useState(inicial?.categoriaId ?? '')
  const [lista, setLista] = useState((inicial?.checklist ?? []).map((c) => c.texto).join('\n'))
  const [vezes, setVezes] = useState(String(inicial?.habito?.vezes ?? 3)), [inicioHab, setInicioHab] = useState(inicial?.habito?.inicio ?? '')
  const [pessoa, setPessoa] = useState(inicial?.pessoa ?? '')
  const pessoasUsadas = [...new Set(estado.planos.map((x) => x.pessoa).filter((x): x is string => !!x))].sort()
  const [obs, setObs] = useState(inicial?.obs ?? ''), [erro, setErro] = useState('')
  const idf = compacto ? 'nt' : 'p'

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!tit.trim()) { setErro('Escreva o que você precisa fazer.'); return }
    if (prazo === 'data' && !data) { setErro('Escolha a data.'); return }
    if (rep === 'dias' && !repDias.length) { setErro('Escolha os dias da semana.'); return }
    const v = valor.trim() ? parseValor(valor) : undefined
    if (v !== undefined && !(v > 0)) { setErro('O valor previsto precisa ser maior que zero (ou deixe em branco).'); return }
    setErro('')
    const ehHabito = prazo === 'habito'
    const itens = lista.split('\n').map((t) => t.trim()).filter(Boolean)
    const avisoDias = JSON.parse(aviso) as number[]
    const nova: Plano = {
      id: uid(), titulo: tit.trim(), prazo: ehHabito ? 'semana' : prazo, criadoEm: hoje, feito: false,
      data: prazo === 'data' ? data : undefined, hora: prazo === 'data' && hora ? hora : undefined, obs: obs.trim() || undefined,
      repete: prazo === 'data' && rep ? rep : undefined, repDias: rep === 'dias' ? [...repDias].sort() : undefined,
      repIntervalo: rep === 'apos' ? Math.max(1, Number(repInt) || 30) : rep === 'meses' ? Math.max(1, Math.min(60, Number(repMeses) || 2)) : undefined,
      pessoa: pessoa.trim() || undefined,
      avisoDias: prazo === 'data' && avisoDias.length ? avisoDias : undefined,
      area: area || undefined, valor: ehHabito ? undefined : v, categoriaId: !ehHabito && v && cat ? cat : undefined,
      checklist: itens.length ? itens.map((texto) => ({ id: uid(), texto, feito: false })) : undefined,
      habito: ehHabito ? { vezes: Math.min(7, Math.max(1, Number(vezes) || 1)), registros: [], ...(inicioHab > hoje ? { inicio: inicioHab } : {}) } : undefined,
      origem: inicial?.origem, pacote: inicial?.pacote,
    }
    atualizar((s) => ({ ...s, planos: [...s.planos, nova] }))
    toast(ehHabito ? 'Hábito criado' : 'Tarefa criada')
    setTit(''); setData(''); setHora(''); setObs(''); setRep(''); setRepDias([]); setValor(''); setCat(''); setLista(''); setInicioHab('')
    onSalvo?.()
  }

  return (
    <form className={compacto ? 'form-tarefa' : 'card form-tarefa'} onSubmit={salvar} aria-label="Nova tarefa">
      <div className="campo"><label className="label" htmlFor={`${idf}-tit`}>O que precisa fazer</label>
        <input id={`${idf}-tit`} className="input" placeholder="Ex.: renovar a CNH, revisão do carro, academia" value={tit} onChange={(e) => setTit(e.target.value)} /></div>
      {sugestoes && sugestoes.length > 0 && <div className="pills">{sugestoes.map((x) => <button type="button" key={x} className="pill" onClick={() => setTit(x)}>{x}</button>)}</div>}
      <div className="campo"><span className="label">Quando</span>
        <div className="pills" role="group" aria-label="Quando">
          {([['data', 'Data marcada'], ['semana', 'Esta semana'], ['mes', 'Este mês'], ['ano', 'Este ano'], ['habito', 'Hábito semanal']] as [Prazo | 'habito', string][]).map(([k, n]) => (
            <button type="button" key={k} className={`pill${prazo === k ? ' on' : ''}`} onClick={() => setPrazo(k)}>{n}</button>))}
        </div></div>
      {prazo === 'data' && <>
        <div className="grid3">
          <div className="campo"><label className="label" htmlFor={`${idf}-data`}>{area === 'documentos' ? 'Vence em' : 'Data'}</label><input id={`${idf}-data`} type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor={`${idf}-hora`}>Horário (opcional)</label><input id={`${idf}-hora`} type="time" className="input" value={hora} onChange={(e) => setHora(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor={`${idf}-aviso`}>Avisar</label>
            <select id={`${idf}-aviso`} className="input" value={aviso} onChange={(e) => setAviso(e.target.value)}>
              {AVISOS.map(([n, d]) => <option key={n} value={JSON.stringify(d)}>{n}</option>)}
            </select></div>
        </div>
        <div className="grid3">
          <div className="campo"><label className="label" htmlFor={`${idf}-rep`}>Repetir</label>
            <select id={`${idf}-rep`} className="input" value={rep} onChange={(e) => setRep(e.target.value as Repeticao | '')}>
              <option value="">Não repete</option>
              {(Object.keys(NOME_REPETICAO) as Repeticao[]).map((r) => <option key={r} value={r}>{NOME_REPETICAO[r]}</option>)}
            </select></div>
          {rep === 'dias' && <div className="campo" style={{ gridColumn: 'span 2' }}><span className="label">Dias</span>
            <div className="pills dias-semana" role="group" aria-label="Dias da semana">
              {SEMANA_CURTA.map((d, i) => <button type="button" key={i} aria-label={SEMANA_NOME[i]} className={`pill${repDias.includes(i) ? ' on' : ''}`} onClick={() => setRepDias(repDias.includes(i) ? repDias.filter((x) => x !== i) : [...repDias, i])}>{d}</button>)}
            </div></div>}
          {rep === 'meses' && <div className="campo"><label className="label" htmlFor={`${idf}-meses`}>De quantos em quantos meses</label><input id={`${idf}-meses`} type="number" min={1} max={60} className="input" value={repMeses} onChange={(e) => setRepMeses(e.target.value)} /></div>}
          {rep === 'apos' && <div className="campo"><label className="label" htmlFor={`${idf}-int`}>Quantos dias depois</label><input id={`${idf}-int`} type="number" min={1} max={730} className="input" value={repInt} onChange={(e) => setRepInt(e.target.value)} /></div>}
        </div>
      </>}
      {prazo === 'habito' && <div className="grid3">
        <div className="campo"><label className="label" htmlFor={`${idf}-vezes`}>Quantas vezes por semana</label>
          <input id={`${idf}-vezes`} type="number" min={1} max={7} className="input" value={vezes} onChange={(e) => setVezes(e.target.value)} /></div>
        <div className="campo"><label className="label" htmlFor={`${idf}-ini`}>Começa em (opcional)</label>
          <input id={`${idf}-ini`} type="date" className="input" min={hoje} value={inicioHab} onChange={(e) => setInicioHab(e.target.value)} /></div>
      </div>}
      <div className="grid3">
        <div className="campo"><label className="label" htmlFor={`${idf}-area`}>Área</label>
          <select id={`${idf}-area`} className="input" value={area} onChange={(e) => { const a = e.target.value as Area | ''; setArea(a); if (a === 'documentos' && aviso === '[]') setAviso(JSON.stringify([60, 30, 7])) }}>
            <option value="">Sem área</option>
            {(Object.keys(NOME_AREA) as Area[]).map((a) => <option key={a} value={a}>{NOME_AREA[a]}</option>)}
          </select></div>
        <div className="campo"><label className="label" htmlFor={`${idf}-pessoa`}>Para quem (opcional)</label>
          <input id={`${idf}-pessoa`} className="input" list={`${idf}-pessoas`} placeholder="Ex.: eu, mãe" value={pessoa} onChange={(e) => setPessoa(e.target.value)} />
          <datalist id={`${idf}-pessoas`}>{pessoasUsadas.map((x) => <option key={x} value={x} />)}</datalist></div>
        {prazo !== 'habito' && <div className="campo"><label className="label" htmlFor={`${idf}-valor`}>Valor previsto (opcional)</label><input id={`${idf}-valor`} className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>}
        {prazo !== 'habito' && valor.trim() && <div className="campo"><label className="label" htmlFor={`${idf}-cat`}>Categoria do gasto</label>
          <select id={`${idf}-cat`} className="input" value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">Escolher ao lançar</option>
            {estado.categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select></div>}
      </div>
      {!compacto && <div className="campo"><label className="label" htmlFor={`${idf}-lista`}>Checklist (opcional, um item por linha)</label>
        <textarea id={`${idf}-lista`} className="input" rows={2} placeholder={'Ex.: separar documentos\nagendar horário'} value={lista} onChange={(e) => setLista(e.target.value)} /></div>}
      <div className="campo"><label className="label" htmlFor={`${idf}-obs`}>Observação (opcional)</label><input id={`${idf}-obs`} className="input" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
      {erro && <div className="erro" role="alert">{erro}</div>}
      <button className="btn claro" type="submit" style={{ alignSelf: 'flex-start' }}>{prazo === 'habito' ? 'Criar hábito' : 'Adicionar tarefa'}</button>
    </form>
  )
}

/** Quando a tarefa vence (para "atrasada"). */
export function limiteTarefa(p: Plano) {
  if (p.prazo === 'data') return p.data
  const d = new Date(p.criadoEm + 'T12:00:00')
  if (p.prazo === 'semana') { d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); return d.toISOString().slice(0, 10) }
  if (p.prazo === 'mes') return new Date(d.getFullYear(), d.getMonth() + 1, 0, 12).toISOString().slice(0, 10)
  return `${d.getFullYear()}-12-31`
}

/** Uma tarefa: marcar, checklist, anexo, adiar, pausar (se repete) e remover. */
export function TarefaItem({ p }: { p: Plano }) {
  const { estado, atualizar, salvarFoto, apagarFoto } = useStore()
  const concluir = useConcluir()
  const [aberta, setAberta] = useState(false), [novoItem, setNovoItem] = useState(''), [verFoto, setVerFoto] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const hoje = hojeISO()
  const ate = limiteTarefa(p)
  const atrasada = !p.feito && !!ate && ate < hoje && !(p.pausadoAte && p.pausadoAte >= hoje)
  const seq = p.repete ? sequencia(estado, p.serie ?? p.id) : 0
  const feitos = p.checklist?.filter((c) => c.feito).length ?? 0
  const pausada = !!p.pausadoAte && p.pausadoAte >= hoje
  const origem = p.origem?.tipo === 'lancamento' ? estado.lancamentos.find((l) => l.id === p.origem!.id)?.descricao
    : p.origem?.tipo === 'conta' ? estado.contas.find((c) => c.id === p.origem!.id)?.nome
    : p.origem?.tipo === 'pendencia' ? estado.pendencias.find((x) => x.id === p.origem!.id)?.pessoa : undefined
  const mudar = (f: (x: Plano) => Plano) => atualizar((s) => ({ ...s, planos: s.planos.map((x) => (x.id === p.id ? f(x) : x)) }))
  const quando = p.prazo === 'data' ? `${dataBR(p.data!)}${p.hora ? ` às ${p.hora}` : ''}` : `até ${dataBR(ate!)}`

  async function anexar(f: File) {
    const id = uid()
    await salvarFoto(id, f)
    if (p.fotoId) await apagarFoto(p.fotoId).catch(() => undefined)
    mudar((x) => ({ ...x, fotoId: id }))
    toast('Anexo salvo')
  }
  async function remover() {
    if (!(await confirmar(`Remover "${p.titulo}"?`))) return
    if (p.fotoId) await apagarFoto(p.fotoId).catch(() => undefined)
    atualizar((s) => ({ ...s, planos: s.planos.filter((x) => x.id !== p.id) }))
  }

  return (
    <div className={`item tarefa${p.feito ? ' feito' : ''}${atrasada ? ' atrasada' : ''}${pausada ? ' pausada' : ''}`}>
      <div className="tarefa-linha">
        <button className={`check${p.feito ? ' on' : ''}`} aria-label={`${p.feito ? 'Desmarcar' : 'Marcar'} ${p.titulo} como feito`} onClick={() => concluir(p)}>{p.feito && <Icone n="check" s={14} w={3} />}</button>
        <div className="tarefa-txt" onClick={() => setAberta(!aberta)}>
          <div className="forte">{p.titulo}</div>
          <div className="sub">
            <Icone n="cal" s={13} /> {quando}
            {atrasada && <span className="vermelho"> · atrasada</span>}
            {p.area && <span className="tag-area"> {NOME_AREA[p.area]}</span>}
            {p.pessoa && <span className="tag-area"> {p.pessoa}</span>}
            {p.repete && <> · <Icone n="repetir" s={13} /> {p.repete === 'meses' ? `a cada ${p.repIntervalo ?? 2} meses` : NOME_REPETICAO[p.repete].toLowerCase()}{p.repete === 'dias' && p.repDias ? ` (${p.repDias.map((d) => SEMANA_NOME[d].slice(0, 3)).join(', ')})` : ''}{p.repete === 'apos' ? ` (${p.repIntervalo} dias)` : ''}{seq > 1 ? ` · ${seq} seguidas` : ''}</>}
            {pausada && <span className="amarelo"> · pausada até {dataBR(p.pausadoAte!)}</span>}
            {p.avisoDias?.length ? <> · <Icone n="bell" s={13} /> {p.avisoDias.join(', ')} dias antes</> : null}
            {p.valor ? <> · <span className="forte">{fmt(p.valor)}</span>{p.lancamentoId ? <span className="verde"> · gasto lançado</span> : ''}</> : null}
            {p.checklist?.length ? <> · <Icone n="lista" s={13} /> {feitos}/{p.checklist.length}</> : null}
            {p.fotoId && <> · <Icone n="cam" s={13} /> anexo</>}
            {origem && <span className="muted"> · de: {origem}</span>}
            {p.obs ? ` · ${p.obs}` : ''}
          </div>
        </div>
        <button className="icone-btn mini" aria-label={aberta ? 'Fechar detalhes' : 'Abrir detalhes'} aria-expanded={aberta} onClick={() => setAberta(!aberta)}><Icone n={aberta ? 'x' : 'plus'} s={15} /></button>
      </div>
      {aberta && (
        <div className="tarefa-detalhe">
          {(p.checklist?.length || !p.feito) && <div className="checklist">
            {p.checklist?.map((c) => (
              <label key={c.id} className="check-item">
                <input type="checkbox" checked={c.feito} onChange={() => mudar((x) => ({ ...x, checklist: x.checklist!.map((y) => (y.id === c.id ? { ...y, feito: !y.feito } : y)) }))} />
                <span className={c.feito ? 'riscado' : ''}>{c.texto}</span>
                <button type="button" className="icone-btn mini" aria-label={`Remover ${c.texto}`} onClick={(e) => { e.preventDefault(); mudar((x) => ({ ...x, checklist: x.checklist!.filter((y) => y.id !== c.id) })) }}><Icone n="x" s={12} /></button>
              </label>
            ))}
            <form className="check-novo" onSubmit={(e) => { e.preventDefault(); if (!novoItem.trim()) return; mudar((x) => ({ ...x, checklist: [...(x.checklist ?? []), { id: uid(), texto: novoItem.trim(), feito: false }] })); setNovoItem('') }}>
              <input className="input mini" placeholder="Novo item do checklist" aria-label="Novo item do checklist" value={novoItem} onChange={(e) => setNovoItem(e.target.value)} />
              <button className="btn peq" type="submit">Adicionar</button>
            </form>
          </div>}
          <div className="tarefa-acoes">
            {!p.feito && <>
              <span className="sub">Adiar:</span>
              <button className="btn peq" onClick={() => { atualizar((s) => adiarTarefa(s, p.id, 'amanha')); toast('Adiada para amanhã') }}>Amanhã</button>
              <button className="btn peq" onClick={() => { atualizar((s) => adiarTarefa(s, p.id, 'semana')); toast('Adiada para a próxima segunda') }}>Próxima semana</button>
              <button className="btn peq" onClick={() => { atualizar((s) => adiarTarefa(s, p.id, 'mes')); toast('Adiada para o mês que vem') }}>Próximo mês</button>
            </>}
            {p.repete && !p.feito && (pausada
              ? <button className="btn peq" onClick={() => mudar((x) => ({ ...x, pausadoAte: undefined }))}>Retomar rotina</button>
              : <select className="input mini" aria-label="Pausar rotina" value="" onChange={(e) => { const d = Number(e.target.value); if (!d) return; mudar((x) => ({ ...x, pausadoAte: somaDiasISO(hoje, d), data: x.data && x.data <= somaDiasISO(hoje, d) ? somaDiasISO(hoje, d + 1) : x.data })); toast('Rotina pausada: a sequência não quebra') }}>
                  <option value="">Pausar…</option><option value="7">1 semana</option><option value="14">2 semanas</option><option value="30">1 mês</option>
                </select>)}
            <span style={{ flex: 1 }} />
            {p.fotoId && <button className="btn peq" onClick={() => setVerFoto(true)}><Icone n="cam" s={14} /> Ver anexo</button>}
            <button className="btn peq" onClick={() => arquivo.current?.click()}><Icone n="cam" s={14} /> {p.fotoId ? 'Trocar anexo' : 'Anexar'}</button>
            <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) anexar(f); e.target.value = '' }} />
            <button className="icone-btn mini" aria-label={`Remover ${p.titulo}`} onClick={remover}><Icone n="lixo" s={15} /></button>
          </div>
        </div>
      )}
      {verFoto && p.fotoId && <VerFoto fotoId={p.fotoId} onFechar={() => setVerFoto(false)} />}
    </div>
  )
}

/** Hábito semanal: os 7 dias da semana para marcar, a meta e as semanas seguidas. */
export function HabitoItem({ p }: { p: Plano }) {
  const { atualizar } = useStore()
  const hoje = hojeISO(), ini = inicioSemana(hoje)
  const feitos = feitosNaSemana(p), seguidas = semanasSeguidas(p)
  const pausada = !!p.pausadoAte && p.pausadoAte >= hoje
  const comeca = p.habito?.inicio && p.habito.inicio > hoje ? p.habito.inicio : undefined
  async function remover() { if (await confirmar(`Remover o hábito "${p.titulo}"?`)) atualizar((s) => ({ ...s, planos: s.planos.filter((x) => x.id !== p.id) })) }
  return (
    <div className={`habito${pausada ? ' pausada' : ''}`}>
      <div className="linha">
        <div style={{ minWidth: 0 }}><div className="forte">{p.titulo}</div>
          <div className="sub">{comeca ? `Começa em ${dataBR(comeca)} · ${p.habito!.vezes} ${p.habito!.vezes === 1 ? 'vez' : 'vezes'} por semana` : `${feitos} de ${p.habito!.vezes} nesta semana`}{!comeca && seguidas > 0 ? ` · ${seguidas} ${seguidas === 1 ? 'semana' : 'semanas'} seguidas` : ''}{p.area ? ` · ${NOME_AREA[p.area]}` : ''}{pausada ? ` · pausado até ${dataBR(p.pausadoAte!)}` : ''}</div></div>
        <span style={{ display: 'flex', gap: 6 }}>
          <select className="input mini" aria-label={`Pausar ${p.titulo}`} value="" onChange={(e) => { const d = Number(e.target.value); atualizar((s) => ({ ...s, planos: s.planos.map((x) => (x.id === p.id ? { ...x, pausadoAte: d ? somaDiasISO(hoje, d) : undefined } : x)) })) }}>
            <option value="">{pausada ? 'Pausado' : 'Pausar…'}</option><option value="7">1 semana</option><option value="14">2 semanas</option><option value="30">1 mês</option>{pausada && <option value="0">Retomar</option>}
          </select>
          <button className="icone-btn mini" aria-label={`Remover ${p.titulo}`} onClick={remover}><Icone n="lixo" s={15} /></button>
        </span>
      </div>
      {!comeca && <div className="semana-dias" role="group" aria-label={`Dias da semana de ${p.titulo}`}>
        {Array.from({ length: 7 }, (_, i) => somaDiasISO(ini, i)).map((d) => {
          const feito = p.habito!.registros.includes(d), futuro = d > hoje
          return <button key={d} disabled={futuro} className={`dia${feito ? ' on' : ''}${d === hoje ? ' hoje' : ''}`} aria-pressed={feito} aria-label={`${SEMANA_NOME[new Date(d + 'T12:00:00').getDay()]} ${dataBR(d)}`} onClick={() => atualizar((s) => registrarHabito(s, p.id, d))}>
            <span>{SEMANA_CURTA[new Date(d + 'T12:00:00').getDay()]}</span>{feito && <Icone n="check" s={12} w={3} />}</button>
        })}
        <div className="barra" style={{ flex: 1, alignSelf: 'center' }}><div className={feitos >= p.habito!.vezes ? '' : 'yel'} style={{ width: `${Math.min(100, (feitos / p.habito!.vezes) * 100)}%`, background: feitos >= p.habito!.vezes ? '#00a888' : undefined }} /></div>
      </div>}
    </div>
  )
}

/** Janela "Nova tarefa", aberta a partir de um lançamento, conta ou pendência (com sugestões de título). */
export function NovaTarefaJanela({ onFechar }: { onFechar: () => void }) {
  const { rascunho, setRascunho } = useStore()
  const [r] = useState(rascunho?.tarefa)
  return (
    <Janela titulo="Novo lembrete" onFechar={() => { setRascunho(null); onFechar() }} largura={620}>
      <FormTarefa compacto inicial={r} sugestoes={r?.sugestoes} onSalvo={() => { setRascunho(null); onFechar() }} />
    </Janela>
  )
}
/** Atalho para abrir a janela "Nova tarefa" já preenchida. */
export function useNovaTarefa() {
  const { setRascunho, abrirModal } = useStore()
  return (inicial: Partial<Plano> & { sugestoes?: string[] }) => { setRascunho({ tarefa: { prazo: 'data', data: somaDiasISO(hojeISO(), 7), ...inicial } }); abrirModal('tarefa') }
}
