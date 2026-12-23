import { GastoPorCategoria } from '../components/BlocosMes'
import { useMemo, useState } from 'react'
import { itensDoMes, porCategoria, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, type Grupo } from '../types'
import { fmt, hojeISO, mesDe, nomeMes } from '../util'
import { Icone } from '../components/ui'
import { EM_TESTE } from '../recursos'
import { orcamentoDoCiclo } from '../orcamentoCiclo'
import { nomeCiclo } from '../store'
import { BarrasMensais, COR_GRUPO, Rosca, fatiasDeRenda, type PontoMes } from '../components/graficos'

const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Resumo do ano: totais, mês a mês, para onde foi e de onde veio o dinheiro no ano inteiro. */
export function Resumo() {
  const { estado, mes, setMes, irPara } = useStore()
  const hoje = mesDe(hojeISO())
  const [ano, setAno] = useState(Number(hoje.slice(0, 4)))
  const meses = Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`)

  const dados = useMemo(() => meses.map((m) => {
    const itens = itensDoMes(estado, m)
    const rendas = rendasDoMes(estado, m)
    // Mês futuro só com assinaturas e parcelas previstas não conta como mês com lançamentos (senão a média cai)
    const soPrevisao = m > hoje && !rendas.length && !itens.some((x) => x.origem !== 'recorrente' && x.origem !== 'parcela')
    if (soPrevisao) return { mes: m, itens: [], rendas: [], renda: 0, despesa: 0 }
    return { mes: m, itens, rendas, renda: soma(rendas), despesa: soma(itens) }
  }), [estado, ano]) // eslint-disable-line react-hooks/exhaustive-deps

  const comDados = dados.filter((d) => d.renda > 0 || d.despesa > 0)
  const renda = soma(dados.map((d) => ({ valor: d.renda })))
  const despesas = soma(dados.map((d) => ({ valor: d.despesa })))
  const sobrou = Math.round((renda - despesas) * 100) / 100
  const mediaDesp = comDados.length ? despesas / comDados.length : 0

  // Despesas do ano por grupo e por categoria
  const cat = porCategoria(dados.flatMap((d) => d.itens))
  const grupoDe = Object.fromEntries(estado.categorias.map((c) => [c.id, c.grupo])) as Record<string, Grupo>
  const nomeCat = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const porGrupo = GRUPOS.map((g) => ({ g, valor: Object.entries(cat).filter(([k]) => (grupoDe[k] ?? 'Diversos') === g).reduce((s, [, v]) => s + v, 0) })).filter((x) => x.valor > 0)
  const fatias = porGrupo.map((x) => ({ id: x.g, nome: x.g, valor: x.valor, cor: COR_GRUPO[x.g] }))
  const topCats = Object.entries(cat).map(([id, v]) => ({ id, nome: nomeCat[id] ?? 'Sem categoria', grupo: grupoDe[id] ?? 'Diversos', valor: v })).sort((a, b) => b.valor - a.valor).slice(0, 10)
  const maiorCat = Math.max(1, ...topCats.map((c) => c.valor))

  // Renda do ano por tipo (mesmas cores da Visão geral)
  const fatiasRenda = fatiasDeRenda(estado, dados.flatMap((d) => d.rendas)).sort((a, b) => a.ordem - b.ordem)

  const historico: PontoMes[] = dados.map((d, i) => ({ mes: d.mes, rotulo: ABREV[i], renda: d.renda, despesa: d.despesa }))
  const abrirMes = (m: string) => { setMes(m); irPara('inicio') }

  return (
    <>
      <header className="topo">
        <div className="mesnav">
          <button className="icone-btn" aria-label="Ano anterior" onClick={() => setAno(ano - 1)}><Icone n="left" s={18} /></button>
          <div style={{ padding: '0 6px', minWidth: 150 }}><div className="sub">Resumo do ano</div><h1>{ano}</h1></div>
          <button className="icone-btn" aria-label="Próximo ano" onClick={() => setAno(ano + 1)}><Icone n="right" s={18} /></button>
        </div>
      </header>

      <div className="kpis k4">
        <div className="kpi" style={{ borderTopColor: '#00a888' }}><span className="label">Renda do ano</span><span className="v">{fmt(renda)}</span><span className="sub">{comDados.length} {comDados.length === 1 ? 'mês' : 'meses'} com lançamentos</span></div>
        <div className="kpi" style={{ borderTopColor: 'var(--red)' }}><span className="label">Despesas do ano</span><span className="v">{fmt(despesas)}</span><span className="sub">{renda ? `${Math.round((despesas / renda) * 100)}% da renda` : '—'}</span></div>
        <div className="kpi" style={{ borderTopColor: 'var(--yel)' }}><span className="label">Sobrou no ano</span><span className="v" style={{ color: sobrou >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(sobrou)}</span><span className="sub">{renda ? `${Math.round((sobrou / renda) * 100)}% da renda guardado` : '—'}</span></div>
        <div className="kpi"><span className="label">Média mensal de despesas</span><span className="v">{comDados.length ? fmt(mediaDesp) : '—'}</span><span className="sub">Considera só os meses com lançamentos</span></div>
      </div>

      {comDados.length === 0 ? (
        <section className="card"><p className="vazio">Nenhum lançamento em {ano}.</p></section>
      ) : (<>
        <section className="card">
          <div className="card-head"><h2>Mês a mês</h2><span className="sub">Clique num mês da tabela para abrir a Visão geral dele</span></div>
          <BarrasMensais dados={historico} atual={hoje} />
          <div className="tabela-wrap">
            <table style={{ minWidth: 560 }}>
              <thead><tr><th>Mês</th><th className="direita">Renda</th><th className="direita">Despesas</th><th className="direita">Sobrou</th><th className="direita">Gasto da renda</th></tr></thead>
              <tbody>
                {dados.filter((d) => d.renda > 0 || d.despesa > 0).map((d) => {
                  const s = d.renda - d.despesa
                  return (
                    <tr key={d.mes} className="clicavel" onClick={() => abrirMes(d.mes)}>
                      <td><button className="link" style={{ color: 'var(--txt)' }} onClick={(e) => { e.stopPropagation(); abrirMes(d.mes) }}>{nomeMes(d.mes)}</button></td>
                      <td className="direita">{fmt(d.renda)}</td>
                      <td className="direita">{fmt(d.despesa)}</td>
                      <td className={`direita forte ${s >= 0 ? 'amarelo' : 'vermelho'}`}>{fmt(s)}</td>
                      <td className="direita muted">{d.renda ? `${Math.round((d.despesa / d.renda) * 100)}%` : '—'}</td>
                    </tr>
                  )
                })}
                <tr className="total"><td>Total</td><td className="direita">{fmt(renda)}</td><td className="direita">{fmt(despesas)}</td><td className={`direita ${sobrou >= 0 ? 'amarelo' : 'vermelho'}`}>{fmt(sobrou)}</td><td className="direita">{renda ? `${Math.round((despesas / renda) * 100)}%` : '—'}</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <div className="cols alinhar">
          <section className="card col-2">
            <div className="card-head"><h2>Para onde foi o dinheiro no ano</h2><span className="sub">Cartão pelo mês da fatura</span></div>
            <div className="pizza">
              <Rosca fatias={fatias} total={despesas} rotulo="Gastos" />
              <table className="legenda-tab">
                <thead><tr><th>Grupo</th><th className="direita">Gasto</th><th className="direita">%</th></tr></thead>
                <tbody>
                  {[...porGrupo].sort((a, b) => b.valor - a.valor).map((x) => (
                    <tr key={x.g}><td><i className="ponto" style={{ background: COR_GRUPO[x.g] }} />{x.g}</td><td className="direita forte">{fmt(x.valor)}</td><td className="direita muted">{despesas ? Math.round((x.valor / despesas) * 100) : 0}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card col-1">
            <div className="card-head"><h2>Maiores gastos do ano</h2><span className="sub">Por categoria</span></div>
            <div className="cat-lista">
              {topCats.map((c) => (
                <div key={c.id} className="cat-linha resumo">
                  <span className="cat-nome"><i className="ponto" style={{ background: COR_GRUPO[c.grupo] }} />{c.nome}</span>
                  <div className="cat-barra"><div style={{ width: `${(c.valor / maiorCat) * 100}%`, background: COR_GRUPO[c.grupo] }} /></div>
                  <span className="direita forte">{fmt(c.valor)}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="cols alinhar">
          <section className="card col-2">
            <div className="card-head"><h2>De onde veio o dinheiro no ano</h2><span className="sub">O que entrou</span></div>
            <div className="pizza">
              <Rosca fatias={fatiasRenda} total={renda} rotulo="Entradas" />
              <table className="legenda-tab">
                <thead><tr><th>Entrada</th><th className="direita">Recebido</th><th className="direita">%</th></tr></thead>
                <tbody>
                  {[...fatiasRenda].sort((a, b) => b.valor - a.valor).map((f) => (
                    <tr key={f.id}><td title={f.detalhe}><i className="ponto" style={{ background: f.cor }} />{f.nome}{f.detalhe && <span className="sub detalhe-outras">{f.detalhe}</span>}</td><td className="direita forte">{fmt(f.valor)}</td><td className="direita muted">{renda ? Math.round((f.valor / renda) * 100) : 0}%</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <div className="col-1"><GastoPorCategoria mes={mes} /></div>
        </div>
        {EM_TESTE && <OrcamentoXAtual ciclo={mes} />}
      </>)}
    </>
  )
}

/** Orçamento × Atual × Diferença por categoria no ciclo que começa no mês aberto (como na planilha). 1.2, em teste. */
function OrcamentoXAtual({ ciclo }: { ciclo: string }) {
  const { estado } = useStore()
  const grupos = (orcamentoDoCiclo(estado, ciclo) ?? []).filter((g) => g.valor > 0)
  if (!grupos.length) return null
  const dif = (o: number, a: number) => <td className={`direita forte${a > o ? ' vermelho' : ''}`}>{a > o ? '−' : ''}{fmt(Math.abs(o - a))}</td>
  return (
    <section className="card">
      <div className="card-head"><h2>Orçamento × Atual · ciclo {nomeCiclo(estado, ciclo)}</h2><span className="sub">Diferença em vermelho = passou do orçamento</span></div>
      <div className="tabela-wrap">
        <table className="orc-x-atual">
          <thead><tr><th>Categoria</th><th className="direita">Orçamento</th><th className="direita">Atual</th><th className="direita">Diferença</th></tr></thead>
          <tbody>
            {grupos.map((g) => {
              const cats = g.cats.filter((c) => c.marcada)
              const gasto = cats.reduce((t, c) => t + c.gasto, 0)
              return [
                <tr key={g.g} className="linha-grupo"><td><i className="ponto" style={{ background: COR_GRUPO[g.g] }} />{g.g}</td><td className="direita forte">{fmt(g.valor)}</td><td className="direita forte">{fmt(gasto)}</td>{dif(g.valor, gasto)}</tr>,
                ...cats.map((c) => <tr key={c.id}><td style={{ paddingLeft: 28 }}>{c.nome}</td><td className="direita">{fmt(c.valor)}</td><td className="direita">{fmt(c.gasto)}</td>{dif(c.valor, c.gasto)}</tr>),
              ]
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
