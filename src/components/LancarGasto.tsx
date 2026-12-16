import { useEffect, useMemo, useRef, useState } from 'react'
import { pendenciasAbertas, saldoDaPendencia, useStore, valorParcela } from '../store'
import { CAT_DIVIDAS, CAT_INVEST } from '../seed'
import { GRUPOS, type Pagamento } from '../types'
import { comprimirFoto, fmt, hojeISO, mesDe, mesFatura, nomeMes, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { Icone, Janela, VerFoto, toast } from './ui'
import { lerNota } from '../ocr'

// Atalhos de categoria mais usados; o resto fica no seletor.
const ATALHOS = ['supermercado', 'comer-fora', 'academia', 'gasolina']
const normalizar = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** Janela "Novo gasto" (ou "Editar gasto", quando recebe o id de um lançamento). */
export function LancarGasto({ onFechar, editarId }: { onFechar: () => void; editarId?: string }) {
  const { estado, atualizar, mes, salvarFoto, apagarFoto, rascunho, setRascunho } = useStore()
  const orig = editarId ? estado.lancamentos.find((l) => l.id === editarId) : undefined
  const [valor, setValor] = useState(orig ? valorParaCampo(orig.valor) : '')
  const [data, setData] = useState(() => orig?.data ?? (mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`))
  const [descricao, setDescricao] = useState(orig?.descricao ?? '')
  const [categoriaId, setCategoriaId] = useState(orig?.categoriaId ?? estado.categorias.find((c) => c.id === 'supermercado')?.id ?? estado.categorias[0]?.id ?? '')
  // Gasto novo: começa com a última forma de pagamento usada
  const ultimo = useMemo(() => [...estado.lancamentos].filter((l) => !l.anterior && !l.contaId && !l.pendenciaId).sort((a, b) => a.data.localeCompare(b.data)).at(-1), [estado.lancamentos])
  const pagDe = (l?: { pagamento: Pagamento; cartaoId?: string }) => !l ? 'pix' : l.pagamento === 'cartao' ? (estado.cartoes.some((c) => c.id === l.cartaoId) ? `cartao:${l.cartaoId}` : 'pix') : l.pagamento
  const [pag, setPagEstado] = useState<string>(orig ? pagDe(orig) : pagDe(ultimo))
  const pagTocado = useRef(!!orig)
  const setPag = (v: string) => { pagTocado.current = true; setPagEstado(v) } // 'pix' | 'debito' | 'dinheiro' | 'cartao:<id>'
  const [parcelas, setParcelas] = useState(orig?.parcelas ?? 1)
  const [pendenciaId, setPendenciaId] = useState(orig?.pendenciaId ?? '')
  const [investimentoId, setInvestimentoId] = useState(orig?.investimentoId ?? '')
  const [desejoId, setDesejoId] = useState('')
  const [planoId, setPlanoId] = useState('')
  const [foto, setFoto] = useState<File | null>(null)
  const [fotoAtual, setFotoAtual] = useState(orig?.fotoId)
  const [verFoto, setVerFoto] = useState(false)
  const [leitura, setLeitura] = useState<{ estado: 'lendo' | 'ok' | 'falhou'; progresso: number; msg?: string } | null>(null)
  const tocado = useRef({ valor: !!orig, descricao: !!orig, data: !!orig, categoria: !!orig })
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const valorRef = useRef<HTMLInputElement>(null)

  useEffect(() => { valorRef.current?.focus() }, [])
  // Vindo de "Comprei" na tela de planos.
  useEffect(() => {
    if (!rascunho) return
    if (rascunho.valor) { setValor(rascunho.valor); tocado.current.valor = true }
    if (rascunho.descricao) setDescricao(rascunho.descricao)
    if (rascunho.categoriaId) setCategoriaId(rascunho.categoriaId)
    if (rascunho.pag) setPag(rascunho.pag)
    if (rascunho.investimentoId) setInvestimentoId(rascunho.investimentoId)
    if (rascunho.desejoId) setDesejoId(rascunho.desejoId)
    if (rascunho.planoId) setPlanoId(rascunho.planoId)
    if (rascunho.pendenciaId) { setPendenciaId(rascunho.pendenciaId); tocado.current.descricao = true }
    setRascunho(null)
  }, [rascunho, setRascunho])

  const cat = estado.categorias.find((c) => c.id === categoriaId) ?? (categoriaId === CAT_DIVIDAS.id ? CAT_DIVIDAS : undefined)
  const abertas = pendenciasAbertas(estado, 'devo').filter((p) => p.id !== orig?.pendenciaId)
  const listaPend = [...(orig?.pendenciaId ? estado.pendencias.filter((p) => p.id === orig.pendenciaId) : []), ...abertas]
  // "Pagamento de dívidas" aparece na lista quando há dívidas em aberto (mesmo antes de existir)
  const categorias = estado.categorias.some((c) => c.id === CAT_DIVIDAS.id) || (categoriaId !== CAT_DIVIDAS.id && listaPend.length === 0) ? estado.categorias : [...estado.categorias, CAT_DIVIDAS]
  // Ao editar um gasto que já está ligado a uma dívida ou investimento, a ligação continua (mesmo com outra categoria)
  const ehDivida = categoriaId === CAT_DIVIDAS.id || !!orig?.pendenciaId
  const ehAporte = categoriaId === CAT_INVEST.id || !!orig?.investimentoId
  const comInvest = estado.investimentos.length > 0
  const categoriasLista = comInvest && !categorias.some((c) => c.id === CAT_INVEST.id) ? [...categorias, CAT_INVEST] : categorias
  function escolherPendencia(id: string) {
    setPendenciaId(id)
    const p = estado.pendencias.find((x) => x.id === id)
    if (!p || orig) return
    if (!tocado.current.categoria) setCategoriaId(CAT_DIVIDAS.id)
    if (!tocado.current.descricao || descricao.startsWith('Pagamento: ')) setDescricao(`Pagamento: ${p.pessoa}${p.descricao ? ` (${p.descricao})` : ''}`)
    if (!tocado.current.valor) setValor(valorParaCampo(saldoDaPendencia(estado, id)))
  }
  const cartaoId = pag.startsWith('cartao:') ? pag.slice(7) : undefined
  const cartao = estado.cartoes.find((c) => c.id === cartaoId)
  const opcoesPag = useMemo(() => [
    { id: 'pix', nome: 'Pix' }, { id: 'debito', nome: 'Débito' }, { id: 'dinheiro', nome: 'Dinheiro' },
    ...estado.cartoes.map((c) => ({ id: `cartao:${c.id}`, nome: c.nome })),
  ], [estado.cartoes])
  const atalhos = ATALHOS.map((id) => estado.categorias.find((c) => c.id === id)).filter((c) => !!c)
  const v = parseValor(valor)
  const primeiraFatura = cartao ? mesFatura(/^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hojeISO(), cartao.diaFechamento) : ''

  /** O app aprende: se você já lançou algo com esse nome, sugere a mesma categoria e forma de pagamento. */
  function aprender(texto: string) {
    const t = normalizar(texto)
    if (t.length < 3 || orig) return
    const igual = [...estado.lancamentos].filter((l) => !l.anterior && normalizar(l.descricao).startsWith(t)).sort((a, b) => b.data.localeCompare(a.data))[0]
    if (!igual) return
    if (!tocado.current.categoria && estado.categorias.some((c) => c.id === igual.categoriaId)) setCategoriaId(igual.categoriaId)
    if (!pagTocado.current) setPagEstado(pagDe(igual))
  }

  /** Lê a foto e preenche só os campos que você ainda não mexeu. */
  async function lerFoto(f: File) {
    setLeitura({ estado: 'lendo', progresso: 0 })
    try {
      const img = await comprimirFoto(f, 2000, 0.92)
      const r = await lerNota(img, (p) => setLeitura({ estado: 'lendo', progresso: p }))
      const achou: string[] = []
      if (r.valor && !tocado.current.valor) { setValor(valorParaCampo(r.valor)); achou.push(fmt(r.valor)) }
      if (r.local && !tocado.current.descricao) { setDescricao(r.local); achou.push(r.local) }
      if (r.data && !tocado.current.data) { setData(r.data); achou.push(r.data.split('-').reverse().join('/')) }
      const cat = r.categoriaId && estado.categorias.find((c) => c.id === r.categoriaId)
      if (cat && !tocado.current.categoria) { setCategoriaId(cat.id); achou.push(cat.nome) }
      setLeitura(achou.length
        ? { estado: 'ok', progresso: 1, msg: `Lido do comprovante: ${achou.join(' · ')}. Confira antes de salvar.` }
        : { estado: 'falhou', progresso: 1, msg: 'Não consegui ler os dados desta foto. A foto fica anexada; preencha os campos à mão.' })
    } catch (err) {
      console.error('Leitura da nota falhou', err)
      setLeitura({ estado: 'falhou', progresso: 1, msg: 'Não consegui ler o comprovante agora. A foto fica anexada; preencha os campos à mão.' })
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!(v > 0)) { setErro('Digite um valor maior que zero, por exemplo 200,00.'); valorRef.current?.focus(); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data do gasto.'); return }
    if (!categoriaId) { setErro('Escolha uma categoria.'); return }
    setErro('')
    setSalvando(true)
    try {
      let fotoId = fotoAtual
      if (foto) { fotoId = uid(); await salvarFoto(fotoId, await comprimirFoto(foto)) }
      if (orig?.fotoId && orig.fotoId !== fotoId) apagarFoto(orig.fotoId)
      const pagamento: Pagamento = cartaoId ? 'cartao' : (pag as Pagamento)
      if (categoriaId === CAT_INVEST.id && comInvest && !investimentoId) { setErro('Escolha em qual investimento foi o aporte.'); return }
      const novo = { ...(orig ?? {}), id: orig?.id ?? uid(), data, valor: v, descricao: descricao.trim() || cat?.nome || 'Gasto', categoriaId, pagamento, cartaoId, parcelas: cartaoId && parcelas > 1 ? parcelas : undefined, fotoId, pendenciaId: ehDivida && pendenciaId ? pendenciaId : undefined, investimentoId: ehAporte && investimentoId ? investimentoId : undefined }
      atualizar((s) => ({ ...s, planos: planoId ? s.planos.map((x) => (x.id === planoId ? { ...x, lancamentoId: novo.id } : x)) : s.planos, desejos: desejoId ? s.desejos.map((d) => (d.id === desejoId ? { ...d, comprado: true } : d)) : s.desejos, categorias: [CAT_DIVIDAS, CAT_INVEST].reduce((cs, c) => (categoriaId === c.id && !cs.some((x) => x.id === c.id) ? [...cs, c] : cs), s.categorias), lancamentos: orig ? s.lancamentos.map((l) => (l.id === orig.id ? novo : l)) : [...s.lancamentos, novo] }))
      toast(orig ? 'Gasto atualizado' : cartaoId && parcelas > 1 ? `Compra de ${fmt(v)} em ${parcelas}x salva` : `Gasto de ${fmt(v)} salvo`)
      onFechar()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui salvar a foto.')
      setSalvando(false)
    }
  }

  return (
    <Janela titulo={orig ? 'Editar gasto' : 'Novo gasto'} onFechar={onFechar}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="g-valor">Valor total (R$)</label>
            <input id="g-valor" ref={valorRef} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => { tocado.current.valor = true; setValor(e.target.value) }} /></div>
          <div className="campo"><label className="label" htmlFor="g-data">Data da compra</label>
            <input id="g-data" type="date" className="input" value={data} onChange={(e) => { tocado.current.data = true; setData(e.target.value) }} /></div>
        </div>
        <div className="campo"><label className="label" htmlFor="g-desc">Onde / o quê</label>
          <input id="g-desc" className="input" placeholder="Ex.: Mercado" value={descricao} onChange={(e) => { tocado.current.descricao = true; setDescricao(e.target.value); aprender(e.target.value) }} /></div>
        <div className="campo">
          <label className="label" htmlFor="g-cat">Categoria</label>
          <div className="pills">
            {atalhos.map((c) => <button type="button" key={c.id} className={`pill${categoriaId === c.id ? ' on' : ''}`} onClick={() => { tocado.current.categoria = true; setCategoriaId(c.id) }}>{c.nome}</button>)}
          </div>
          <select id="g-cat" className="input" value={categoriaId} onChange={(e) => { tocado.current.categoria = true; setCategoriaId(e.target.value) }}>
            {GRUPOS.map((g) => (
              <optgroup key={g} label={g}>
                {categoriasLista.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        {ehAporte && comInvest && (
          <div className="campo"><label className="label" htmlFor="g-inv">Em qual investimento?</label>
            <select id="g-inv" className="input" value={investimentoId} onChange={(e) => setInvestimentoId(e.target.value)}>
              <option value="">Nenhum em especial</option>
              {estado.investimentos.map((i) => <option key={i.id} value={i.id}>{i.nome}</option>)}
            </select></div>
        )}
        {ehDivida && listaPend.length > 0 && (
          <div className="campo"><label className="label" htmlFor="g-pend">Qual dívida? (opcional)</label>
            <select id="g-pend" className="input" value={pendenciaId} onChange={(e) => escolherPendencia(e.target.value)}>
              <option value="">Nenhuma em especial</option>
              {listaPend.map((p) => <option key={p.id} value={p.id}>{p.pessoa}{p.descricao ? ` · ${p.descricao}` : ''} (falta {fmt(saldoDaPendencia(estado, p.id))})</option>)}
            </select></div>
        )}
        <div className="campo">
          <span className="label">Como pagou</span>
          <div className="pills" role="group" aria-label="Forma de pagamento">
            {opcoesPag.map((o) => <button type="button" key={o.id} className={`pill${pag === o.id ? ' on' : ''}`} onClick={() => setPag(o.id)}>{o.nome}</button>)}
          </div>
        </div>
        {cartao && (
          <div className="campo">
            <label className="label" htmlFor="g-parc">Parcelas</label>
            <select id="g-parc" className="input" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
              {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n === 1 ? 'À vista (1x)' : `${n}x${v > 0 ? ` de ${fmt(valorParcela(v, n, 0))}` : ''}`}</option>
              ))}
            </select>
            <div className="nota">
              {parcelas > 1
                ? <>Entra no <strong>{cartao.nome}</strong> em {parcelas} parcelas, de <strong>{nomeMes(primeiraFatura)}</strong> a <strong>{nomeMes(somaMes(primeiraFatura, parcelas - 1))}</strong>. Cada parcela conta nas despesas do mês da sua fatura, como <strong>{cat?.nome}</strong>.</>
                : <>Entra na fatura de <strong>{nomeMes(primeiraFatura)}</strong> do <strong>{cartao.nome}</strong> e conta nas despesas desse mês, como <strong>{cat?.nome}</strong>.</>}
            </div>
          </div>
        )}
        <input ref={arquivo} id="g-foto" type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => { const f = e.target.files?.[0] ?? null; setFoto(f); if (f) lerFoto(f) }} />
        {fotoAtual && !foto ? (
          <div className="linha foto-atual">
            <span className="sub"><Icone n="receipt" s={16} cor="var(--yel)" /> Comprovante anexado</span>
            <span style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn peq" onClick={() => setVerFoto(true)}>Ver</button>
              <button type="button" className="btn peq" onClick={() => arquivo.current?.click()}>Trocar</button>
              <button type="button" className="btn peq" onClick={() => setFotoAtual(undefined)}>Remover</button>
            </span>
          </div>
        ) : (
          <button type="button" className="btn foto" onClick={() => arquivo.current?.click()}>
            <Icone n="cam" /> {foto ? `Foto anexada: ${foto.name}` : 'Fotografar ou anexar o comprovante (preenche sozinho)'}
          </button>
        )}
        {leitura && (
          <div className={`leitura ${leitura.estado}`} role="status">
            <Icone n="leitura" s={18} />
            {leitura.estado === 'lendo'
              ? <span>Lendo o comprovante… {Math.round(leitura.progresso * 100)}%<span className="leitura-barra"><span style={{ width: `${Math.max(4, leitura.progresso * 100)}%` }} /></span></span>
              : <span>{leitura.msg}</span>}
          </div>
        )}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button type="submit" className="btn red" disabled={salvando || leitura?.estado === 'lendo'}>{salvando ? 'Salvando…' : orig ? 'Salvar alterações' : 'Salvar gasto'}</button>
      </form>
      {verFoto && fotoAtual && <VerFoto fotoId={fotoAtual} onFechar={() => setVerFoto(false)} />}
    </Janela>
  )
}
