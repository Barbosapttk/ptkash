import { cicloAtual, nomeCiclo, periodoCiclo, useStore } from '../store'
import type { Estado } from '../types'
import { dataBR, fmt, hojeISO, somaMes } from '../util'
import { avisosDe } from './CentralAvisos'
import { resumoDoPlano } from './PlanejarCiclo'
import { Icone } from './ui'
import { usePagarConta } from './PagarConta'
import { EM_TESTE } from '../recursos'

const r2 = (n: number) => Math.round(n * 100) / 100
const somaDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

/** Como foi um ciclo: o previsto no planejamento contra o que aconteceu de fato. */
export function balancoDoCiclo(e: Estado, ciclo: string) {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const dentro = (d: string) => d >= inicio && d <= fim
  const plano = e.planejamentos[ciclo]
  const previsto = plano ? resumoDoPlano(e, ciclo, plano) : null
  const entrou = r2(e.rendas.filter((r) => dentro(r.data) && !r.investimentoId).reduce((s, r) => s + r.valor, 0))
  const gastou = r2(e.lancamentos.filter((l) => dentro(l.data) && !l.investimentoId).reduce((s, l) => s + l.valor, 0))
  const guardou = r2(e.lancamentos.filter((l) => dentro(l.data) && l.investimentoId).reduce((s, l) => s + l.valor, 0) - e.rendas.filter((r) => dentro(r.data) && r.investimentoId).reduce((s, r) => s + r.valor, 0))
  const tarefas = e.planos.filter((p) => p.feito && p.feitoEm && dentro(p.feitoEm)).length
  return { inicio, fim, previsto, entrou, gastou, guardou, tarefas }
}

/** Nos primeiros 10 dias de um ciclo: como foi o anterior (se ele foi planejado). Fecha com "Entendi". */
export function ResumoCicloAnterior() {
  const { estado, atualizar, abrirModal } = useStore()
  const hoje = hojeISO()
  const atual = cicloAtual(estado), anterior = somaMes(atual, -1)
  const chave = `resumo-ciclo:${anterior}`
  if (!estado.planejamentos[anterior]?.revisadoEm || (estado.avisos?.lidos ?? []).includes(chave)) return null
  if (hoje > somaDias(periodoCiclo(estado, atual).inicio, 9)) return null
  const b = balancoDoCiclo(estado, anterior)
  const p = b.previsto!
  const dif = (real: number, prev: number, maiorMelhor: boolean) => {
    const d = r2(real - prev)
    if (Math.abs(d) < 1) return <span className="sub">igual ao previsto</span>
    const bom = maiorMelhor ? d > 0 : d < 0
    return <span className={`sub ${bom ? 'verde' : 'vermelho'}`}>{d > 0 ? '+' : '−'}{fmt(Math.abs(d))} do previsto</span>
  }
  const fechar = () => atualizar((s) => ({ ...s, avisos: { ...(s.avisos ?? {}), lidos: [...(s.avisos?.lidos ?? []), chave] } }))
  return (
    <section className="card balanco-ciclo">
      <div className="card-head"><h2>Como foi o ciclo {nomeCiclo(estado, anterior)}</h2><button className="icone-btn" aria-label="Fechar o resumo do ciclo" onClick={fechar}><Icone n="x" s={14} /></button></div>
      <div className="balanco-grade">
        <div><span className="label">Entrou</span><span className="forte">{fmt(b.entrou)}</span>{dif(b.entrou, p.entra, true)}</div>
        <div><span className="label">Gastos lançados</span><span className="forte">{fmt(b.gastou)}</span><span className="sub">compras, contas e faturas pagas no período</span></div>
        <div><span className="label">Guardado</span><span className="forte">{fmt(b.guardou)}</span>{p.investir ? dif(b.guardou, p.investir, true) : <span className="sub">aportes menos resgates</span>}</div>
        {EM_TESTE && <div><span className="label">Tarefas feitas</span><span className="forte">{b.tarefas}</span><span className="sub">de {dataBR(b.inicio).slice(0, 5)} a {dataBR(b.fim).slice(0, 5)}</span></div>}
      </div>
      <div className="sub">Planejado: entrar {fmt(p.entra)}, sair {fmt(p.sai)}, sobrar {fmt(p.sobra)}.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {!estado.planejamentos[atual]?.revisadoEm && <button className="btn red peq" onClick={() => abrirModal(`planejar:${atual}`)}>Planejar o ciclo {nomeCiclo(estado, atual)}</button>}
        <button className="btn peq" onClick={fechar}>Entendi</button>
      </div>
    </section>
  )
}

/** Uma faixa no topo do painel com o que é mais urgente agora (só quando há algo urgente). */
export function PrioridadeAgora() {
  const { estado, irPara } = useStore()
  const { pagar, janela } = usePagarConta()
  const lidos = new Set(estado.avisos?.lidos ?? [])
  const a = avisosDe(estado).find((x) => x.nivel === 'urgente' && !lidos.has(x.id))
  if (!a) return null
  return (
    <section className="aviso atrasado prioridade-agora" aria-label="Prioridade agora">
      {janela}
      <Icone n={a.icone} s={18} />
      <span className="aviso-txt"><strong>Prioridade agora:</strong> {a.titulo} · {a.texto}</span>
      {a.conta ? <button className="btn peq" onClick={() => pagar(a.conta!)}><Icone n="check" s={14} w={2.8} /> Paguei</button>
        : a.ir && <button className="btn peq" onClick={() => irPara(a.ir!)}>Ver</button>}
    </section>
  )
}
