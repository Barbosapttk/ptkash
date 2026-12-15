import { CartaoConferencia } from '../components/ConferenciaSemanal'
import { useMemo } from 'react'
import { contasDoMes, nomeCiclo, pagarConta, previsoesDoCiclo, itensDoMes, mediaPorCategoria, porCategoria, rendasDoMes, soma, useStore, situacaoCartao } from '../store'
import { GRUPOS, type Grupo } from '../types'
import { fmt, nomeMes, somaMes } from '../util'
import { Icone, Topo, toast } from '../components/ui'
import { Avisos } from '../components/Avisos'
import { Planejamento } from '../components/PlanejarCiclo'
import { BarrasMensais, COR_GRUPO, COR_RENDA, Rosca, type PontoMes } from '../components/graficos'

const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function Variacao({ atual, media }: { atual: number; media?: number }) {
  if (!media) return <span className="muted">—</span>
  const pct = Math.round(((atual - media) / media) * 100)
  if (pct === 0) return <span className="muted">igual</span>
  return <span className={pct > 0 ? 'vermelho' : 'verde'}>{pct > 0 ? '▲' : '▼'} {Math.abs(pct)}%</span>
}

export function Inicio() {
  const { estado, mes, irPara, abrirModal, atualizar } = useStore()
  const itens = useMemo(() => itensDoMes(estado, mes), [estado, mes])
  const rendas = rendasDoMes(estado, mes)
  const renda = soma(rendas)
  const despesas = soma(itens)
  const sobrou = Math.round((renda - despesas) * 100) / 100
  // Entradas previstas: do ciclo que começa neste mês (com dia 1, é o próprio mês)
  const previstas = previsoesDoCiclo(estado, mes)
  const aReceber = previstas.reduce((s, p) => s + p.falta, 0)
  const comCiclo = (estado.diaCiclo ?? 1) !== 1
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

  // Renda por tipo de entrada (a cor segue o tipo, pela ordem em Ajustes; do 7º em diante vira "Outras")
  const tiposUsados = estado.tiposEntrada.filter((t) => estado.rendas.some((r) => r.tipoId === t.id))
  const ordemTipo = Object.fromEntries(tiposUsados.map((t, i) => [t.id, i]))
  const nomeTipo = Object.fromEntries(estado.tiposEntrada.map((t) => [t.id, t.nome]))
  const chaveTipo = (id?: string) => (id && ordemTipo[id] !== undefined && ordemTipo[id] < COR_RENDA.length ? id : 'outras')
  const porTipo: Record<string, number> = {}
  for (const r of rendas) porTipo[chaveTipo(r.tipoId)] = (porTipo[chaveTipo(r.tipoId)] ?? 0) + r.valor
  const fatiasRenda = Object.entries(porTipo).sort((a, b) => (ordemTipo[a[0]] ?? 99) - (ordemTipo[b[0]] ?? 99))
    .map(([id, valor]) => ({ id, nome: id === 'outras' ? 'Outras entradas' : nomeTipo[id], valor, cor: id === 'outras' ? '#8B9099' : COR_RENDA[ordemTipo[id]] }))
  const mesesRenda = meses
  const mediaRenda: Record<string, number> = {}
  for (const m of mesesRenda) for (const r of rendasDoMes(estado, m)) mediaRenda[chaveTipo(r.tipoId)] = (mediaRenda[chaveTipo(r.tipoId)] ?? 0) + r.valor / mesesRenda.length

  const historico: PontoMes[] = Array.from({ length: 6 }, (_, i) => somaMes(mes, i - 5)).map((m) => ({
    mes: m, rotulo: `${ABREV[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`, renda: soma(rendasDoMes(estado, m)), despesa: soma(itensDoMes(estado, m)),
  }))

  const contas = contasDoMes(estado, mes).filter((x) => !x.pago && x.valor > 0)
  // Faturas abertas dos cartões hoje (as compras ainda estão entrando)
  const abertaCartoes = Math.round(estado.cartoes.reduce((t, k) => { const a = situacaoCartao(estado, k.id).aberta; return contas.some((x) => x.conta.cartaoId === k.id && x.mesRef === a.mesRef) ? t : t + a.valor }, 0) * 100) / 100

  return (
    <>
      <Topo sub="Visão geral do mês">
        <div className="acoes-pagina" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /> Nova entrada</button>
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /> Novo gasto</button>
        </div>
      </Topo>

      <Avisos />
      <Planejamento />
      <CartaoConferencia />

      <div className="kpis k4">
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

      <div className="cols alinhar">
        <section className="card col-2">
          <div className="card-head"><h2>Para onde foi o dinheiro</h2><span className="sub">Comparado com a média dos meses anteriores</span></div>
          <div className="pizza">
            <Rosca fatias={fatias} total={despesas} rotulo="Despesas" />
            <table className="legenda-tab">
              <thead><tr><th>Grupo</th><th className="direita">Gasto</th><th className="direita">%</th><th className="direita">vs média</th></tr></thead>
              <tbody>
                {porGrupo.filter((x) => x.valor > 0).map((x) => (
                  <tr key={x.g}>
                    <td><i className="ponto" style={{ background: COR_GRUPO[x.g] }} />{x.g}</td>
                    <td className="direita forte">{fmt(x.valor)}</td>
                    <td className="direita muted">{despesas ? Math.round((x.valor / despesas) * 100) : 0}%</td>
                    <td className="direita" title={x.media ? `Média: ${fmt(x.media)}` : 'Sem meses anteriores'}><Variacao atual={x.valor} media={x.media} /></td>
                  </tr>
                ))}
                {fatias.length === 0 && <tr><td colSpan={4} className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card col-1">
          <div className="card-head"><h2>Contas a pagar</h2><button className="link" onClick={() => irPara('contas')}>Ver todas</button></div>
          {contas.length === 0 && <p className="vazio">Tudo pago em {nomeMes(mes)}.</p>}
          {contas.slice(0, 6).map((x) => (
            <div className="linha conta-linha" key={x.chave}>
              <div><div className="forte">{x.fechadaAnterior ? `${x.conta.nome} (${nomeMes(x.mesRef).split(' ')[0].toLowerCase()})` : x.conta.nome}</div><div className="sub amarelo">{x.fechadaAnterior ? 'Fatura fechada, ainda não paga' : x.vence ? `Vence dia ${Number(x.vence.slice(8))}` : 'Vencimento a definir'}</div></div>
              <span className="conta-dir"><span className="forte">{fmt(x.valor)}</span>
                <button className="btn peq" title={x.conta.tipo === 'fatura' ? 'Marcar a fatura como paga' : 'Marcar como paga e lançar o gasto'} onClick={() => { atualizar((s) => pagarConta(s, x)); toast(`${x.conta.nome} paga`) }}><Icone n="check" s={14} w={2.8} /> Paguei</button></span>
            </div>
          ))}
          {contas.length > 6 && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={() => irPara('contas')}>+ {contas.length - 6} contas</button>}
          {abertaCartoes > 0 && <button className="link sub" style={{ alignSelf: 'flex-start', textAlign: 'left' }} onClick={() => irPara('cartoes')}>Fatura aberta dos cartões: {fmt(abertaCartoes)} (ainda recebendo compras)</button>}
        </section>
      </div>

      <section className="card">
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

      <div className="cols alinhar">
        <section className="card col-2">
          <div className="card-head"><h2>De onde veio o dinheiro</h2><span className="sub">Comparado com a média dos meses anteriores</span></div>
          <div className="pizza">
            <Rosca fatias={fatiasRenda} total={renda} rotulo="Renda" />
            <table className="legenda-tab">
              <thead><tr><th>Entrada</th><th className="direita">Recebido</th><th className="direita">%</th><th className="direita">vs média</th></tr></thead>
              <tbody>
                {fatiasRenda.map((f) => (
                  <tr key={f.id}>
                    <td><i className="ponto" style={{ background: f.cor }} />{f.nome}</td>
                    <td className="direita forte">{fmt(f.valor)}</td>
                    <td className="direita muted">{renda ? Math.round((f.valor / renda) * 100) : 0}%</td>
                    <td className="direita" title={mediaRenda[f.id] ? `Média: ${fmt(mediaRenda[f.id])}` : 'Sem meses anteriores'}><Variacao atual={f.valor} media={mediaRenda[f.id]} /></td>
                  </tr>
                ))}
                {fatiasRenda.length === 0 && <tr><td colSpan={4} className="vazio">Nenhuma entrada recebida em {nomeMes(mes)} ainda.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
        <section className="card col-1">
          <div className="card-head"><h2>Entradas previstas</h2><button className="link" title={comCiclo ? `Ciclo ${nomeCiclo(estado, mes)}` : undefined} onClick={() => irPara('receber')}>Ver todas</button></div>
          {previstas.length === 0 && <p className="vazio">Nenhuma entrada prevista. Defina previsões no planejamento do ciclo ou marque um tipo de entrada como fixo em Ajustes.</p>}
          {previstas.map((p) => (
            <div className="previsao" key={p.tipoId}>
              <div className="previsao-topo">
                <div><div className="forte">{p.nome}{p.completa && <span className="verde"> ✓</span>}</div>
                  <div className="sub">{p.previsto ? <>{fmt(p.recebido)} de {fmt(p.previsto)} previstos</> : p.recebido ? `${fmt(p.recebido)} recebido` : p.dia ? `Costuma cair dia ${p.dia}` : 'Sem valor previsto'}</div></div>
                <button className="btn peq" title={`Registrar um recebimento de ${p.nome}`} onClick={() => abrirModal(`recebi:${p.tipoId}`)}><Icone n="check" s={14} w={2.8} /> Recebi</button>
              </div>
              {p.previsto ? <div className="barra" aria-hidden="true"><div className={p.completa ? '' : 'yel'} style={{ width: `${Math.min(100, (p.recebido / p.previsto) * 100)}%`, background: p.completa ? '#00a888' : undefined }} /></div> : null}
            </div>
          ))}
          {aReceber > 0 && <p className="sub" style={{ margin: 0 }}>Ainda previsto: {fmt(aReceber)}. É só previsão: não entra como dinheiro recebido.</p>}
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>Últimos 6 meses</h2><span className="sub">Renda x despesas</span></div>
        <BarrasMensais dados={historico} atual={mes} />
      </section>
    </>
  )
}
