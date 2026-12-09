import { useMemo } from 'react'
import { entradasPrevistas, faturaDoMes, itensDoMes, mediaPorCategoria, porCategoria, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, type Grupo } from '../types'
import { fmt, mesDe, nomeMes, somaMes } from '../util'
import { Icone, Topo } from '../components/ui'
import { BarrasMensais, COR_GRUPO, Rosca, type PontoMes } from '../components/graficos'

const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function Variacao({ atual, media }: { atual: number; media?: number }) {
  if (!media) return <span className="muted">—</span>
  const pct = Math.round(((atual - media) / media) * 100)
  if (pct === 0) return <span className="muted">igual</span>
  return <span className={pct > 0 ? 'vermelho' : 'verde'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%</span>
}

export function Inicio() {
  const { estado, mes, irPara, abrirModal } = useStore()
  const itens = useMemo(() => itensDoMes(estado, mes), [estado, mes])
  const rendas = rendasDoMes(estado, mes)
  const renda = soma(rendas)
  const despesas = soma(itens)
  const sobrou = Math.round((renda - despesas) * 100) / 100
  const previstas = entradasPrevistas(estado, mes)
  const aReceber = soma(previstas.map((t) => ({ valor: t.valorPrevisto ?? 0 })))
  const { media, meses } = useMemo(() => mediaPorCategoria(estado, mes), [estado, mes])
  const mediaTotal = Object.values(media).reduce((s, v) => s + v, 0)

  const cat = porCategoria(itens)
  const grupoDe = Object.fromEntries(estado.categorias.map((c) => [c.id, c.grupo])) as Record<string, Grupo>
  const nomeCat = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const porGrupo = GRUPOS.map((g) => {
    const ids = Object.keys(cat).filter((k) => (grupoDe[k] ?? 'Diversos') === g)
    const idsMedia = Object.keys(media).filter((k) => (grupoDe[k] ?? 'Diversos') === g)
    return { g, valor: ids.reduce((s, k) => s + cat[k], 0), media: idsMedia.reduce((s, k) => s + media[k], 0) }
  })
  const fatias = porGrupo.filter((x) => x.valor > 0).map((x) => ({ id: x.g, nome: x.g, valor: x.valor, cor: COR_GRUPO[x.g] }))

  const categorias = Object.entries(cat).map(([id, v]) => ({ id, nome: nomeCat[id] ?? 'Sem categoria', grupo: grupoDe[id] ?? 'Diversos', valor: v, media: media[id] })).sort((a, b) => b.valor - a.valor)
  const maiorCat = Math.max(1, ...categorias.map((c) => Math.max(c.valor, c.media ?? 0)))

  const historico: PontoMes[] = Array.from({ length: 6 }, (_, i) => somaMes(mes, i - 5)).map((m) => ({
    mes: m, rotulo: `${ABREV[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`, renda: soma(rendasDoMes(estado, m)), despesa: soma(itensDoMes(estado, m)),
  }))

  const contas = estado.contas.map((c) => {
    const pago = c.tipo === 'fatura' ? c.faturasPagas.includes(mes) : estado.lancamentos.some((l) => l.contaId === c.id && mesDe(l.data) === mes)
    const valor = c.tipo === 'fatura' ? soma(faturaDoMes(estado, c.cartaoId!, mes)) : c.valor
    return { c, pago, valor }
  }).filter((x) => !x.pago && x.valor > 0).sort((a, b) => (a.c.diaVencimento ?? 99) - (b.c.diaVencimento ?? 99))

  return (
    <>
      <Topo sub="Visão geral do mês">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /> Nova entrada</button>
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /> Novo gasto</button>
        </div>
      </Topo>

      <div className="kpis">
        <div className="kpi" style={{ borderTopColor: '#00a888' }}>
          <span className="label">Renda recebida</span>
          <span className="v">{fmt(renda)}</span>
          <span className="sub">{aReceber > 0 ? <>+ {fmt(aReceber)} previsto a receber</> : `${rendas.length} entradas no mês`}</span>
        </div>
        <div className="kpi" style={{ borderTopColor: 'var(--red)' }}>
          <span className="label">Despesas</span>
          <span className="v">{fmt(despesas)}</span>
          <span className="sub">{renda ? `${Math.round((despesas / renda) * 100)}% da renda` : `${itens.length} lançamentos`}</span>
        </div>
        <div className="kpi" style={{ borderTopColor: 'var(--yel)' }}>
          <span className="label">Sobrou no mês</span>
          <span className="v" style={{ color: sobrou >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(sobrou)}</span>
          <span className="sub">Renda − despesas</span>
        </div>
        <div className="kpi">
          <span className="label">Média de despesas</span>
          <span className="v">{meses.length ? fmt(mediaTotal) : '—'}</span>
          <span className="sub">{meses.length ? <>Este mês: <Variacao atual={despesas} media={mediaTotal} /> · base: {meses.length} {meses.length === 1 ? 'mês' : 'meses'}</> : 'Aparece quando houver meses anteriores'}</span>
        </div>
      </div>

      <div className="cols">
        <section className="card col-2">
          <div className="card-head"><h2>Para onde foi o dinheiro</h2><span className="sub">Grupo · gasto no mês · média · variação</span></div>
          <div className="pizza">
            <Rosca fatias={fatias} total={despesas} rotulo="Despesas" />
            <table className="legenda-tab">
              <thead><tr><th>Grupo</th><th className="direita">{nomeMes(mes).split(' ')[0]}</th><th className="direita">%</th><th className="direita">Média</th><th className="direita">vs média</th></tr></thead>
              <tbody>
                {porGrupo.filter((x) => x.valor > 0 || x.media > 0).map((x) => (
                  <tr key={x.g}>
                    <td><i className="ponto" style={{ background: COR_GRUPO[x.g] }} />{x.g}</td>
                    <td className="direita forte">{fmt(x.valor)}</td>
                    <td className="direita muted">{despesas ? Math.round((x.valor / despesas) * 100) : 0}%</td>
                    <td className="direita muted">{x.media ? fmt(x.media) : '—'}</td>
                    <td className="direita"><Variacao atual={x.valor} media={x.media} /></td>
                  </tr>
                ))}
                {fatias.length === 0 && <tr><td colSpan={5} className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card col-1">
          <div className="card-head"><h2>Últimos 6 meses</h2></div>
          <BarrasMensais dados={historico} atual={mes} />
        </section>
      </div>

      <div className="cols">
        <section className="card col-2">
          <div className="card-head"><h2>Gasto por categoria</h2><span className="sub"><i className="marca-media" /> média dos meses anteriores</span></div>
          {categorias.length === 0 && <p className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</p>}
          <div className="cat-lista">
            {categorias.map((c) => (
              <div key={c.id} className="cat-linha">
                <span className="cat-nome"><i className="ponto" style={{ background: COR_GRUPO[c.grupo] }} />{c.nome}</span>
                <div className="cat-barra">
                  <div style={{ width: `${(c.valor / maiorCat) * 100}%`, background: COR_GRUPO[c.grupo] }} />
                  {c.media ? <i className="marca-media" style={{ left: `${(c.media / maiorCat) * 100}%` }} title={`Média: ${fmt(c.media)}`} /> : null}
                </div>
                <span className="direita forte">{fmt(c.valor)}</span>
                <span className="direita"><Variacao atual={c.valor} media={c.media} /></span>
              </div>
            ))}
          </div>
        </section>
        <div className="col-1">
          <section className="card">
            <div className="card-head"><h2>Entradas previstas</h2><button className="link" onClick={() => irPara('ajustes')}>Configurar</button></div>
            {previstas.length === 0 && <p className="vazio">Todas as entradas fixas de {nomeMes(mes)} já foram recebidas.</p>}
            {previstas.map((t) => (
              <div className="linha" key={t.id}>
                <div><div className="forte">{t.nome}</div><div className="sub">{t.dia ? `Costuma cair dia ${t.dia}` : 'Entrada fixa'}{t.valorPrevisto ? ` · ${fmt(t.valorPrevisto)}` : ''}</div></div>
                <button className="btn peq" onClick={() => abrirModal(`entrada:${t.id}`)}><Icone n="check" s={14} w={2.6} /> Recebi</button>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head"><h2>Contas a pagar</h2><button className="link" onClick={() => irPara('contas')}>Ver todas</button></div>
            {contas.length === 0 && <p className="vazio">Tudo pago em {nomeMes(mes)}.</p>}
            {contas.slice(0, 5).map(({ c, valor }) => (
              <div className="linha" key={c.id}>
                <div><div className="forte">{c.nome}</div><div className="sub amarelo">{c.diaVencimento ? `Vence dia ${c.diaVencimento}` : 'Vencimento a definir'}</div></div>
                <span className="forte">{fmt(valor)}</span>
              </div>
            ))}
          </section>
        </div>
      </div>
    </>
  )
}
