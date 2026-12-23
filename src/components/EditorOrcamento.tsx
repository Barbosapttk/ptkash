import type { Orcamento } from '../types'
import { useStore } from '../store'
import { fmt } from '../util'
import { COR_GRUPO } from './graficos'
import { ajustarFaixa, gruposAtivos, montarOrcamento, normalizar, preCalculo } from '../orcamento'

/**
 * Faixas do orçamento. Uma por grupo, somando 100% da sobra; puxou uma, as outras se ajustam na proporção.
 * Embaixo de cada grupo, as categorias com caixa para marcar/desmarcar. Com `detalhado` (aba Orçamentos),
 * cada categoria também tem a sua faixa dentro do grupo e o gasto do ciclo até agora.
 */
export function EditorOrcamento({ ciclo, orc, sobra, onChange, detalhado }: { ciclo: string; orc: Orcamento; sobra: number; onChange: (o: Orcamento) => void; detalhado?: boolean }) {
  const { estado } = useStore()
  const grupos = montarOrcamento(estado, ciclo, orc, sobra)
  const ativos = gruposAtivos(estado, orc.desmarcadas)
  const pcts = normalizar(orc.grupos, ativos)

  function puxarGrupo(g: string, v: number) {
    onChange({ ...orc, grupos: ajustarFaixa(pcts, ativos, g, v) })
  }
  function marcar(id: string, marcada: boolean) {
    const desmarcadas = marcada ? orc.desmarcadas.filter((x) => x !== id) : [...orc.desmarcadas, id]
    const categorias = { ...(orc.categorias ?? {}) }
    delete categorias[id]
    // Grupo que ficou sem nenhuma categoria sai das faixas; grupo que voltou entra com a sugestão
    const novosAtivos = gruposAtivos(estado, desmarcadas)
    let gr = orc.grupos
    const voltou = novosAtivos.find((g) => !ativos.includes(g))
    if (voltou) gr = { ...gr, [voltou]: preCalculo(estado, ciclo, desmarcadas).grupos[voltou] ?? 0 }
    onChange({ ...orc, desmarcadas, categorias, grupos: normalizar(gr, novosAtivos) })
  }
  function puxarCategoria(g: (typeof grupos)[0], id: string, v: number) {
    const marcadas = g.cats.filter((c) => c.marcada).map((c) => c.id)
    const atual = Object.fromEntries(g.cats.filter((c) => c.marcada).map((c) => [c.id, c.pct]))
    onChange({ ...orc, categorias: { ...(orc.categorias ?? {}), ...ajustarFaixa(atual, marcadas, id, v) } })
  }
  function igualar(g: (typeof grupos)[0]) {
    const categorias = { ...(orc.categorias ?? {}) }
    for (const c of g.cats) delete categorias[c.id]
    onChange({ ...orc, categorias })
  }

  if (!grupos.length) return <p className="vazio">Cadastre categorias de Vida diária, Entretenimento ou Diversos em Ajustes para montar o orçamento.</p>

  return (
    <div className="orc-editor">
      {grupos.map((g) => {
        const ativo = ativos.includes(g.g)
        const temFaixaPropria = g.cats.some((c) => c.marcada && orc.categorias?.[c.id] !== undefined)
        return (
          <section key={g.g} className={`orc-grupo${ativo ? '' : ' inativo'}`} style={{ '--cor': COR_GRUPO[g.g] } as React.CSSProperties}>
            <div className="orc-grupo-cab">
              <span className="forte"><i className="ponto" style={{ background: COR_GRUPO[g.g] }} />{g.g}</span>
              <span className="orc-valor"><span className="forte">{fmt(g.valor)}</span><span className="sub">{Math.round(g.pct)}%</span></span>
            </div>
            <input type="range" className="orc-faixa" min={0} max={100} step={1} value={Math.round(g.pct)} disabled={!ativo || ativos.length < 2}
              aria-label={`Parte da sobra para ${g.g}`} aria-valuetext={`${Math.round(g.pct)}%, ${fmt(g.valor)}`}
              onChange={(ev) => puxarGrupo(g.g, Number(ev.target.value))} />
            {detalhado && ativo && <div className="orc-barra-gasto"><div style={{ width: `${Math.min(100, g.valor ? (g.gasto / g.valor) * 100 : 0)}%` }} className={g.gasto > g.valor ? 'passou' : ''} /></div>}
            {detalhado && ativo && <div className="sub">{fmt(g.gasto)} gastos no ciclo · {g.gasto > g.valor ? <span className="vermelho">passou {fmt(g.gasto - g.valor)}</span> : `restam ${fmt(g.valor - g.gasto)}`}</div>}

            <div className={detalhado ? 'orc-cats detalhe' : 'orc-cats'}>
              {g.cats.map((c) => (
                <div key={c.id} className={`orc-cat${c.marcada ? '' : ' fora'}`}>
                  <label className="orc-check">
                    <input type="checkbox" checked={c.marcada} onChange={(ev) => marcar(c.id, ev.target.checked)} />
                    <span>{c.nome}</span>
                  </label>
                  {c.marcada && detalhado && g.cats.filter((x) => x.marcada).length > 1 && (
                    <input type="range" className="orc-faixa mini" min={0} max={100} step={1} value={Math.round(c.pct)}
                      aria-label={`Parte de ${g.g} para ${c.nome}`} aria-valuetext={`${Math.round(c.pct)}%, ${fmt(c.valor)}`}
                      onChange={(ev) => puxarCategoria(g, c.id, Number(ev.target.value))} />
                  )}
                  <span className="orc-cat-valor">
                    {c.marcada ? <>
                      <span className="forte">{fmt(c.valor)}</span>
                      {detalhado && <span className={`sub${c.gasto > c.valor ? ' vermelho' : ''}`}>{fmt(c.gasto)} gastos</span>}
                    </> : <span className="sub">fora do ciclo</span>}
                  </span>
                </div>
              ))}
            </div>
            {detalhado && temFaixaPropria && <button type="button" className="link" onClick={() => igualar(g)}>Dividir igual de novo</button>}
          </section>
        )
      })}
    </div>
  )
}
