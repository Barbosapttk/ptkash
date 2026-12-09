import { useState } from 'react'
import { faturaDoMes, soma, useStore } from '../store'
import { dataBR, fmt, nomeMes } from '../util'
import { Icone, Topo, VerFoto } from '../components/ui'

export function Cartoes() {
  const { estado, mes, atualizar } = useStore()
  const [sel, setSel] = useState(estado.cartoes[0]?.id ?? '')
  const [foto, setFoto] = useState<string | null>(null)
  const cartao = estado.cartoes.find((c) => c.id === sel)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const compras = cartao ? faturaDoMes(estado, cartao.id, mes).sort((a, b) => b.data.localeCompare(a.data)) : []
  const porCat: Record<string, number> = {}
  for (const l of compras) porCat[l.categoriaId] = (porCat[l.categoriaId] ?? 0) + l.valor
  const cat = Object.entries(porCat).sort((a, b) => b[1] - a[1])
  const maior = Math.max(1, ...cat.map((x) => x[1]))

  function mudarDia(campo: 'diaFechamento' | 'diaVencimento', texto: string) {
    const n = Number(texto)
    const v = texto === '' ? undefined : n >= 1 && n <= 31 ? Math.floor(n) : null
    if (v === null || !cartao) return
    atualizar((s) => ({ ...s, cartoes: s.cartoes.map((c) => (c.id === cartao.id ? { ...c, [campo]: v } : c)) }))
  }

  return (
    <>
      <Topo sub="Cartões de crédito · fatura do mês" />
      <div className="tiles">
        {estado.cartoes.map((c) => {
          const total = soma(faturaDoMes(estado, c.id, mes))
          return (
            <button key={c.id} className={`tile${sel === c.id ? ' on' : ''}`} style={{ background: c.cor }} onClick={() => setSel(c.id)} aria-pressed={sel === c.id}>
              <span className="linha" style={{ width: '100%' }}><span className="forte">{c.nome}</span><Icone n="card" s={22} /></span>
              <span>
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>Fatura de {nomeMes(mes)}</span>
                <span className="v" style={{ display: 'block' }}>{fmt(total)}</span>
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>
                  Fecha dia {c.diaFechamento ?? '—'} · Vence dia {c.diaVencimento ?? '—'}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      {cartao && (
        <div className="cols">
          <div className="col-1">
            <section className="card">
              <h2>Onde o cartão foi usado</h2>
              {cat.length === 0 && <p className="vazio">Nenhuma compra nesta fatura.</p>}
              {cat.map(([id, v], i) => (
                <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="linha"><span>{cats[id] ?? id}</span><span className="forte">{fmt(v)}</span></div>
                  <div className="barra"><div className={i === 0 ? 'red' : ''} style={{ width: `${(v / maior) * 100}%` }} /></div>
                </div>
              ))}
              <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Cada compra conta nas despesas do mês em que foi feita, na categoria dela. Pagar a fatura não soma de novo.</p>
            </section>
            <section className="card">
              <h2>Datas do {cartao.nome}</h2>
              <div className="grid2">
                <div className="campo"><label className="label" htmlFor="c-fecha">Dia que fecha</label>
                  <input id="c-fecha" key={`f-${cartao.id}`} type="number" min={1} max={31} className="input" placeholder="—" defaultValue={cartao.diaFechamento ?? ''} onBlur={(e) => mudarDia('diaFechamento', e.target.value)} /></div>
                <div className="campo"><label className="label" htmlFor="c-vence">Dia que vence</label>
                  <input id="c-vence" key={`v-${cartao.id}`} type="number" min={1} max={31} className="input" placeholder="—" defaultValue={cartao.diaVencimento ?? ''} onBlur={(e) => mudarDia('diaVencimento', e.target.value)} /></div>
              </div>
              <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Com o dia de fechamento, compras feitas depois dele vão para a fatura do mês seguinte.</p>
            </section>
          </div>
          <section className="card col-2">
            <h2>Compras da fatura · {fmt(soma(compras))}</h2>
            <div className="tabela-wrap">
              <table style={{ minWidth: 520 }}>
                <thead><tr><th>Data</th><th>Onde</th><th>Categoria</th><th>Nota</th><th className="direita">Valor</th></tr></thead>
                <tbody>
                  {compras.length === 0 && <tr><td colSpan={5} className="vazio">Nenhuma compra nesta fatura ainda. Lance um gasto escolhendo “{cartao.nome}”.</td></tr>}
                  {compras.map((l) => (
                    <tr key={l.id}>
                      <td>{dataBR(l.data)}</td>
                      <td className="forte">{l.descricao}</td>
                      <td className="muted">{cats[l.categoriaId]}</td>
                      <td>{l.fotoId ? <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label="Ver foto da nota" onClick={() => setFoto(l.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                      <td className="direita forte">{fmt(l.valor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
