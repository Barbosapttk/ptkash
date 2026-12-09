import { useState } from 'react'
import { faturaDoMes, limiteUsado, parcelamentosAtivos, porCategoria, soma, useStore } from '../store'
import { dataBR, fmt, hojeISO, mesDe, nomeMes } from '../util'
import { Icone, Topo, VerFoto } from '../components/ui'

export function Cartoes() {
  const { estado, mes, irPara, abrirModal } = useStore()
  const [sel, setSel] = useState(estado.cartoes[0]?.id ?? '')
  const [foto, setFoto] = useState<string | null>(null)
  const cartao = estado.cartoes.find((c) => c.id === sel)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const hoje = mesDe(hojeISO())
  const itens = cartao ? faturaDoMes(estado, cartao.id, mes).sort((a, b) => b.data.localeCompare(a.data)) : []
  const cat = Object.entries(porCategoria(itens)).sort((a, b) => b[1] - a[1])
  const maior = Math.max(1, ...cat.map((x) => x[1]))
  const parcelamentos = cartao ? parcelamentosAtivos(estado, cartao.id, mes) : []
  const recorrentes = cartao ? estado.recorrentes.filter((r) => r.cartaoId === cartao.id && (!r.fim || r.fim >= mes)) : []

  return (
    <>
      <Topo sub="Cartões de crédito · fatura do mês">
        <button className="btn" onClick={() => irPara('ajustes')}><Icone n="ajustes" s={18} /> Configurar cartões</button>
      </Topo>
      <div className="tiles">
        {estado.cartoes.map((c) => {
          const total = soma(faturaDoMes(estado, c.id, mes))
          const usado = limiteUsado(estado, c.id, hoje)
          const pct = c.limite ? Math.min(100, (usado / c.limite) * 100) : 0
          return (
            <button key={c.id} className={`tile${sel === c.id ? ' on' : ''}`} style={{ background: c.cor }} onClick={() => setSel(c.id)} aria-pressed={sel === c.id}>
              <span className="linha" style={{ width: '100%' }}><span className="forte">{c.nome}</span><Icone n="card" s={22} /></span>
              <span>
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>Fatura de {nomeMes(mes)}</span>
                <span className="v" style={{ display: 'block' }}>{fmt(total)}</span>
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>Fecha dia {c.diaFechamento ?? '—'} · Vence dia {c.diaVencimento ?? '—'}</span>
              </span>
              {c.limite ? (
                <span className="limite">
                  <span className="limite-barra"><span style={{ width: `${pct}%` }} /></span>
                  <span className="linha" style={{ fontSize: 12 }}><span>Usado {fmt(usado)}</span><span className="forte">Disponível {fmt(Math.max(0, c.limite - usado))}</span></span>
                </span>
              ) : <span style={{ fontSize: 12, opacity: 0.85 }}>Limite não cadastrado</span>}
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
                  <div className="linha"><span>{cats[id] ?? 'Sem categoria'}</span><span className="forte">{fmt(v)}</span></div>
                  <div className="barra"><div className={i === 0 ? 'red' : ''} style={{ width: `${(v / maior) * 100}%` }} /></div>
                </div>
              ))}
            </section>
            <section className="card">
              <div className="card-head"><h2>Parcelamentos ativos</h2></div>
              {parcelamentos.length === 0 && <p className="vazio">Nenhuma compra parcelada em andamento.</p>}
              {parcelamentos.map((p) => (
                <div key={p.l.id} className="item-mini">
                  <div className="linha"><span className="forte">{p.l.descricao}</span><span className="tag">{Math.max(1, p.atual)}/{p.n}</span></div>
                  <div className="linha sub"><span>{p.n}x de {fmt(p.valorParcela)} · total {fmt(p.l.valor)}</span><span>até {nomeMes(p.ultimoMes)}</span></div>
                  <div className="barra"><div className="yel" style={{ width: `${(Math.max(0, p.atual - 1) / p.n) * 100}%` }} /></div>
                </div>
              ))}
            </section>
            <section className="card">
              <div className="card-head"><h2>Recorrentes no cartão</h2><button className="link" onClick={() => irPara('ajustes')}>Gerenciar</button></div>
              {recorrentes.length === 0 && <p className="vazio">Nenhuma assinatura ou compra fixa cadastrada. Cadastre em Ajustes → Cartões.</p>}
              {recorrentes.map((r) => (
                <div className="linha" key={r.id}><div><div className="forte">{r.descricao}</div><div className="sub">{cats[r.categoriaId] ?? ''} · desde {nomeMes(r.inicio)}</div></div><span className="forte">{fmt(r.valor)}/mês</span></div>
              ))}
            </section>
          </div>
          <section className="card col-2">
            <div className="card-head"><h2>Fatura de {nomeMes(mes)} · {fmt(soma(itens))}</h2><button className="link" onClick={() => abrirModal('gasto')}>+ Nova compra</button></div>
            <div className="tabela-wrap">
              <table style={{ minWidth: 520 }}>
                <thead><tr><th>Data</th><th>Onde</th><th>Categoria</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
                <tbody>
                  {itens.length === 0 && <tr><td colSpan={6} className="vazio">Nenhuma compra nesta fatura ainda.</td></tr>}
                  {itens.map((x) => (
                    <tr key={x.chave}>
                      <td>{x.origem === 'recorrente' ? 'Todo mês' : dataBR(x.data)}</td>
                      <td className="forte">{x.descricao}{x.parcelas && x.parcelas > 1 && <span className="tag" style={{ marginLeft: 8 }}>{x.parcela}/{x.parcelas}</span>}{x.origem === 'recorrente' && <span className="tag" style={{ marginLeft: 8 }}>recorrente</span>}</td>
                      <td className="muted">{cats[x.categoriaId]}</td>
                      <td>{x.fotoId ? <button className="icone-btn mini" aria-label="Ver foto da nota" onClick={() => setFoto(x.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                      <td className="direita forte">{fmt(x.valor)}</td>
                      <td className="direita">{x.lancamentoId ? <button className="icone-btn mini" aria-label={`Editar ${x.descricao}`} onClick={() => abrirModal(`gasto:${x.lancamentoId}`)}><Icone n="editar" s={16} /></button> : <button className="icone-btn mini" aria-label={`Editar recorrente ${x.descricao} em Ajustes`} onClick={() => irPara('ajustes')}><Icone n="editar" s={16} /></button>}</td>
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
