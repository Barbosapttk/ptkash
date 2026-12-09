import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore, valorParcela } from '../store'
import { GRUPOS, type Pagamento } from '../types'
import { comprimirFoto, fmt, hojeISO, mesDe, mesFatura, nomeMes, parseValor, somaMes, uid } from '../util'
import { Icone, Janela, toast } from './ui'

// Atalhos de categoria mais usados; o resto fica no seletor.
const ATALHOS = ['supermercado', 'comer-fora', 'academia', 'gasolina', 'mac']

/** Janela "Novo gasto". */
export function LancarGasto({ onFechar }: { onFechar: () => void }) {
  const { estado, atualizar, mes, salvarFoto, rascunho, setRascunho } = useStore()
  const [valor, setValor] = useState('')
  const [data, setData] = useState(() => (mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`))
  const [descricao, setDescricao] = useState('')
  const [categoriaId, setCategoriaId] = useState(estado.categorias.find((c) => c.id === 'supermercado')?.id ?? estado.categorias[0]?.id ?? '')
  const [pag, setPag] = useState<string>('pix') // 'pix' | 'debito' | 'dinheiro' | 'cartao:<id>'
  const [parcelas, setParcelas] = useState(1)
  const [foto, setFoto] = useState<File | null>(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const valorRef = useRef<HTMLInputElement>(null)

  useEffect(() => { valorRef.current?.focus() }, [])
  // Vindo de "Comprei" na tela de planos.
  useEffect(() => {
    if (!rascunho) return
    if (rascunho.valor) setValor(rascunho.valor)
    if (rascunho.descricao) setDescricao(rascunho.descricao)
    if (rascunho.categoriaId) setCategoriaId(rascunho.categoriaId)
    setRascunho(null)
  }, [rascunho, setRascunho])

  const cat = estado.categorias.find((c) => c.id === categoriaId)
  const cartaoId = pag.startsWith('cartao:') ? pag.slice(7) : undefined
  const cartao = estado.cartoes.find((c) => c.id === cartaoId)
  const opcoesPag = useMemo(() => [
    { id: 'pix', nome: 'Pix' }, { id: 'debito', nome: 'Débito' }, { id: 'dinheiro', nome: 'Dinheiro' },
    ...estado.cartoes.map((c) => ({ id: `cartao:${c.id}`, nome: c.nome })),
  ], [estado.cartoes])
  const atalhos = ATALHOS.map((id) => estado.categorias.find((c) => c.id === id)).filter((c) => !!c)
  const v = parseValor(valor)
  const primeiraFatura = cartao ? mesFatura(/^\d{4}-\d{2}-\d{2}$/.test(data) ? data : hojeISO(), cartao.diaFechamento) : ''

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!(v > 0)) { setErro('Digite um valor maior que zero, por exemplo 200,00.'); valorRef.current?.focus(); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data do gasto.'); return }
    if (!categoriaId) { setErro('Escolha uma categoria.'); return }
    setErro('')
    setSalvando(true)
    try {
      let fotoId: string | undefined
      if (foto) { fotoId = uid(); await salvarFoto(fotoId, await comprimirFoto(foto)) }
      const pagamento: Pagamento = cartaoId ? 'cartao' : (pag as Pagamento)
      atualizar((s) => ({
        ...s,
        lancamentos: [...s.lancamentos, { id: uid(), data, valor: v, descricao: descricao.trim() || cat?.nome || 'Gasto', categoriaId, pagamento, cartaoId, parcelas: cartaoId && parcelas > 1 ? parcelas : undefined, fotoId }],
      }))
      toast(cartaoId && parcelas > 1 ? `Compra de ${fmt(v)} em ${parcelas}x salva` : `Gasto de ${fmt(v)} salvo`)
      onFechar()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui salvar a foto.')
      setSalvando(false)
    }
  }

  return (
    <Janela titulo="Novo gasto" onFechar={onFechar}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="g-valor">Valor total (R$)</label>
            <input id="g-valor" ref={valorRef} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="g-data">Data da compra</label>
            <input id="g-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        <div className="campo"><label className="label" htmlFor="g-desc">Onde / o quê</label>
          <input id="g-desc" className="input" placeholder="Ex.: Mercado" value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
        <div className="campo">
          <label className="label" htmlFor="g-cat">Categoria</label>
          <div className="pills">
            {atalhos.map((c) => <button type="button" key={c.id} className={`pill${categoriaId === c.id ? ' on' : ''}`} onClick={() => setCategoriaId(c.id)}>{c.nome}</button>)}
          </div>
          <select id="g-cat" className="input" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            {GRUPOS.map((g) => (
              <optgroup key={g} label={g}>
                {estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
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
        <input ref={arquivo} id="g-foto" type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
        <button type="button" className="btn foto" onClick={() => arquivo.current?.click()}>
          <Icone n="cam" /> {foto ? `Foto anexada: ${foto.name}` : 'Anexar foto da nota'}
        </button>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button type="submit" className="btn red" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar gasto'}</button>
      </form>
    </Janela>
  )
}
