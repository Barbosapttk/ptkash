import { GastoPorCategoria } from '../components/BlocosMes'
import { useMemo, useState } from 'react'
import { itensDoMes, porCategoria, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, type Grupo } from '../types'
import { fmt, hojeISO, mesDe, nomeMes } from '../util'
import { Icone } from '../components/ui'
import { BarrasMensais, COR_GRUPO, COR_RENDA, Rosca, type PontoMes } from '../components/graficos'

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
  const tiposUsados = estado.tiposEntrada.filter((t) => estado.rendas.some((r) => r.tipoId === t.id))
  const ordem = Object.fromEntries(tiposUsados.map((t, i) => [t.id, i]))
  const chave = (id?: string) => (id && ordem[id] !== undefined && ordem[id] < COR_RENDA.length ? id : 'outras')
  const porTipo: Record<string, number> = {}
  for (const r of dados.flatMap((d) => d.rendas)) porTipo[chave(r.tipoId)] = (porTipo[chave(r.tipoId)] ?? 0) + r.valor
  const fatiasRenda = Object.entries(porTipo).sort((a, b) => (ordem[a[0]] ?? 99) - (ordem[b[0]] ?? 99))
    .map(([id, valor]) => ({ id, nome: id === 'outras' ? 'Outras entradas' : estado.tiposEntrada.find((t) => t.id === id)?.nome ?? '', valor, cor: id === 'outras' ? '#8B9099' : COR_RENDA[ordem[id]] }))

  const historico: PontoMes[] = dados.map((d, i) => ({ mes: d.mes, rotulo: ABREV[i], renda: d.renda, despesa: d.despesa }))
  const maisGastou = [...comDados].sort((a, b) => b.despesa - a.despesa)[0]
  const maisSobrou = [...comDados].sort((a, b) => (b.renda - b.despesa) - (a.renda - a.despesa))[0]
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
            <div className="card-head"><h2>Para onde foi o dinheiro no ano</h2></div>
            <div className="pizza">
              <Rosca fatias={fatias} total={despesas} rotulo="Despesas" />
              <table className="legenda-tab">
                <thead><tr><th>Grupo</th><th className="direita">Gasto</th><th className="direita">%</th><th className="direita">Por mês</th></tr></thead>
                <tbody>
                  {porGrupo.map((x) => (
                    <tr key={x.g}><td><i className="ponto" style={{ background: COR_GRUPO[x.g] }} />{x.g}</td><td className="direita forte">{fmt(x.valor)}</td><td className="direita muted">{despesas ? Math.round((x.valor / despesas) * 100) : 0}%</td><td className="direita muted">{fmt(x.valor / comDados.length)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card col-1">
            <div className="card-head"><h2>Destaques</h2></div>
            {maisGastou && <div className="destaque"><span className="sub">Mês que mais gastou</span><span className="forte">{nomeMes(maisGastou.mes)} · {fmt(maisGastou.despesa)}</span></div>}
            {maisSobrou && <div className="destaque"><span className="sub">Mês que mais sobrou</span><span className="forte">{nomeMes(maisSobrou.mes)} · {fmt(maisSobrou.renda - maisSobrou.despesa)}</span></div>}
            {topCats[0] && <div className="destaque"><span className="sub">Maior categoria</span><span className="forte">{topCats[0].nome} · {fmt(topCats[0].valor)}</span></div>}
          </section>
        </div>

        <div className="cols alinhar">
          <section className="card col-2">
            <div className="card-head"><h2>Maiores gastos do ano por categoria</h2></div>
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
          <section className="card col-1">
            <div className="card-head"><h2>De onde veio o dinheiro no ano</h2></div>
            <Rosca fatias={fatiasRenda} total={renda} rotulo="Renda" />
            {fatiasRenda.map((f) => (
              <div className="linha" key={f.id}><span><i className="ponto" style={{ background: f.cor }} />{f.nome}</span><span className="forte">{fmt(f.valor)} <span className="muted">· {renda ? Math.round((f.valor / renda) * 100) : 0}%</span></span></div>
            ))}
          </section>
        </div>
        <GastoPorCategoria mes={mes} />
      </>)}
    </>
  )
}
