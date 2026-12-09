import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { GRUPOS, type Pagamento } from '../types'
import { comprimirFoto, hojeISO, mesDe, mesFatura, nomeMes, parseValor, uid } from '../util'
import { Icone, toast } from './ui'

// Atalhos de categoria mais usados; o resto fica no seletor.
const ATALHOS = ['supermercado', 'comer-fora', 'academia', 'gasolina', 'mac']

export function LancarGasto() {
  const { estado, atualizar, mes, setMes, salvarFoto, rascunho, setRascunho } = useStore()
  const [valor, setValor] = useState('')
  const [data, setData] = useState(() => (mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`))
  const [descricao, setDescricao] = useState('')
  const [categoriaId, setCategoriaId] = useState('supermercado')
  const [pag, setPag] = useState<string>('pix') // 'pix' | 'debito' | 'dinheiro' | 'cartao:<id>'
  const [foto, setFoto] = useState<File | null>(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)
  const valorRef = useRef<HTMLInputElement>(null)

  // Ao trocar de mês, a data sugerida acompanha.
  useEffect(() => { setData((d) => (mesDe(d) === mes ? d : mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`)) }, [mes])
  // Vindo de "Comprei" na tela de planos.
  useEffect(() => {
    if (!rascunho) return
    if (rascunho.valor) setValor(rascunho.valor)
    if (rascunho.descricao) setDescricao(rascunho.descricao)
    if (rascunho.categoriaId) setCategoriaId(rascunho.categoriaId)
    setRascunho(null)
    valorRef.current?.focus()
  }, [rascunho, setRascunho])

  const cat = estado.categorias.find((c) => c.id === categoriaId)
  const cartaoId = pag.startsWith('cartao:') ? pag.slice(7) : undefined
  const cartao = estado.cartoes.find((c) => c.id === cartaoId)
  const opcoesPag = useMemo(() => [
    { id: 'pix', nome: 'Pix' }, { id: 'debito', nome: 'Débito' }, { id: 'dinheiro', nome: 'Dinheiro' },
    ...estado.cartoes.map((c) => ({ id: `cartao:${c.id}`, nome: c.nome })),
  ], [estado.cartoes])

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite um valor maior que zero, por exemplo 200,00.'); valorRef.current?.focus(); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data do gasto.'); return }
    setErro('')
    setSalvando(true)
    try {
      let fotoId: string | undefined
      if (foto) {
        fotoId = uid()
        await salvarFoto(fotoId, await comprimirFoto(foto))
      }
      const pagamento: Pagamento = cartaoId ? 'cartao' : (pag as Pagamento)
      atualizar((s) => ({
        ...s,
        lancamentos: [...s.lancamentos, { id: uid(), data, valor: v, descricao: descricao.trim() || cat?.nome || 'Gasto', categoriaId, pagamento, cartaoId, fotoId }],
      }))
      toast(`Gasto de ${v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} salvo`)
      if (mesDe(data) !== mes) setMes(mesDe(data))
      setValor(''); setDescricao(''); setFoto(null)
      if (arquivo.current) arquivo.current.value = ''
      valorRef.current?.focus()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Não consegui salvar a foto.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <form className="card topo-red" aria-label="Lançar gasto" onSubmit={salvar}>
      <h2>Lançar gasto</h2>
      <div className="grid2">
        <div className="campo"><label className="label" htmlFor="g-valor">Valor (R$)</label>
          <input id="g-valor" ref={valorRef} className="input" style={{ fontWeight: 700 }} inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        <div className="campo"><label className="label" htmlFor="g-data">Data</label>
          <input id="g-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
      </div>
      <div className="campo"><label className="label" htmlFor="g-desc">Onde / o quê</label>
        <input id="g-desc" className="input" placeholder="Ex.: Mercado" value={descricao} onChange={(e) => setDescricao(e.target.value)} /></div>
      <div className="campo">
        <label className="label" htmlFor="g-cat">Categoria</label>
        <div className="pills">
          {ATALHOS.map((id) => estado.categorias.find((c) => c.id === id)).filter(Boolean).map((c) => (
            <button type="button" key={c!.id} className={`pill${categoriaId === c!.id ? ' on' : ''}`} onClick={() => setCategoriaId(c!.id)}>{c!.nome}</button>
          ))}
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
        {cartao ? (
          <div className="nota">Entra na fatura do <strong>{cartao.nome}</strong> de <strong>{nomeMes(mesFatura(data || hojeISO(), cartao.diaFechamento))}</strong> e fica marcado como <strong>{cat?.nome}</strong>.</div>
        ) : (
          <div className="sub">Sai direto do saldo do mês, em <strong style={{ color: 'var(--txt)' }}>{cat?.nome}</strong>.</div>
        )}
      </div>
      <input ref={arquivo} id="g-foto" type="file" accept="image/*" capture="environment" className="sr" onChange={(e) => setFoto(e.target.files?.[0] ?? null)} />
      <button type="button" className="btn foto" onClick={() => arquivo.current?.click()}>
        <Icone n="cam" /> {foto ? `Foto anexada: ${foto.name}` : 'Anexar foto da nota'}
      </button>
      {erro && <div className="erro" role="alert">{erro}</div>}
      <button type="submit" className="btn red" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar gasto'}</button>
    </form>
  )
}
