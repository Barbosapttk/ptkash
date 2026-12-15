import { useState } from 'react'
import { mediaRecebida, valorPadraoConta, cicloAtual, faturaDoMes, nomeCiclo, progressoMeta, porMesMeta, pendenciasAbertas, periodoCiclo, previsoesDoCiclo, saldoDaPendencia, saldoInvestimento, soma, useStore } from '../store'
import type { Estado, Planejamento as Plano } from '../types'
import { dataBR, fmt, hojeISO, mesDe, parseValor, somaMes, valorParaCampo } from '../util'
import { Icone, Janela, toast } from './ui'

const PASSOS = ['Entradas', 'Contas', 'Dívidas, investimentos e metas', 'Resumo']
const vazio = (): Plano => ({ entradas: {}, contas: {}, pendencias: {}, investimentos: {}, metas: {} })

/** Data de vencimento (dentro do ciclo) para um dia do mês. */
function vencimentoNoCiclo(e: Estado, ciclo: string, dia: number) {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  for (const m of [ciclo, somaMes(ciclo, 1)]) {
    const ult = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate()
    const d = `${m}-${String(Math.min(dia, ult)).padStart(2, '0')}`
    if (d >= inicio && d <= fim) return d
  }
  return inicio
}

/** Totais do planejamento: o que deve entrar, o que deve sair e quanto sobra. */
/** Conta fixa de economia (categoria do grupo Economias, ex.: "Fundo de emergência"): é dinheiro guardado, não gasto.
 *  No planejamento ela conta só uma vez, em Investimentos. */
export function contaDeEconomia(e: Estado, c: Estado['contas'][0]) {
  return c.tipo === 'despesa' && e.categorias.find((x) => x.id === c.categoriaId)?.grupo === 'Economias'
}
/** Total das contas de economia no ciclo. */
function totalEconomia(e: Estado, p: Plano) {
  return e.contas.filter((c) => contaDeEconomia(e, c)).reduce((s, c) => s + (p.contas[c.id] ?? valorPadraoConta(e, c)), 0)
}
/** Quanto aplicar no investimento neste ciclo: o digitado; com um investimento só, o padrão são as contas de economia. */
export function aplicarNoCiclo(e: Estado, p: Plano, id: string) {
  const v = p.investimentos?.[id]
  if (v !== undefined) return v
  return e.investimentos.length === 1 ? totalEconomia(e, p) : 0
}

/** Tarefas com valor previsto e data dentro do ciclo, ainda não feitas (ex.: IPVA, revisão do carro). */
export function tarefasComValor(e: Estado, ciclo: string) {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  return e.planos.filter((t) => !t.feito && !t.lancamentoId && t.valor && t.prazo === 'data' && t.data && t.data >= inicio && t.data <= fim)
}

export function resumoDoPlano(e: Estado, ciclo: string, p: Plano) {
  const prev = previsoesDoCiclo({ ...e, planejamentos: { ...e.planejamentos, [ciclo]: p } }, ciclo)
  const entradas = prev.reduce((s, x) => s + (x.previsto ?? x.recebido), 0)
  const contas = e.contas.filter((c) => c.tipo === 'despesa' && !contaDeEconomia(e, c)).reduce((s, c) => s + (p.contas[c.id] ?? valorPadraoConta(e, c)), 0)
  const faturas = e.cartoes.filter((k) => k.diaVencimento).reduce((s, k) => s + soma(faturaDoMes(e, k.id, mesDe(vencimentoNoCiclo(e, ciclo, k.diaVencimento!)))), 0)
  const devo = e.pendencias.filter((x) => x.tipo === 'devo').reduce((s, x) => s + (p.pendencias[x.id] ?? 0), 0)
  const recebo = e.pendencias.filter((x) => x.tipo === 'recebo').reduce((s, x) => s + (p.pendencias[x.id] ?? 0), 0)
  // Contas de economia: sem investimento cadastrado, entram aqui direto; com investimento, a pessoa diz em qual vai
  const investir = e.investimentos.length ? e.investimentos.reduce((s, x) => s + aplicarNoCiclo(e, p, x.id), 0) : totalEconomia(e, p)
  // Metas sem investimento ligado: o que separar para elas (as ligadas já entram em "investir")
  const metas = e.desejos.filter((d) => !d.comprado && !d.investimentoId && ['compra', 'reserva', 'anual', undefined].includes(d.tipo)).reduce((s, d) => s + (p.metas?.[d.id] ?? 0), 0)
  const tarefas = tarefasComValor(e, ciclo).reduce((s, t) => s + (t.valor ?? 0), 0)
  const entra = entradas + recebo
  const sai = contas + faturas + devo + investir + metas + tarefas
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const semanas = Math.max(1, (new Date(fim + 'T12:00:00').getTime() - new Date(inicio + 'T12:00:00').getTime()) / 864e5 / 7)
  return { tarefas, entradas, recebo, contas, faturas, devo, investir, metas, entra, sai, sobra: Math.round((entra - sai) * 100) / 100, porSemana: Math.round(((entra - sai) / semanas) * 100) / 100 }
}

/** Cartão no topo do painel: chama para planejar o ciclo ou mostra a sobra prevista. */
export function Planejamento({ soPendente }: { soPendente?: boolean } = {}) {
  const { estado, mes, abrirModal, irPara } = useStore()
  const ciclo = cicloAtual(estado)
  // Só aparece nos meses em que o ciclo atual acontece
  if (mes !== ciclo && mes !== mesDe(hojeISO())) return null
  const plano = estado.planejamentos[ciclo]
  const nome = nomeCiclo(estado, ciclo)
  if (plano?.revisadoEm && soPendente) return null
  if (!plano?.revisadoEm) {
    return (
      <section className="card planejar">
        <div className="planejar-txt">
          <Icone n="alvo" s={22} cor="var(--yel)" />
          <div>
            <div className="forte">Hora de planejar o ciclo {nome}</div>
            <div className="sub">Em poucos minutos: quanto deve entrar, o valor das contas que chegaram e quanto vai pagar das dívidas.{estado.diaCiclo ? '' : ' Dica: defina em Ajustes o dia do seu salário para o ciclo começar nele.'}</div>
          </div>
        </div>
        <div className="planejar-acoes">
          {!estado.diaCiclo && <button className="btn" onClick={() => irPara('ajustes')}>Definir dia</button>}
          <button className="btn red" onClick={() => abrirModal(`planejar:${ciclo}`)}>Planejar agora</button>
        </div>
      </section>
    )
  }
  const r = resumoDoPlano(estado, ciclo, plano)
  return (
    <section className="card planejar feito">
      <div className="planejar-txt">
        <Icone n="alvo" s={22} cor="#5fc9ae" />
        <div>
          <div className="forte">Ciclo {nome}: sobra prevista de <span style={{ color: r.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(r.sobra)}</span></div>
          <div className="sub">Previsto entrar {fmt(r.entra)} · sair {fmt(r.sai)} · cerca de {fmt(Math.max(0, r.porSemana))} por semana para o dia a dia · planejado em {dataBR(plano.revisadoEm)}</div>
        </div>
      </div>
      <div className="planejar-acoes"><button className="btn" onClick={() => abrirModal(`planejar:${ciclo}`)}>Revisar</button></div>
    </section>
  )
}

/** Passo a passo do planejamento do ciclo. */
export function PlanejarCiclo({ ciclo, onFechar }: { ciclo: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const [passo, setPasso] = useState(0)
  const [p, setP] = useState<Plano>(() => {
    const atual = estado.planejamentos[ciclo]
    if (atual) return { entradas: { ...atual.entradas }, contas: { ...atual.contas }, pendencias: { ...atual.pendencias }, investimentos: { ...(atual.investimentos ?? {}) }, metas: { ...(atual.metas ?? {}) }, revisadoEm: atual.revisadoEm }
    // Primeiro planejamento do ciclo: começa com as previsões fixas e os valores atuais das contas
    const b = vazio()
    // (entrada que varia começa pela média do que entrou nos últimos ciclos)
    for (const t of estado.tiposEntrada) {
      const v = t.variavel ? mediaRecebida(estado, t.id, ciclo) || t.valorPrevisto : t.fixa ? t.valorPrevisto : undefined
      if (v) b.entradas[t.id] = v
    }
    return b
  })
  const { inicio, fim } = periodoCiclo(estado, ciclo)
  const nome = nomeCiclo(estado, ciclo)
  // Só as metas de juntar dinheiro pedem "quanto separar" (dívida, parcelas e gastar menos já têm o próprio caminho)
  const metasSoltas = estado.desejos.filter((d) => !d.comprado && !d.investimentoId && ['compra', 'reserva', 'anual', undefined].includes(d.tipo))

  function definir(campo: keyof Omit<Plano, 'revisadoEm'>, id: string, texto: string) {
    const v = texto.trim() === '' ? undefined : parseValor(texto)
    if (v !== undefined && !(v >= 0)) return
    setP((x) => { const m = { ...(x[campo] ?? {}) }; if (v === undefined) delete m[id]; else m[id] = v; return { ...x, [campo]: m } })
  }
  const salvar = (final: boolean) => {
    const novo: Plano = { ...p, revisadoEm: final ? hojeISO() : p.revisadoEm }
    atualizar((s) => ({
      ...s,
      planejamentos: { ...s.planejamentos, [ciclo]: novo },
      // O valor do boleto deste ciclo vira o valor padrão da conta para os próximos
      contas: final ? s.contas.map((c) => (p.contas[c.id] !== undefined ? { ...c, valor: p.contas[c.id] } : c)) : s.contas,
    }))
  }
  const avancar = () => { salvar(false); setPasso(passo + 1) }
  const concluir = () => { salvar(true); toast('Planejamento do ciclo salvo'); onFechar() }

  // Médias para ajudar a preencher (últimos 3 ciclos)
  const ciclosAntes = [1, 2, 3].map((n) => somaMes(ciclo, -n))
  const mediaEntrada = (tipoId: string) => {
    const vals = ciclosAntes.map((c) => previsoesDoCiclo({ ...estado, tiposEntrada: estado.tiposEntrada.map((t) => (t.id === tipoId ? { ...t, fixa: true } : t)) }, c).find((x) => x.tipoId === tipoId)?.recebido ?? 0).filter((v) => v > 0)
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
  }
  const mediaConta = (contaId: string) => {
    const vals = estado.lancamentos.filter((l) => l.contaId === contaId).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 3).map((l) => l.valor)
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0
  }
  const previsoes = previsoesDoCiclo({ ...estado, tiposEntrada: estado.tiposEntrada.map((t) => ({ ...t, fixa: true })) }, ciclo)
  const economias = estado.contas.filter((c) => contaDeEconomia(estado, c))
  const tarefasCiclo = tarefasComValor(estado, ciclo)
  // Sugestão para o investimento: o que as metas ligadas a ele pedem por mês
  const sugestaoInv = (id: string) => Math.round(estado.desejos.filter((d) => !d.comprado && d.investimentoId === id).reduce((t, d) => t + (porMesMeta(estado, d) ?? 0), 0) * 100) / 100
  const contas = estado.contas.filter((c) => c.tipo === 'despesa' && !contaDeEconomia(estado, c)).map((c) => ({ c, vence: c.diaVencimento ? vencimentoNoCiclo(estado, ciclo, c.diaVencimento) : undefined })).sort((a, b) => (a.vence ?? '9').localeCompare(b.vence ?? '9'))
  const faturas = estado.cartoes.map((k) => {
    const vence = k.diaVencimento ? vencimentoNoCiclo(estado, ciclo, k.diaVencimento) : undefined
    return { k, vence, valor: vence ? soma(faturaDoMes(estado, k.id, mesDe(vence))) : 0 }
  })
  const devo = pendenciasAbertas(estado, 'devo')
  const recebo = pendenciasAbertas(estado, 'recebo')
  const r = resumoDoPlano(estado, ciclo, p)

  return (
    <Janela titulo={`Planejamento do ciclo ${nome}`} onFechar={onFechar} largura={760}>
      <ol className="pa-passos plan-passos" aria-label="Etapas">
        {PASSOS.map((t, i) => <li key={t} className={i === passo ? 'on' : i < passo ? 'ok' : ''} aria-current={i === passo ? 'step' : undefined}><span>{i + 1}</span>{t}</li>)}
      </ol>

      {passo === 0 && (
        <div className="plan-passo">
          <p className="muted">Quanto você espera receber de {dataBR(inicio)} a {dataBR(fim)}? É só uma previsão: ao longo do ciclo você lança o que realmente entrar, aos poucos.</p>
          {estado.tiposEntrada.length === 0 && <p className="vazio">Nenhum tipo de entrada cadastrado. Crie em Ajustes → Tipos de entrada.</p>}
          <div className="plan-tabela">
            {estado.tiposEntrada.map((t) => {
              const ja = previsoes.find((x) => x.tipoId === t.id)?.recebido ?? 0
              const med = mediaEntrada(t.id)
              return (
                <div className="plan-linha" key={t.id}>
                  <div><div className="forte">{t.nome}</div><div className="sub">{ja ? `Já recebido no ciclo: ${fmt(ja)}` : med ? `Média dos últimos ciclos: ${fmt(med)}` : t.dia ? `Costuma cair dia ${t.dia}` : 'Sem histórico'}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Previsão de ${t.nome}`} placeholder={med ? valorParaCampo(Math.round(med * 100) / 100) : '0,00'}
                    defaultValue={p.entradas[t.id] !== undefined ? valorParaCampo(p.entradas[t.id]) : ''} onBlur={(e) => definir('entradas', t.id, e.target.value)} />
                </div>
              )
            })}
          </div>
          <p className="sub">Deixe em branco o que você não espera receber neste ciclo.</p>
        </div>
      )}

      {passo === 1 && (
        <div className="plan-passo">
          <p className="muted">Digite o valor de cada conta que chegou (luz, água…). Se ainda não chegou, deixe o valor sugerido.</p>
          {contas.length === 0 && <p className="vazio">Nenhuma conta fixa cadastrada. Dá para adicionar em Contas a pagar.</p>}
          <div className="plan-tabela">
            {contas.map(({ c, vence }) => {
              const med = mediaConta(c.id)
              return (
                <div className="plan-linha" key={c.id}>
                  <div><div className="forte">{c.nome}</div><div className="sub">{vence ? `Vence ${dataBR(vence)}` : 'Sem vencimento'}{med ? ` · média paga ${fmt(med)}` : ''}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Valor de ${c.nome} neste ciclo`} defaultValue={valorParaCampo(p.contas[c.id] ?? valorPadraoConta(estado, c))} onBlur={(e) => definir('contas', c.id, e.target.value)} />
                </div>
              )
            })}
          </div>
          {economias.length > 0 && <p className="sub">Contas fixas de economia (dinheiro que você guarda todo mês) ficam na próxima etapa, junto dos investimentos.</p>}
          {tarefasCiclo.length > 0 && <>
            <h3 className="plan-sub">Tarefas com valor neste ciclo</h3>
            <div className="plan-tabela">
              {tarefasCiclo.map((t) => (
                <div className="plan-linha" key={t.id}>
                  <div><div className="forte">{t.titulo}</div><div className="sub">Em {dataBR(t.data!)} · muda o valor em Planos</div></div>
                  <span className="forte direita">{fmt(t.valor!)}</span>
                </div>
              ))}
            </div>
          </>}
          {faturas.length > 0 && <>
            <h3 className="plan-sub">Faturas dos cartões</h3>
            <div className="plan-tabela">
              {faturas.map(({ k, vence, valor }) => (
                <div className="plan-linha" key={k.id}>
                  <div><div className="forte">{k.nome}</div><div className="sub">{vence ? `Vence ${dataBR(vence)} · soma das compras lançadas` : 'Defina o dia de vencimento em Ajustes → Cartões'}</div></div>
                  <span className="forte direita">{fmt(valor)}</span>
                </div>
              ))}
            </div>
          </>}
        </div>
      )}

      {passo === 2 && (
        <div className="plan-passo">
          <p className="muted">Quanto você pretende pagar das suas dívidas e guardar nos investimentos neste ciclo? E espera receber de alguém?</p>
          {devo.length === 0 && recebo.length === 0 && estado.investimentos.length === 0 && <p className="vazio">Nenhuma pendência nem investimento cadastrado. Eles ficam nas abas Pendências e Investimentos.</p>}
          {devo.length > 0 && <>
            <h3 className="plan-sub">Eu devo</h3>
            <div className="plan-tabela">
              {devo.map((x) => (
                <div className="plan-linha" key={x.id}>
                  <div><div className="forte">{x.pessoa}</div><div className="sub">Faltam {fmt(saldoDaPendencia(estado, x.id))}{x.descricao ? ` · ${x.descricao}` : ''}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Quanto pagar a ${x.pessoa} neste ciclo`} placeholder="0,00" defaultValue={p.pendencias[x.id] !== undefined ? valorParaCampo(p.pendencias[x.id]) : ''} onBlur={(e) => definir('pendencias', x.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
          {recebo.length > 0 && <>
            <h3 className="plan-sub">Me devem</h3>
            <div className="plan-tabela">
              {recebo.map((x) => (
                <div className="plan-linha" key={x.id}>
                  <div><div className="forte">{x.pessoa}</div><div className="sub">Faltam {fmt(saldoDaPendencia(estado, x.id))}{x.descricao ? ` · ${x.descricao}` : ''}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Quanto espera receber de ${x.pessoa} neste ciclo`} placeholder="0,00" defaultValue={p.pendencias[x.id] !== undefined ? valorParaCampo(p.pendencias[x.id]) : ''} onBlur={(e) => definir('pendencias', x.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
          {economias.length > 0 && estado.investimentos.length === 0 && <>
            <h3 className="plan-sub">Economias</h3>
            <div className="plan-tabela">
              {economias.map((c) => (
                <div className="plan-linha" key={c.id}>
                  <div><div className="forte">{c.nome}</div><div className="sub">Conta fixa de economia</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Quanto guardar em ${c.nome} neste ciclo`} defaultValue={valorParaCampo(p.contas[c.id] ?? valorPadraoConta(estado, c))} onBlur={(e) => definir('contas', c.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
          {estado.investimentos.length > 0 && <>
            <h3 className="plan-sub">Investimentos</h3>
            {economias.length > 0 && <p className="nota" style={{ margin: 0 }}>Suas contas fixas de economia somam {fmt(economias.reduce((t, c) => t + (p.contas[c.id] ?? valorPadraoConta(estado, c)), 0))} e contam só aqui, no investimento onde o dinheiro vai.</p>}
            <div className="plan-tabela">
              {estado.investimentos.map((x) => (
                <div className="plan-linha" key={x.id}>
                  <div><div className="forte">{x.nome}</div><div className="sub">Saldo {fmt(saldoInvestimento(estado, x.id))}{x.meta ? ` · meta ${fmt(x.meta)}` : ''}{estado.desejos.filter((d) => !d.comprado && d.investimentoId === x.id).map((d) => ` · guarda a meta "${d.nome}"${porMesMeta(estado, d) ? ` (${fmt(porMesMeta(estado, d)!)}/mês)` : ''}`).join('')}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Quanto aplicar em ${x.nome} neste ciclo`} placeholder={sugestaoInv(x.id) ? valorParaCampo(sugestaoInv(x.id)) : '0,00'} defaultValue={aplicarNoCiclo(estado, p, x.id) ? valorParaCampo(aplicarNoCiclo(estado, p, x.id)) : ''} onBlur={(e) => definir('investimentos', x.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
          {metasSoltas.length > 0 && <>
            <h3 className="plan-sub">Metas</h3>
            <div className="plan-tabela">
              {metasSoltas.map((d) => (
                <div className="plan-linha" key={d.id}>
                  <div><div className="forte">{d.nome}</div><div className="sub">Faltam {fmt(Math.max(0, progressoMeta(estado, d).alvo - progressoMeta(estado, d).atual))}{porMesMeta(estado, d) ? ` · sugestão: ${fmt(porMesMeta(estado, d)!)} por mês` : ''}</div></div>
                  <input className="input" inputMode="decimal" aria-label={`Quanto separar para ${d.nome} neste ciclo`} placeholder={porMesMeta(estado, d) ? valorParaCampo(porMesMeta(estado, d)!) : '0,00'} defaultValue={p.metas?.[d.id] !== undefined ? valorParaCampo(p.metas[d.id]) : ''} onBlur={(e) => definir('metas', d.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
        </div>
      )}

      {passo === 3 && (
        <div className="plan-passo">
          <div className="plan-resumo">
            <div><span className="sub">Deve entrar</span><span className="forte verde">{fmt(r.entra)}</span><span className="sub">{fmt(r.entradas)} de entradas{r.recebo ? ` + ${fmt(r.recebo)} de quem te deve` : ''}</span></div>
            <div><span className="sub">Deve sair</span><span className="forte vermelho">{fmt(r.sai)}</span><span className="sub">{fmt(r.contas)} contas · {fmt(r.faturas)} faturas{r.tarefas ? ` · ${fmt(r.tarefas)} tarefas` : ''}{r.devo ? ` · ${fmt(r.devo)} dívidas` : ''}{r.investir ? ` · ${fmt(r.investir)} investimentos` : ''}{r.metas ? ` · ${fmt(r.metas)} metas` : ''}</span></div>
            <div><span className="sub">Sobra prevista</span><span className="forte" style={{ color: r.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(r.sobra)}</span><span className="sub">{r.sobra >= 0 ? `Cerca de ${fmt(r.porSemana)} por semana para mercado, lazer e o resto` : 'As saídas previstas passam das entradas'}</span></div>
          </div>
          <p className="sub">Os gastos do dia a dia (mercado, comer fora, lazer…) saem da sobra. Dá para revisar o planejamento a qualquer momento pelo painel.</p>
        </div>
      )}

      <div className="pa-rodape plan-rodape">
        {passo > 0 ? <button className="btn" onClick={() => setPasso(passo - 1)}>Voltar</button> : <span />}
        {passo < 3 ? <button className="btn red" onClick={avancar}>Continuar</button> : <button className="btn red" onClick={concluir}>Concluir planejamento</button>}
      </div>
    </Janela>
  )
}
