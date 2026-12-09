import { useState } from 'react'
import { itensDoMes, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, NOME_PAGAMENTO } from '../types'
import { dataBR, fmt, nomeMes } from '../util'
import { Icone, Topo, VerFoto, confirmar } from '../components/ui'

export function Lancamentos() {
  const { estado, mes, atualizar, apagarFoto, abrirModal, irPara } = useStore()
  const [grupo, setGrupo] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const cartoes = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.nome]))
  const lanc = Object.fromEntries(estado.lancamentos.map((l) => [l.id, l]))
  const tipos = Object.fromEntries(estado.tiposEntrada.map((t) => [t.id, t.nome]))
  const itens = itensDoMes(estado, mes)
    .filter((x) => !grupo || (cats[x.categoriaId]?.grupo ?? 'Diversos') === grupo)
    .sort((a, b) => b.data.localeCompare(a.data))
  const rendas = rendasDoMes(estado, mes).sort((a, b) => b.data.localeCompare(a.data))

  async function apagarCompra(id: string) {
    const l = estado.lancamentos.find((x) => x.id === id)
    if (!l) return
    const n = l.parcelas ?? 1
    const msg = n > 1 ? `Apagar a compra "${l.descricao}" de ${fmt(l.valor)} em ${n}x? Todas as parcelas somem de todos os meses.` : `Apagar "${l.descricao}" de ${fmt(l.valor)}?`
    if (!(await confirmar(msg))) return
    if (l.fotoId) apagarFoto(l.fotoId)
    atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((x) => x.id !== id) }))
  }
  async function apagarRenda(id: string) {
    const r = estado.rendas.find((x) => x.id === id)
    if (!r || !(await confirmar(`Apagar a entrada "${r.descricao}" de ${fmt(r.valor)}?`))) return
    atualizar((s) => ({ ...s, rendas: s.rendas.filter((x) => x.id !== id) }))
  }

  return (
    <>
      <Topo sub="Lançamentos do mês">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /> Nova entrada</button>
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /> Novo gasto</button>
        </div>
      </Topo>
      <div className="cols">
        <section className="card" style={{ flex: '1 1 100%', minWidth: 0 }}>
          <div className="card-head">
            <h2>Despesas do mês · {fmt(soma(itens))}</h2>
            <label className="sr" htmlFor="f-grupo">Filtrar por grupo</label>
            <select id="f-grupo" className="input" style={{ width: 200, height: 38 }} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              <option value="">Todos os grupos</option>
              {GRUPOS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
          <p className="sub" style={{ margin: 0 }}>Compras no cartão aparecem no mês da fatura; compras parceladas aparecem uma parcela por mês.</p>
          <div className="tabela-wrap">
            <table style={{ minWidth: 620 }}>
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pagamento</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
              <tbody>
                {itens.length === 0 && <tr><td colSpan={7} className="vazio">Nenhuma despesa em {nomeMes(mes)}.</td></tr>}
                {itens.map((x) => {
                  const l = x.lancamentoId ? lanc[x.lancamentoId] : undefined
                  return (
                    <tr key={x.chave}>
                      <td>{x.origem === 'recorrente' ? 'Todo mês' : dataBR(x.data)}</td>
                      <td className="forte">{x.descricao}{x.parcelas && x.parcelas > 1 && <span className="tag" style={{ marginLeft: 8 }}>{x.parcela}/{x.parcelas}</span>}{x.origem === 'recorrente' && <span className="tag" style={{ marginLeft: 8 }}>recorrente</span>}</td>
                      <td className="muted">{cats[x.categoriaId]?.nome ?? 'Sem categoria'}</td>
                      <td>{x.cartaoId ? cartoes[x.cartaoId] ?? 'Cartão' : l ? NOME_PAGAMENTO[l.pagamento] : '—'}</td>
                      <td>{x.fotoId ? <button className="icone-btn mini" aria-label="Ver foto da nota" onClick={() => setFoto(x.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                      <td className="direita forte">{fmt(x.valor)}</td>
                      <td className="direita">
                        {x.lancamentoId
                          ? <button className="icone-btn mini" aria-label={`Apagar ${x.descricao}`} onClick={() => apagarCompra(x.lancamentoId!)}><Icone n="lixo" s={16} /></button>
                          : <button className="icone-btn mini" aria-label={`Editar recorrente ${x.descricao} em Ajustes`} onClick={() => irPara('ajustes')}><Icone n="editar" s={16} /></button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card" style={{ flex: '1 1 100%', minWidth: 0 }}>
          <div className="card-head"><h2>Entradas · {fmt(soma(rendas))}</h2><button className="link" onClick={() => abrirModal('entrada')}>+ Nova entrada</button></div>
          {rendas.length === 0 && <p className="vazio">Nenhuma entrada em {nomeMes(mes)}.</p>}
          {rendas.map((r) => (
            <div className="linha" key={r.id}>
              <div><div className="forte">{(r.tipoId && tipos[r.tipoId]) || r.descricao}</div><div className="sub">{dataBR(r.data)}{r.tipoId && tipos[r.tipoId] && r.descricao !== tipos[r.tipoId] ? ` · ${r.descricao}` : ''}</div></div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="forte">{fmt(r.valor)}</span>
                <button className="icone-btn mini" aria-label={`Apagar ${r.descricao}`} onClick={() => apagarRenda(r.id)}><Icone n="lixo" s={16} /></button>
              </div>
            </div>
          ))}
        </section>
      </div>
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
