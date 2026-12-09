import { useState } from 'react'
import { gastosDoMes, orcamentoDoMes, rendasDoMes, soma, useStore, faturaDoMes } from '../store'
import { GRUPOS } from '../types'
import { fmt, mesDe, nomeMes, parseValor, valorParaCampo } from '../util'
import { Kpi, Topo } from '../components/ui'
import { LancarGasto } from '../components/LancarGasto'

export function Inicio() {
  const { estado, mes, atualizar, irPara } = useStore()
  const [todas, setTodas] = useState(false)
  const gastos = gastosDoMes(estado, mes)
  const renda = soma(rendasDoMes(estado, mes))
  const despesas = soma(gastos)
  const sobrou = Math.round((renda - despesas) * 100) / 100
  const { valores: orc, herdadoDe } = orcamentoDoMes(estado, mes)

  const porCat: Record<string, number> = {}
  for (const g of gastos) porCat[g.categoriaId] = (porCat[g.categoriaId] ?? 0) + g.valor
  const porGrupo = GRUPOS.map((g) => ({
    g, v: estado.categorias.filter((c) => c.grupo === g).reduce((s, c) => s + (porCat[c.id] ?? 0), 0),
  })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)
  const maior = Math.max(1, ...porGrupo.map((x) => x.v))

  function mudarOrcamento(catId: string, texto: string) {
    const v = texto.trim() === '' ? 0 : parseValor(texto)
    if (!Number.isFinite(v) || v < 0) return
    atualizar((s) => {
      const base = s.orcamentos[mes] ?? { ...orcamentoDoMes(s, mes).valores }
      return { ...s, orcamentos: { ...s.orcamentos, [mes]: { ...base, [catId]: v } } }
    })
  }

  // Contas do mês ainda não pagas
  const pendentes = estado.contas.map((c) => {
    const pago = c.tipo === 'fatura' ? c.faturasPagas.includes(mes) : estado.lancamentos.some((l) => l.contaId === c.id && mesDe(l.data) === mes)
    const valor = c.tipo === 'fatura' ? soma(faturaDoMes(estado, c.cartaoId!, mes)) : c.valor
    return { c, pago, valor }
  }).filter((x) => !x.pago && x.valor > 0).sort((a, b) => (a.c.diaVencimento ?? 99) - (b.c.diaVencimento ?? 99))

  return (
    <>
      <Topo sub="Visão geral do mês" />
      <div className="kpis">
        <Kpi label="Renda" valor={fmt(renda)} nota={renda ? `${rendasDoMes(estado, mes).length} entradas no mês` : 'Nenhuma entrada lançada'} />
        <Kpi label="Despesas" valor={fmt(despesas)} cor="var(--red-txt)" nota={renda ? `${Math.round((despesas / renda) * 100)}% da renda` : `${gastos.length} lançamentos`} />
        <Kpi label="Sobrou no mês" valor={fmt(sobrou)} cor={sobrou >= 0 ? 'var(--yel)' : 'var(--red-txt)'} nota="Renda − despesas" />
      </div>
      <div className="cols">
        <div className="col-2">
          <section className="card">
            <h2>Para onde foi o dinheiro</h2>
            {porGrupo.length === 0 && <p className="vazio">Nenhum gasto em {nomeMes(mes)} ainda.</p>}
            {porGrupo.map(({ g, v }, i) => (
              <div className="barra-linha" key={g}>
                <span>{g}</span>
                <div className="barra"><div className={i === 0 ? 'red' : ''} style={{ width: `${(v / maior) * 100}%` }} /></div>
                <span className="direita forte">{fmt(v)}</span>
              </div>
            ))}
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Orçado x gasto por categoria</h2>
              <button className="link" onClick={() => setTodas((t) => !t)}>{todas ? 'Mostrar só as usadas' : 'Mostrar todas as categorias'}</button>
            </div>
            {herdadoDe && <div className="nota">Orçamento copiado de {nomeMes(herdadoDe)}. Edite os valores para ajustar este mês.</div>}
            <div className="tabela-wrap">
              <table style={{ minWidth: 560 }}>
                <thead><tr><th>Categoria</th><th className="direita">Orçado</th><th className="direita">Gasto</th><th className="direita">Diferença</th></tr></thead>
                <tbody>
                  {GRUPOS.map((g) => {
                    const cats = estado.categorias.filter((c) => c.grupo === g && (todas || (orc[c.id] ?? 0) > 0 || (porCat[c.id] ?? 0) > 0))
                    if (!cats.length) return null
                    return [
                      <tr className="grupo" key={g}><td colSpan={4}>{g}</td></tr>,
                      ...cats.map((c) => {
                        const o = orc[c.id] ?? 0, gs = Math.round((porCat[c.id] ?? 0) * 100) / 100, d = Math.round((o - gs) * 100) / 100
                        return (
                          <tr key={c.id}>
                            <td>{c.nome}</td>
                            <td className="direita">
                              <label className="sr" htmlFor={`o-${c.id}`}>Orçamento de {c.nome}</label>
                              <input id={`o-${c.id}`} key={`${mes}-${o}`} className="input mini" inputMode="decimal" defaultValue={o ? valorParaCampo(o) : ''} placeholder="0,00"
                                onBlur={(e) => mudarOrcamento(c.id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
                            </td>
                            <td className="direita forte">{fmt(gs)}</td>
                            <td className={`direita ${d < 0 ? 'vermelho forte' : 'muted'}`}>{d < 0 ? `estourou ${fmt(-d)}` : fmt(d)}</td>
                          </tr>
                        )
                      }),
                    ]
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
        <div className="col-1">
          <LancarGasto />
          <section className="card">
            <div className="card-head"><h2>Contas a pagar</h2><button className="link" onClick={() => irPara('contas')}>Ver todas</button></div>
            {pendentes.length === 0 && <p className="vazio">Tudo pago em {nomeMes(mes)}.</p>}
            {pendentes.slice(0, 5).map(({ c, valor }) => (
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
