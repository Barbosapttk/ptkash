import { pedirAbaAjustes } from '../pages/Ajustes'
import { useState } from 'react'
import { contasDoMes, financiadoNaFatura, inicioUso, semValorFixo, cicloAtual, faturaDoMes, nomeCiclo, progressoMeta, porMesMeta, pendenciasAbertas, periodoCiclo, previsoesDoCiclo, saldoDaPendencia, saldoInvestimento, soma, somaDiasISO, useStore } from '../store'
import type { Cartao, Estado, Planejamento as Plano } from '../types'
import { dataBR, fmt, hojeISO, mesDe, parseValor, somaMes, valorParaCampo, vencimentoDaFatura } from '../util'
import { Icone, Janela, toast } from './ui'
import { EM_TESTE } from '../recursos'
import { orcamentoInicial, preCalculo } from '../orcamento'
import { EditorOrcamento } from './EditorOrcamento'

// O orçamento fica fora do passo a passo (aba Orçamento, decisão de 17/12/2026)
const PASSOS = ['Entradas', 'Contas', EM_TESTE ? 'Dívidas, investimentos e metas' : 'Dívidas e investimentos', 'Resumo']
// O Orçamento (1.2, em teste) entra antes do Resumo só na prévia
const P_ORC: number = -1
const P_RES = PASSOS.length - 1
const vazio = (): Plano => ({ entradas: {}, contas: {}, pendencias: {}, investimentos: {}, metas: {} })

/** Data de vencimento (dentro do ciclo) para um dia do mês. */
/** Dívida parcelada: a parcela já sai como conta fixa, então a dívida não entra de novo em "Dívidas" (senão conta duas vezes). */
export const temParcelaFixa = (e: Estado, pid: string) => e.contas.some((c) => c.tipo === 'despesa' && c.pendenciaId === pid)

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
  return e.contas.filter((c) => contaDeEconomia(e, c)).reduce((s, c) => s + (p.contas[c.id] ?? c.valor), 0)
}
/** Quanto aplicar no investimento neste ciclo: o digitado; com um investimento só, o padrão são as contas de economia. */
export function aplicarNoCiclo(e: Estado, p: Plano, id: string) {
  const v = p.investimentos?.[id]
  if (v !== undefined) return v
  return e.investimentos.length === 1 ? totalEconomia(e, p) : 0
}

/** Uma linha da conta da sobra prevista (o que falta entrar ou sair). */
export interface LinhaSobra { nome: string; valor: number; data?: string; tipo: 'entrada' | 'receber' | 'conta' | 'fatura' | 'aporte' | 'divida' | 'aInformar' }

/**
 * Sobra prevista até o fim do ciclo, sempre atualizada: o que já entrou + o que ainda vai entrar
 * − o que já saiu − o que ainda vai sair. Não depende de o ciclo ter sido planejado (o planejamento só acrescenta
 * aportes e pagamentos de dívida previstos).
 * - Já saiu: gastos fora do cartão com data no ciclo (Pix, débito, contas pagas, aportes, dívidas) e as faturas que vencem no ciclo já pagas.
 * - Vai sair: contas fixas e faturas que vencem no ciclo e ainda não foram pagas, aportes e pagamentos de dívida planejados que faltam.
 * Compras no cartão entram pela fatura em que caem (a fatura que vence depois do ciclo fica para o próximo).
 */
/** Dia (AAAA-MM-DD, horário do computador) de uma data e hora gravada em ISO. */
const diaLocal = (iso?: string) => { if (!iso) return undefined; const d = new Date(iso); return isNaN(+d) ? iso.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function sobraDoCiclo(e: Estado, ciclo: string, hoje = hojeISO()) {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const dentro = (d?: string) => !!d && d >= inicio && d <= fim
  const plano = e.planejamentos[ciclo]
  const r2 = (n: number) => Math.round(n * 100) / 100
  const entrou = r2(e.rendas.filter((r) => dentro(r.data)).reduce((t, r) => t + r.valor, 0))
  const vaiEntrar: LinhaSobra[] = previsoesDoCiclo(e, ciclo).filter((x) => x.falta > 0).map((x) => ({ nome: x.nome, valor: x.falta, tipo: 'entrada' }))
  // Quem me deve e eu planejei receber neste ciclo
  for (const pd of e.pendencias.filter((x) => x.tipo === 'recebo')) {
    const plan = plano?.pendencias?.[pd.id] ?? 0
    const veio = e.rendas.filter((r) => r.pendenciaId === pd.id && dentro(r.data)).reduce((t, r) => t + r.valor, 0)
    // Nunca mais do que a pessoa ainda deve (pendência quitada, perdoada ou com valor reduzido não conta)
    const falta = Math.min(plan - veio, saldoDaPendencia(e, pd.id))
    if (falta >= 0.5) vaiEntrar.push({ nome: pd.pessoa, valor: r2(falta), tipo: 'receber' })
  }
  const saiuFora = r2(e.lancamentos.filter((l) => l.pagamento !== 'cartao' && dentro(l.data)).reduce((t, l) => t + l.valor, 0))
  // Pagamentos antecipados de fatura feitos no ciclo: o dinheiro já saiu (a fatura fica só com o que falta)
  const antecipado = r2(e.contas.flatMap((c) => c.antecipacoes ?? []).filter((x) => dentro(x.data)).reduce((t, x) => t + x.valor, 0))
  const vaiSair: LinhaSobra[] = []
  let faturasPagas = 0
  const ini = inicioUso(e), vistas = new Set<string>()
  for (const m of [...new Set([somaMes(mesDe(inicio), -1), mesDe(inicio), mesDe(fim)])]) for (const x of contasDoMes(e, m)) {
    const k = `${x.conta.id}:${x.mesRef}`
    if (vistas.has(k) || contaDeEconomia(e, x.conta)) continue
    // Fatura paga conta pelo dia do pagamento: o dinheiro saiu nesse dia, mesmo que ela tenha vencido antes do início do uso.
    const pagaEm = x.conta.tipo === 'fatura' && x.pago ? diaLocal(x.conta.pagasEm?.[x.mesRef]) : undefined
    if (pagaEm ? !dentro(pagaEm) : (!dentro(x.vence) || (ini && x.vence! < ini))) continue
    vistas.add(k)
    if (x.conta.tipo === 'fatura') {
      if (x.pago) faturasPagas += x.valor
      else if (x.valor > 0) vaiSair.push({ nome: x.conta.nome, valor: x.valor, data: x.vence, tipo: 'fatura' })
    } else if (!x.pago) {
      if (x.aInformar) vaiSair.push({ nome: x.conta.nome, valor: 0, data: x.vence, tipo: 'aInformar' })
      else if (x.valor > 0) vaiSair.push({ nome: x.conta.nome, valor: x.valor, data: x.vence, tipo: 'conta' })
    }
  }
  if (plano) {
    // Aportes planejados que ainda não foram feitos
    for (const inv of e.investimentos) {
      const plan = aplicarNoCiclo(e, plano, inv.id)
      const feito = e.lancamentos.filter((l) => l.investimentoId === inv.id && dentro(l.data)).reduce((t, l) => t + l.valor, 0)
      if (plan - feito >= 0.5) vaiSair.push({ nome: `Aporte: ${inv.nome}`, valor: r2(plan - feito), tipo: 'aporte' })
    }
    // Pagamentos de dívida planejados que ainda não foram feitos
    for (const pd of e.pendencias.filter((x) => x.tipo === 'devo' && !temParcelaFixa(e, x.id))) {
      const plan = plano.pendencias?.[pd.id] ?? 0
      const pago = e.lancamentos.filter((l) => l.pendenciaId === pd.id && dentro(l.data)).reduce((t, l) => t + l.valor, 0)
      const falta = Math.min(plan - pago, saldoDaPendencia(e, pd.id))
      if (falta >= 0.5) vaiSair.push({ nome: `Pagar ${pd.pessoa}`, valor: r2(falta), tipo: 'divida' })
    }
  }
  vaiSair.sort((a, b) => (a.data ?? '9').localeCompare(b.data ?? '9'))
  const saiu = r2(saiuFora + faturasPagas + antecipado)
  const totalEntrar = r2(vaiEntrar.reduce((t, x) => t + x.valor, 0))
  const totalSair = r2(vaiSair.reduce((t, x) => t + x.valor, 0))
  const sobra = r2(entrou + totalEntrar - saiu - totalSair)
  const dias = Math.max(1, Math.round((new Date(fim + 'T12:00:00').getTime() - new Date((hoje > inicio ? hoje : inicio) + 'T12:00:00').getTime()) / 864e5) + 1)
  return { inicio, fim, entrou, vaiEntrar, totalEntrar, saiu, saiuFora, faturasPagas: r2(faturasPagas + antecipado), antecipado, vaiSair, totalSair, sobra, porSemana: r2(sobra / Math.max(1, dias / 7)), planejado: !!plano?.revisadoEm }
}

/** Tarefas com valor previsto e data dentro do ciclo, ainda não feitas (ex.: IPVA, revisão do carro). */
export function tarefasComValor(e: Estado, ciclo: string) {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  return e.planos.filter((t) => !t.feito && !t.lancamentoId && t.valor && t.prazo === 'data' && t.data && t.data >= inicio && t.data <= fim)
}

export function resumoDoPlano(e: Estado, ciclo: string, p: Plano) {
  const prev = previsoesDoCiclo({ ...e, planejamentos: { ...e.planejamentos, [ciclo]: p } }, ciclo)
  const entradas = prev.reduce((s, x) => s + (x.previsto ?? x.recebido), 0)
  const contas = e.contas.filter((c) => c.tipo === 'despesa' && !contaDeEconomia(e, c)).reduce((s, c) => s + (p.contas[c.id] ?? c.valor), 0)
  // A fatura que vence dentro do ciclo: quando o vencimento vem antes do fechamento (fecha 28, vence 5),
  // a que vence no mês M é a fatura de M-1, então procura pelo vencimento de verdade
  const faturaQueVence = (k: Cartao) => {
    const venc = vencimentoNoCiclo(e, ciclo, k.diaVencimento!)
    return [mesDe(venc), somaMes(mesDe(venc), -1)].find((m) => vencimentoDaFatura(m, k.diaFechamento, k.diaVencimento) === venc) ?? mesDe(venc)
  }
  // Fatura do ciclo: o total menos o que virou parcelamento e o que foi antecipado antes do ciclo começar (já saiu antes)
  const { inicio: iniC } = periodoCiclo(e, ciclo)
  const faturas = e.cartoes.filter((k) => k.diaVencimento).reduce((s, k) => {
    const m = faturaQueVence(k), conta = e.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === k.id)
    const antes = (conta?.antecipacoes ?? []).filter((a) => a.mesRef === m && a.data < iniC).reduce((t, a) => t + a.valor, 0)
    return s + Math.max(0, soma(faturaDoMes(e, k.id, m)) - financiadoNaFatura(e, conta, m) - antes)
  }, 0)
  // Planejado de cada pendência, limitado ao que ainda falta mais o que já foi pago/recebido no ciclo
  const { inicio: iP, fim: fP } = periodoCiclo(e, ciclo)
  const noCiclo = (d: string) => d >= iP && d <= fP
  const limitado = (id: string, tipo: 'devo' | 'recebo') => {
    const feito = tipo === 'devo' ? e.lancamentos.filter((l) => l.pendenciaId === id && noCiclo(l.data)).reduce((t, l) => t + l.valor, 0) : e.rendas.filter((r) => r.pendenciaId === id && noCiclo(r.data)).reduce((t, r) => t + r.valor, 0)
    return Math.min(p.pendencias[id] ?? 0, saldoDaPendencia(e, id) + feito)
  }
  const devo = e.pendencias.filter((x) => x.tipo === 'devo' && !temParcelaFixa(e, x.id)).reduce((s, x) => s + limitado(x.id, 'devo'), 0)
  const recebo = e.pendencias.filter((x) => x.tipo === 'recebo').reduce((s, x) => s + limitado(x.id, 'recebo'), 0)
  // Contas de economia: sem investimento cadastrado, entram aqui direto; com investimento, a pessoa diz em qual vai
  const investir = e.investimentos.length ? e.investimentos.reduce((s, x) => s + aplicarNoCiclo(e, p, x.id), 0) : totalEconomia(e, p)
  // Metas sem investimento ligado: o que separar para elas (as ligadas já entram em "investir")
  // Metas e tarefas com valor ainda estão em teste: no site oficial não entram no planejamento
  const metas = !EM_TESTE ? 0 : e.desejos.filter((d) => !d.comprado && !d.investimentoId && ['compra', 'reserva', 'anual', undefined].includes(d.tipo)).reduce((s, d) => s + (p.metas?.[d.id] ?? 0), 0)
  const tarefas = !EM_TESTE ? 0 : tarefasComValor(e, ciclo).reduce((s, t) => s + (t.valor ?? 0), 0)
  const entra = entradas + recebo
  const sai = contas + faturas + devo + investir + metas + tarefas
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const semanas = Math.max(1, (new Date(fim + 'T12:00:00').getTime() - new Date(inicio + 'T12:00:00').getTime()) / 864e5 / 7)
  // Contas sem valor fixo e sem o valor deste ciclo: ficam fora da conta até serem informadas
  const aInformar = e.contas.filter((c) => semValorFixo(c) && !contaDeEconomia(e, c) && !(p.contas[c.id] > 0)).map((c) => c.nome)
  return { aInformar, tarefas, entradas, recebo, contas, faturas, devo, investir, metas, entra, sai, sobra: Math.round((entra - sai) * 100) / 100, porSemana: Math.round(((entra - sai) / semanas) * 100) / 100 }
}

/** Cartão no topo do painel: chama para planejar o ciclo ou mostra a sobra prevista. */
export function Planejamento({ soPendente }: { soPendente?: boolean } = {}) {
  const { estado, mes, abrirModal, irPara } = useStore()
  const atual = cicloAtual(estado)
  // Nos últimos 3 dias do ciclo (1.2, em teste), o convite já é para o próximo ciclo
  const fimAtual = periodoCiclo(estado, atual).fim
  const ultimosDias = EM_TESTE && fimAtual >= hojeISO() && somaDiasISO(hojeISO(), 2) >= fimAtual
  const ciclo = ultimosDias ? somaMes(atual, 1) : atual
  // Só aparece nos meses em que o ciclo atual acontece
  if (mes !== atual && mes !== mesDe(hojeISO()) && mes !== ciclo) return null
  const plano = estado.planejamentos[ciclo]
  const nome = nomeCiclo(estado, ciclo)
  if (plano?.revisadoEm && soPendente) return null
  if (!plano?.revisadoEm) {
    return (
      <section className="card planejar">
        <div className="planejar-txt">
          <Icone n="alvo" s={22} cor="var(--yel)" />
          <div>
            <div className="forte">{ultimosDias ? `Já dá para planejar o próximo ciclo: ${nome}` : `Hora de planejar o ciclo ${nome}`}</div>
            <div className="sub">Em poucos minutos: quanto deve entrar, o valor das contas que chegaram e quanto vai pagar das dívidas.{estado.diaCiclo ? '' : ' Dica: defina em Ajustes o dia do seu salário para o ciclo começar nele.'}</div>
          </div>
        </div>
        <div className="planejar-acoes">
          {!estado.diaCiclo && <button className="btn" onClick={() => { pedirAbaAjustes('entradas'); irPara('ajustes') }}>Definir dia</button>}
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
    const { inicio: ini, fim: fi } = periodoCiclo(estado, ciclo)
    const dentro = (d: string) => d >= ini && d <= fi
    let b: Plano
    if (atual) b = { entradas: { ...atual.entradas }, contas: { ...atual.contas }, pendencias: { ...atual.pendencias }, investimentos: { ...(atual.investimentos ?? {}) }, metas: { ...(atual.metas ?? {}) }, orcamento: atual.orcamento, revisadoEm: atual.revisadoEm }
    else {
      // Primeiro planejamento do ciclo: começa com as previsões fixas; aportes e dívidas como no ciclo anterior
      b = vazio()
      for (const t of estado.tiposEntrada) {
        const v = t.fixa ? t.valorPrevisto : undefined
        if (v) b.entradas[t.id] = v
      }
      const ant = estado.planejamentos[somaMes(ciclo, -1)]
      if (ant) {
        for (const [id, v] of Object.entries(ant.investimentos ?? {})) if (v > 0 && estado.investimentos.some((i) => i.id === id)) b.investimentos![id] = v
        for (const [id, v] of Object.entries(ant.pendencias ?? {})) if (v > 0 && !temParcelaFixa(estado, id) && pendenciasAbertas(estado, 'devo').some((x) => x.id === id)) b.pendencias[id] = Math.min(v, saldoDaPendencia(estado, id))
      }
    }
    // O que já entrou no ciclo vale como previsto (se passou do previsto, o previsto sobe)
    for (const t of estado.tiposEntrada) {
      const ja = estado.rendas.filter((r) => r.tipoId === t.id && dentro(r.data)).reduce((x, r) => x + r.valor, 0)
      if (ja > 0 && !((b.entradas[t.id] ?? 0) >= ja)) b.entradas[t.id] = Math.round(ja * 100) / 100
    }
    // Aportes e pagamentos de dívida já feitos no ciclo também valem como planejados
    for (const inv of estado.investimentos) {
      const feito = estado.lancamentos.filter((l) => l.investimentoId === inv.id && dentro(l.data)).reduce((x, l) => x + l.valor, 0)
      if (feito > 0 && !(aplicarNoCiclo(estado, b, inv.id) >= feito)) b.investimentos![inv.id] = Math.round(feito * 100) / 100
    }
    for (const pd of estado.pendencias.filter((x) => x.tipo === 'devo' && !temParcelaFixa(estado, x.id))) {
      const feito = estado.lancamentos.filter((l) => l.pendenciaId === pd.id && dentro(l.data)).reduce((x, l) => x + l.valor, 0)
      if (feito > 0 && !((b.pendencias[pd.id] ?? 0) >= feito)) b.pendencias[pd.id] = Math.round(feito * 100) / 100
    }
    return b
  })
  const { inicio, fim } = periodoCiclo(estado, ciclo)
  const nome = nomeCiclo(estado, ciclo)
  // Só as metas de juntar dinheiro pedem "quanto separar" (dívida, parcelas e gastar menos já têm o próprio caminho)
  const metasSoltas = !EM_TESTE ? [] : estado.desejos.filter((d) => !d.comprado && !d.investimentoId && ['compra', 'reserva', 'anual', undefined].includes(d.tipo))

  function definir(campo: keyof Omit<Plano, 'revisadoEm' | 'orcamento'>, id: string, texto: string) {
    const v = texto.trim() === '' ? undefined : parseValor(texto)
    if (v !== undefined && !(v >= 0)) return
    setP((x) => { const m = { ...(x[campo] ?? {}) }; if (v === undefined) delete m[id]; else m[id] = v; return { ...x, [campo]: m } })
  }
  const salvar = (final: boolean) => {
    const novo: Plano = { ...p, revisadoEm: final ? hojeISO() : p.revisadoEm }
    atualizar((s) => ({
      ...s,
      planejamentos: { ...s.planejamentos, [ciclo]: { ...novo, orcamento: s.planejamentos[ciclo]?.orcamento ?? novo.orcamento } },
      // O valor do boleto deste ciclo vira o valor padrão da conta para os próximos
      // (conta sem valor fixo continua sem valor fixo: o valor vale só para este ciclo)
      contas: final ? s.contas.map((c) => (p.contas[c.id] !== undefined && !semValorFixo(c) ? { ...c, valor: p.contas[c.id] } : c)) : s.contas,
    }))
  }
  // Linhas já confirmadas: mostram o valor com "Alterar"; o campo só abre quando há diferença
  const [editando, setEditando] = useState<string[]>([])
  const alterar = (k: string) => setEditando((x) => [...x, k])
  const confirmado = (k: string, texto: string, valor: number, campo: React.ReactNode, podeAlterar = true) => editando.includes(k) ? campo : (
    <span className="confirmado"><span className="verde"><Icone n="check" s={14} w={2.8} /></span><span className="sub">{texto}</span><span className="forte">{fmt(valor)}</span>{podeAlterar && <button type="button" className="link" onClick={() => alterar(k)}>Alterar</button>}</span>
  )
  const dentroCiclo = (d: string) => d >= inicio && d <= fim
  const pagoNaConta = (contaId: string, vence?: string) => vence ? contasDoMes(estado, mesDe(vence)).find((x) => x.conta.id === contaId && x.pago) : undefined
  const aplicadoNoCiclo = (invId: string) => Math.round(estado.lancamentos.filter((l) => l.investimentoId === invId && dentroCiclo(l.data)).reduce((t, l) => t + l.valor, 0) * 100) / 100
  const pagoNaPendencia = (pid: string, tipo: 'devo' | 'recebo') => Math.round((tipo === 'devo' ? estado.lancamentos.filter((l) => l.pendenciaId === pid && dentroCiclo(l.data)) : estado.rendas.filter((r) => r.pendenciaId === pid && dentroCiclo(r.data))).reduce((t, x) => t + x.valor, 0) * 100) / 100
  const avancar = () => {
    salvar(false)
    // Primeira vez no Orçamento: tudo marcado e as faixas pela sugestão (histórico ou média do brasileiro)
    if (passo + 1 === P_ORC && !p.orcamento) setP((x) => ({ ...x, orcamento: orcamentoInicial(estado, ciclo) }))
    setPasso(passo + 1)
  }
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
  const tarefasCiclo = EM_TESTE ? tarefasComValor(estado, ciclo) : []
  // Sugestão para o investimento: o que as metas ligadas a ele pedem por mês
  const sugestaoInv = (id: string) => !EM_TESTE ? 0 : Math.round(estado.desejos.filter((d) => !d.comprado && d.investimentoId === id).reduce((t, d) => t + (porMesMeta(estado, d) ?? 0), 0) * 100) / 100
  const contas = estado.contas.filter((c) => c.tipo === 'despesa' && !contaDeEconomia(estado, c)).map((c) => ({ c, vence: c.diaVencimento ? vencimentoNoCiclo(estado, ciclo, c.diaVencimento) : undefined })).sort((a, b) => (a.vence ?? '9').localeCompare(b.vence ?? '9'))
  const faturas = estado.cartoes.map((k) => {
    const vence = k.diaVencimento ? vencimentoNoCiclo(estado, ciclo, k.diaVencimento) : undefined
    return { k, vence, valor: vence ? soma(faturaDoMes(estado, k.id, mesDe(vence))) : 0 }
  })
  // Dívidas parceladas já estão em Contas (a parcela é uma conta fixa)
  const devo = pendenciasAbertas(estado, 'devo').filter((x) => !temParcelaFixa(estado, x.id))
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
                  <div><div className="forte">{t.nome}</div><div className="sub">{med ? `Média dos últimos ciclos: ${fmt(med)}` : t.dia ? `Costuma cair dia ${t.dia}` : ja ? 'Já entrou neste ciclo' : 'Sem histórico'}</div></div>
                  {(() => {
                    const campo = <input className="input" inputMode="decimal" aria-label={`Previsão de ${t.nome}`} placeholder={med ? valorParaCampo(Math.round(med * 100) / 100) : '0,00'}
                      defaultValue={p.entradas[t.id] !== undefined ? valorParaCampo(p.entradas[t.id]) : ''} onBlur={(e) => definir('entradas', t.id, e.target.value)} autoFocus={editando.includes(`e:${t.id}`)} />
                    const prev = p.entradas[t.id]
                    if (ja > 0 && prev !== undefined && ja >= prev) return confirmado(`e:${t.id}`, 'Recebido', ja, campo)
                    if (prev !== undefined && prev > 0) return confirmado(`e:${t.id}`, ja > 0 ? `${fmt(ja)} recebidos de` : 'Previsto', prev, campo)
                    return campo
                  })()}
                </div>
              )
            })}
          </div>
          <p className="sub">Deixe em branco o que você não espera receber neste ciclo.</p>
        </div>
      )}

      {passo === 1 && (
        <div className="plan-passo">
          <p className="muted">Digite o valor de cada conta que já chegou. Conta sem valor fixo que ainda não chegou pode ficar em branco: ela entra na conta quando você informar o valor.</p>
          {contas.length === 0 && <p className="vazio">Nenhuma conta fixa cadastrada. Dá para adicionar em Contas a pagar.</p>}
          <div className="plan-tabela">
            {contas.map(({ c, vence }) => {
              const med = mediaConta(c.id)
              return (
                <div className="plan-linha" key={c.id}>
                  <div><div className="forte">{c.nome}</div><div className="sub">{vence ? `Vence ${dataBR(vence)}` : 'Sem vencimento'}{semValorFixo(c) ? ' · sem valor fixo' : ''}{med ? ` · média paga ${fmt(med)}` : ''}</div></div>
                  {(() => {
                    const campo = <input className="input" inputMode="decimal" aria-label={`Valor de ${c.nome} neste ciclo`} placeholder={semValorFixo(c) ? 'a informar' : '0,00'} autoFocus={editando.includes(`c:${c.id}`)}
                      defaultValue={semValorFixo(c) ? (p.contas[c.id] > 0 ? valorParaCampo(p.contas[c.id]) : '') : valorParaCampo(p.contas[c.id] ?? c.valor)} onBlur={(e) => definir('contas', c.id, e.target.value)} />
                    const paga = pagoNaConta(c.id, vence)
                    if (paga) return confirmado(`c:${c.id}`, 'Paga', paga.valor, campo, false)
                    const v = p.contas[c.id] ?? (semValorFixo(c) ? 0 : c.valor)
                    return v > 0 ? confirmado(`c:${c.id}`, semValorFixo(c) ? 'Valor deste ciclo' : 'Valor fixo', v, campo) : campo
                  })()}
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
                  {(() => {
                    const campo = <input className="input" inputMode="decimal" aria-label={`Quanto pagar a ${x.pessoa} neste ciclo`} placeholder="0,00" autoFocus={editando.includes(`d:${x.id}`)} defaultValue={p.pendencias[x.id] !== undefined ? valorParaCampo(p.pendencias[x.id]) : ''} onBlur={(e) => definir('pendencias', x.id, e.target.value)} />
                    const plan = p.pendencias[x.id] ?? 0, feito = pagoNaPendencia(x.id, 'devo')
                    if (plan > 0) return confirmado(`d:${x.id}`, feito ? `${fmt(feito)} pagos de` : 'Pagar', plan, campo)
                    return feito ? confirmado(`d:${x.id}`, 'Já pago neste ciclo', feito, campo) : campo
                  })()}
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
                  {(() => {
                    const campo = <input className="input" inputMode="decimal" aria-label={`Quanto espera receber de ${x.pessoa} neste ciclo`} placeholder="0,00" autoFocus={editando.includes(`r:${x.id}`)} defaultValue={p.pendencias[x.id] !== undefined ? valorParaCampo(p.pendencias[x.id]) : ''} onBlur={(e) => definir('pendencias', x.id, e.target.value)} />
                    const plan = p.pendencias[x.id] ?? 0, feito = pagoNaPendencia(x.id, 'recebo')
                    if (plan > 0) return confirmado(`r:${x.id}`, feito ? `${fmt(feito)} recebidos de` : 'Receber', plan, campo)
                    return feito ? confirmado(`r:${x.id}`, 'Já recebido neste ciclo', feito, campo) : campo
                  })()}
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
                  <input className="input" inputMode="decimal" aria-label={`Quanto guardar em ${c.nome} neste ciclo`} defaultValue={valorParaCampo(p.contas[c.id] ?? c.valor)} onBlur={(e) => definir('contas', c.id, e.target.value)} />
                </div>
              ))}
            </div>
          </>}
          {estado.investimentos.length > 0 && <>
            <h3 className="plan-sub">Investimentos</h3>
            {economias.length > 0 && <p className="nota" style={{ margin: 0 }}>Suas contas fixas de economia somam {fmt(economias.reduce((t, c) => t + (p.contas[c.id] ?? c.valor), 0))} e contam só aqui, no investimento onde o dinheiro vai.</p>}
            <div className="plan-tabela">
              {estado.investimentos.map((x) => (
                <div className="plan-linha" key={x.id}>
                  <div><div className="forte">{x.nome}</div><div className="sub">Saldo {fmt(saldoInvestimento(estado, x.id))}{x.meta ? ` · meta ${fmt(x.meta)}` : ''}{estado.desejos.filter((d) => !d.comprado && d.investimentoId === x.id).map((d) => ` · guarda a meta "${d.nome}"${porMesMeta(estado, d) ? ` (${fmt(porMesMeta(estado, d)!)}/mês)` : ''}`).join('')}</div></div>
                  {(() => {
                    const campo = <input className="input" inputMode="decimal" aria-label={`Quanto aplicar em ${x.nome} neste ciclo`} autoFocus={editando.includes(`i:${x.id}`)} placeholder={sugestaoInv(x.id) ? valorParaCampo(sugestaoInv(x.id)) : '0,00'} defaultValue={aplicarNoCiclo(estado, p, x.id) ? valorParaCampo(aplicarNoCiclo(estado, p, x.id)) : ''} onBlur={(e) => definir('investimentos', x.id, e.target.value)} />
                    const plan = aplicarNoCiclo(estado, p, x.id), feito = aplicadoNoCiclo(x.id)
                    if (plan > 0) return confirmado(`i:${x.id}`, feito ? `${fmt(feito)} aplicados de` : 'Aplicar', plan, campo)
                    return feito ? confirmado(`i:${x.id}`, 'Já aplicado neste ciclo', feito, campo) : campo
                  })()}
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

      {passo === P_ORC && p.orcamento && (
        <div className="plan-passo">
          <p className="sub" style={{ margin: 0 }}>
            Divida a sobra prevista entre os gastos do dia a dia. As faixas somam 100%: mexeu numa, as outras se ajustam.
            Desmarque o que você não pretende gastar neste ciclo. Contas fixas, dívidas e aportes já saíram antes.
          </p>
          <div className="orc-topo">
            <span className="sub">Sobra prevista para dividir</span>
            <span className="forte" style={{ color: r.sobra > 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(Math.max(0, r.sobra))}</span>
            <span className="sub">{preCalculo(estado, ciclo, p.orcamento.desmarcadas).fonte === 'historico' ? 'Sugestão pelo que você costuma gastar em cada grupo' : 'Sugestão inicial pela média do brasileiro (IBGE); depois o app usa o seu gasto'}</span>
            <button type="button" className="link" onClick={() => setP((x) => ({ ...x, orcamento: orcamentoInicial(estado, ciclo) }))}>Voltar à sugestão</button>
          </div>
          {r.sobra <= 0 && <p className="nota" style={{ margin: 0 }}>As saídas previstas já passam das entradas: não sobra nada para dividir neste ciclo.</p>}
          <EditorOrcamento ciclo={ciclo} orc={p.orcamento} sobra={r.sobra} onChange={(o) => setP((x) => ({ ...x, orcamento: o }))} />
        </div>
      )}

      {passo === P_RES && (
        <div className="plan-passo">
          <div className="plan-resumo">
            <div><span className="sub">Deve entrar</span><span className="forte verde">{fmt(r.entra)}</span><span className="sub">{fmt(r.entradas)} de entradas{r.recebo ? ` + ${fmt(r.recebo)} de quem te deve` : ''}</span></div>
            <div><span className="sub">Deve sair</span><span className="forte vermelho">{fmt(r.sai)}</span><span className="sub">{fmt(r.contas)} contas · {fmt(r.faturas)} faturas{r.tarefas ? ` · ${fmt(r.tarefas)} tarefas` : ''}{r.devo ? ` · ${fmt(r.devo)} dívidas` : ''}{r.investir ? ` · ${fmt(r.investir)} investimentos` : ''}{r.metas ? ` · ${fmt(r.metas)} metas` : ''}</span></div>
            <div><span className="sub">Sobra prevista</span><span className="forte" style={{ color: r.sobra >= 0 ? 'var(--yel)' : 'var(--red-txt)' }}>{fmt(r.sobra)}</span><span className="sub">{r.sobra >= 0 ? `Cerca de ${fmt(r.porSemana)} por semana para mercado, lazer e o resto` : 'As saídas previstas passam das entradas'}</span></div>
          </div>
          {EM_TESTE && <p className="sub" style={{ margin: 0 }}>Para dividir a sobra entre os gastos que você pretende ter, use a aba <span className="forte">Orçamento</span>.</p>}
          {r.aInformar.length > 0 && <p className="nota" style={{ margin: 0 }}>Ainda sem valor neste ciclo: {r.aInformar.join(', ')}. Essas contas não entram em "Deve sair" até você informar o valor.</p>}
          <p className="sub">Os gastos do dia a dia (mercado, comer fora, lazer…) saem da sobra. Dá para revisar o planejamento a qualquer momento pelo painel.</p>
        </div>
      )}

      <div className="pa-rodape plan-rodape">
        {passo > 0 ? <button className="btn" onClick={() => setPasso(passo - 1)}>Voltar</button> : <span />}
        {passo < P_RES ? <button className="btn red" onClick={avancar}>Continuar</button> : <button className="btn red" onClick={concluir}>Concluir planejamento</button>}
      </div>
    </Janela>
  )
}
