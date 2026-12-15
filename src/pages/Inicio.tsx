import { useMemo } from 'react'
import { CartaoConferencia } from '../components/ConferenciaSemanal'
import { cicloAtual, contasDoMes, itensDoMes, mediaPorCategoria, nomeCiclo, periodoCiclo, porCategoria, porMesMeta, rendasDoMes, resumoMeta, saldoAtualInvestimento, saldoDaPendencia, pendenciasAbertas, soma, useStore, situacaoCartao } from '../store'
import type { Grupo } from '../types'
import { fmt, hojeISO, mesDe, nomeMes, somaMes } from '../util'
import { Icone, Topo } from '../components/ui'
import { Avisos } from '../components/Avisos'
import { PrioridadeAgora, ResumoCicloAnterior } from '../components/Conexoes'
import { Planejamento, resumoDoPlano } from '../components/PlanejarCiclo'
import { MinhaSemana } from '../components/MinhaSemana'
import { Variacao } from '../components/BlocosMes'
import { COR_GRUPO } from '../components/graficos'

const r2 = (n: number) => Math.round(n * 100) / 100

/** Painel enxuto: só o que é relevante agora. Cada bloco aparece apenas quando tem algo a dizer. */
export function Inicio() {
  const { estado, mes, irPara, abrirModal } = useStore()
  const hoje = hojeISO()
  const itens = useMemo(() => itensDoMes(estado, mes), [estado, mes])
  const despesas = soma(itens)
  const renda = soma(rendasDoMes(estado, mes))
  const { media, meses } = useMemo(() => mediaPorCategoria(estado, mes), [estado, mes])
  const mediaTotal = Object.values(media).reduce((s, v) => s + v, 0)

  // Sobra prevista do ciclo atual (do planejamento)
  const ciclo = cicloAtual(estado)
  const plano = estado.planejamentos[ciclo]
  const resumo = plano?.revisadoEm ? resumoDoPlano(estado, ciclo, plano) : null
  const { fim } = periodoCiclo(estado, ciclo)
  // A pagar até o fim do ciclo (e o que atrasou)
  const vistas = new Set<string>()
  const aPagar = [mesDe(hoje), somaMes(mesDe(hoje), 1)].flatMap((m) => contasDoMes(estado, m))
    .filter((x) => { const k = `${x.conta.id}:${x.mesRef}`; if (x.pago || x.valor <= 0 || !x.vence || x.vence > fim || vistas.has(k)) return false; vistas.add(k); return true })
    .sort((a, b) => a.vence!.localeCompare(b.vence!))
  const totalPagar = r2(soma(aPagar))
  const atrasadas = aPagar.filter((x) => x.vence! < hoje).length
  // Faturas abertas dos cartões hoje (ainda recebendo compras; vencem depois)
  const abertaCartoes = Math.round(estado.cartoes.reduce((t, k) => { const a = situacaoCartao(estado, k.id).aberta; return aPagar.some((x) => x.conta.cartaoId === k.id && x.mesRef === a.mesRef) ? t : t + a.valor }, 0) * 100) / 100
  // Patrimônio: só quando há investimentos ou dívidas
  const investido = r2(estado.investimentos.reduce((s, i) => s + saldoAtualInvestimento(estado, i.id), 0))
  const dividas = r2(pendenciasAbertas(estado, 'devo').reduce((s, p) => s + saldoDaPendencia(estado, p.id), 0))
  const temPatrimonio = estado.investimentos.length > 0 || dividas > 0

  // Fora do normal: só categorias bem acima da média (aparece só se houver)
  const cat = porCategoria(itens)
  const grupoDe = Object.fromEntries(estado.categorias.map((c) => [c.id, c.grupo])) as Record<string, Grupo>
  const nomeCat = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const foraDoNormal = Object.entries(cat).filter(([id, v]) => media[id] && v > media[id] * 1.2 && v - media[id] >= 30)
    .map(([id, v]) => ({ id, nome: nomeCat[id] ?? 'Sem categoria', grupo: grupoDe[id] ?? 'Diversos', valor: v, media: media[id], dif: v - media[id] }))
    .sort((a, b) => b.dif - a.dif).slice(0, 3)
  // Metas: as 3 mais importantes ainda abertas
  const metas = estado.desejos.filter((d) => !d.comprado).sort((a, b) => 'amb'.indexOf(a.prioridade[0]) - 'amb'.indexOf(b.prioridade[0])).slice(0, 3)
  const lateral = metas.length > 0 || foraDoNormal.length > 0

  return (
    <>
      <Topo sub="Visão geral">
        <div className="acoes-pagina" style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={18} /> Nova entrada</button>
          <button className="btn red" onClick={() => abrirModal('gasto')}><Icone n="saida" s={18} /> Novo gasto</button>
        </div>
      </Topo>

      {/* Precisa de você: só aparece quando há algo a fazer */}
      <PrioridadeAgora />
      <Avisos soLimite />
      <ResumoCicloAnterior />
      <Planejamento soPendente />
      <CartaoConferencia />

      <div className={`kpis ${temPatrimonio ? 'k4' : 'k3'}`}>
        <div className="kpi" style={{ borderTopColor: 'var(--yel)' }}>
          <span className="label">Sobra prevista do ciclo</span>
          {resumo ? <>
            <span className="v" style={{ color: resumo.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(resumo.sobra)}</span>
            <span className="sub">{resumo.sobra >= 0 ? `${fmt(resumo.porSemana)} por semana` : 'Saídas previstas passam das entradas'} · até {fim.slice(8)}/{fim.slice(5, 7)}</span>
          </> : <>
            <span className="v muted">—</span>
            <span className="sub">Planeje o ciclo {nomeCiclo(estado, ciclo)}</span>
          </>}
        </div>
        <div className="kpi" style={{ borderTopColor: 'var(--red)' }}>
          <span className="label">Gasto de {nomeMes(mes).split(' ')[0].toLowerCase()}</span>
          <span className="v">{fmt(despesas)}</span>
          <span className="sub">{meses.length ? <><Variacao atual={despesas} media={mediaTotal} /> vs média</> : 'Sem meses anteriores para comparar'}{renda ? ` · renda ${fmt(renda)}` : ''}</span>
        </div>
        <button className="kpi kpi-link" onClick={() => irPara('contas')}>
          <span className="label">A pagar até {fim.slice(8)}/{fim.slice(5, 7)}</span>
          <span className="v" style={{ color: atrasadas ? 'var(--red-txt)' : undefined }}>{fmt(totalPagar)}</span>
          <span className="sub">{atrasadas ? `${atrasadas} atrasada${atrasadas > 1 ? 's' : ''}` : aPagar.length ? `Próxima: ${aPagar[0].conta.nome}` : 'Tudo pago até o fim do ciclo'}</span>
          {abertaCartoes > 0 && <span className="sub">+ {fmt(abertaCartoes)} na fatura aberta dos cartões</span>}
        </button>
        {temPatrimonio && <button className="kpi kpi-link" style={{ borderTopColor: '#00a888' }} onClick={() => irPara('investimentos')}>
          <span className="label">Patrimônio</span>
          <span className="v">{fmt(r2(investido - dividas))}</span>
          <span className="sub">Investido {fmt(investido)}{dividas ? ` − dívidas ${fmt(dividas)}` : ''}</span>
        </button>}
      </div>

      <div className={lateral ? 'cols alinhar' : ''}>
        {/* Só o que é de hoje e amanhã (e o que atrasou) */}
        <div className={lateral ? 'col-2' : ''}><MinhaSemana titulo="Hoje e amanhã" dias={2} limite={6} ocultar={['conferencia', 'planejar', 'semana']} /></div>
        {lateral && <div className="col-1 coluna">
          {foraDoNormal.length > 0 && <section className="card">
            <div className="card-head"><h2>Fora do normal</h2><button className="link" onClick={() => irPara('resumo')}>Ver categorias</button></div>
            {foraDoNormal.map((c) => (
              <div className="linha" key={c.id}>
                <div style={{ minWidth: 0 }}><div className="forte"><i className="ponto" style={{ background: COR_GRUPO[c.grupo] }} />{c.nome}</div><div className="sub">média {fmt(c.media)}</div></div>
                <span className="vermelho forte">+{fmt(c.dif)}</span>
              </div>
            ))}
          </section>}
          {metas.length > 0 && <section className="card">
            <div className="card-head"><h2>Metas</h2><button className="link" onClick={() => irPara('planos')}>Ver todas</button></div>
            {metas.map((d) => {
              const r = resumoMeta(estado, d), pm = porMesMeta(estado, d)
              return (
                <div className="meta-mini" key={d.id}>
                  <div className="linha"><span className="forte">{d.nome}</span><span className="sub">{Math.round(r.pct)}%</span></div>
                  <div className="barra"><div className={r.estourou ? 'red' : 'yel'} style={{ width: `${r.pct}%` }} /></div>
                  {pm ? <div className="sub">{fmt(pm)}/mês até {nomeMes(d.dataAlvo!).split(' ')[0].toLowerCase()}</div> : null}
                </div>
              )
            })}
          </section>}
        </div>}
      </div>
    </>
  )
}
