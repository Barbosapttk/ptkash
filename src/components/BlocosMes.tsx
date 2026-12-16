import { useMemo } from 'react'
import { itensDoMes, mediaPorCategoria, porCategoria, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, type Grupo } from '../types'
import { fmt, nomeMes } from '../util'
import { COR_GRUPO, COR_RENDA, Rosca } from './graficos'

/** ▲/▼ em relação à média dos meses anteriores (vermelho quando gastou mais). */
export function Variacao({ atual, media, inverso }: { atual: number; media?: number; inverso?: boolean }) {
  if (!media) return <span className="muted">—</span>
  const pct = Math.round(((atual - media) / media) * 100)
  if (pct === 0) return <span className="muted">igual</span>
  const ruim = inverso ? pct < 0 : pct > 0
  return <span className={ruim ? 'vermelho' : 'verde'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%</span>
}

/** Gasto de cada categoria no mês, com a marca da média dos meses anteriores. */
export function GastoPorCategoria({ mes }: { mes: string }) {
  const { estado } = useStore()
  const itens = useMemo(() => itensDoMes(estado, mes), [estado, mes])
  const { media } = useMemo(() => mediaPorCategoria(estado, mes), [estado, mes])
  const cat = porCategoria(itens)
  const grupoDe = Object.fromEntries(estado.categorias.map((c) => [c.id, c.grupo])) as Record<string, Grupo>
  const nomeCat = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const categorias = Object.entries(cat).map(([id, v]) => ({ id, nome: nomeCat[id] ?? 'Sem categoria', grupo: grupoDe[id] ?? 'Diversos', valor: v, media: media[id] })).sort((a, b) => b.valor - a.valor)
  const maior = Math.max(1, ...categorias.map((c) => Math.max(c.valor, c.media ?? 0)))
  return (
    <section className="card">
      <div className="card-head"><h2>Gasto por categoria · {nomeMes(mes)}</h2><span className="sub"><i className="marca-media" /> média dos meses anteriores</span></div>
      {categorias.length === 0 && <p className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</p>}
      <div className="cat-lista">
        {categorias.map((c) => (
          <div key={c.id} className="cat-linha">
            <span className="cat-nome"><i className="ponto" style={{ background: COR_GRUPO[c.grupo] }} />{c.nome}</span>
            <div className="cat-barra">
              <div style={{ width: `${(c.valor / maior) * 100}%`, background: COR_GRUPO[c.grupo] }} />
              {c.media ? <i className="marca-media" style={{ left: `${(c.media / maior) * 100}%` }} title={`Média: ${fmt(c.media)}`} /> : null}
            </div>
            <span className="direita forte">{fmt(c.valor)}</span>
            <span className="direita"><Variacao atual={c.valor} media={c.media} /></span>
          </div>
        ))}
      </div>
    </section>
  )
}

/** Gasto do mês por grupo (rosca). Com `detalhado`, mostra as categorias de cada grupo. Sem média. */
export function ParaOndeFoi({ mes, detalhado, compacto, empilhado }: { mes: string; detalhado?: boolean; compacto?: boolean; empilhado?: boolean }) {
  const { estado } = useStore()
  const itens = useMemo(() => itensDoMes(estado, mes), [estado, mes])
  const total = soma(itens)
  const cat = porCategoria(itens)
  const catDe = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const grupos = GRUPOS.map((g) => {
    const cats = Object.entries(cat).filter(([id]) => (catDe[id]?.grupo ?? 'Diversos') === g)
      .map(([id, valor]) => ({ id, nome: catDe[id]?.nome ?? 'Sem categoria', valor })).sort((a, b) => b.valor - a.valor)
    return { g, valor: cats.reduce((t, c) => t + c.valor, 0), cats }
  }).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)
  const fatias = grupos.map((x) => ({ id: x.g, nome: x.g, valor: x.valor, cor: COR_GRUPO[x.g] }))
  const pct = (v: number) => (total ? `${Math.round((v / total) * 100)}%` : '0%')
  return (
    <section className={`card${compacto ? ' pizza-compacta' : ''}${empilhado ? ' pizza-empilhada' : ''}`}>
      <div className="card-head"><h2>Para onde foi o dinheiro · {nomeMes(mes)}</h2><span className="sub">Cartão pelo mês da fatura</span></div>
      <div className="pizza">
        <Rosca fatias={fatias} total={total} rotulo="Gastos" />
        <table className="legenda-tab">
          <thead><tr><th>{detalhado ? 'Grupo e categoria' : 'Grupo'}</th><th className="direita">Gasto</th><th className="direita">%</th></tr></thead>
          <tbody>
            {grupos.map((x) => [
              <tr key={x.g}>
                <td className="forte"><i className="ponto" style={{ background: COR_GRUPO[x.g] }} />{x.g}</td>
                <td className="direita forte">{fmt(x.valor)}</td>
                <td className="direita muted">{pct(x.valor)}</td>
              </tr>,
              ...(detalhado ? x.cats : []).map((c) => (
                <tr key={`${x.g}-${c.id}`} className="sub-linha">
                  <td className="muted">{c.nome}</td>
                  <td className="direita">{fmt(c.valor)}</td>
                  <td className="direita muted">{pct(c.valor)}</td>
                </tr>
              )),
            ])}
            {grupos.length === 0 && <tr><td colSpan={3} className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

/** Renda recebida no mês por tipo de entrada. Sem média. */
export function DeOndeVeio({ mes, compacto }: { mes: string; compacto?: boolean }) {
  const { estado } = useStore()
  const rendas = rendasDoMes(estado, mes)
  const renda = soma(rendas)
  // A cor segue o tipo, pela ordem em Ajustes; do 7º em diante vira "Outras"
  const tiposUsados = estado.tiposEntrada.filter((t) => estado.rendas.some((r) => r.tipoId === t.id))
  const ordemTipo = Object.fromEntries(tiposUsados.map((t, i) => [t.id, i]))
  const nomeTipo = Object.fromEntries(estado.tiposEntrada.map((t) => [t.id, t.nome]))
  const chave = (id?: string) => (id && ordemTipo[id] !== undefined && ordemTipo[id] < COR_RENDA.length ? id : 'outras')
  const porTipo: Record<string, number> = {}
  for (const r of rendas) porTipo[chave(r.tipoId)] = (porTipo[chave(r.tipoId)] ?? 0) + r.valor
  const fatias = Object.entries(porTipo).sort((a, b) => b[1] - a[1])
    .map(([id, valor]) => ({ id, nome: id === 'outras' ? 'Outras entradas' : nomeTipo[id], valor, cor: id === 'outras' ? '#8B9099' : COR_RENDA[ordemTipo[id]] }))
  return (
    <section className={`card${compacto ? ' pizza-compacta' : ''}`}>
      <div className="card-head"><h2>De onde veio o dinheiro · {nomeMes(mes)}</h2><span className="sub">O que já entrou</span></div>
      <div className="pizza">
        <Rosca fatias={fatias} total={renda} rotulo="Entradas" />
        <table className="legenda-tab">
          <thead><tr><th>Entrada</th><th className="direita">Recebido</th><th className="direita">%</th></tr></thead>
          <tbody>
            {fatias.map((f) => (
              <tr key={f.id}>
                <td><i className="ponto" style={{ background: f.cor }} />{f.nome}</td>
                <td className="direita forte">{fmt(f.valor)}</td>
                <td className="direita muted">{renda ? Math.round((f.valor / renda) * 100) : 0}%</td>
              </tr>
            ))}
            {fatias.length === 0 && <tr><td colSpan={3} className="vazio">Nenhuma entrada recebida em {nomeMes(mes)} ainda.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}
