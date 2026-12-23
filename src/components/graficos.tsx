import { useState } from 'react'
import type { Estado, Grupo, Renda } from '../types'
import { EM_TESTE } from '../recursos'
import { fmt } from '../util'

// Cores por grupo (validadas para fundo escuro e daltonismo). A cor segue o grupo, nunca a posição.
export const COR_GRUPO: Record<Grupo, string> = {
  Moradia: '#eb6263',
  'Vida diária': '#338ced',
  Entretenimento: '#d28e05',
  Economias: '#00a888',
  Obrigações: '#9887ef',
  Diversos: '#e24d8b',
}

/** Cores dos tipos de entrada, na ordem em que aparecem em Ajustes (validadas para fundo escuro). */
export const COR_RENDA = ['#00a888', '#338ced', '#d28e05', '#e24d8b', '#9887ef', '#eb6263']

export interface Fatia { id: string; nome: string; valor: number; cor: string }

/** Fonte do valor central: diminui para caber no furo da rosca (≈ 96 unidades de largura). */
const tamanhoValor = (t: string) => Math.min(17, 96 / (t.length * 0.58))

/** Rosca com o total no centro; passar o mouse mostra a fatia no centro. */
export function Rosca({ fatias, total, rotulo }: { fatias: Fatia[]; total: number; rotulo: string }) {
  const [ativa, setAtiva] = useState<string | null>(null)
  const R = 80, r = 54, C = 100
  const soma = fatias.reduce((s, f) => s + f.valor, 0) || 1
  const gap = fatias.length > 1 ? 0.012 : 0 // pequeno espaço entre as fatias
  let a0 = -Math.PI / 2
  const arcos = fatias.map((f) => {
    const ang = (f.valor / soma) * Math.PI * 2
    const ini = a0 + gap / 2, fim = a0 + ang - gap / 2
    a0 += ang
    const p = (a: number, raio: number) => `${C + raio * Math.cos(a)} ${C + raio * Math.sin(a)}`
    const grande = fim - ini > Math.PI ? 1 : 0
    const d = fatias.length === 1
      ? `M ${C} ${C - R} A ${R} ${R} 0 1 1 ${C - 0.01} ${C - R} L ${C - 0.01} ${C - r} A ${r} ${r} 0 1 0 ${C} ${C - r} Z`
      : `M ${p(ini, R)} A ${R} ${R} 0 ${grande} 1 ${p(fim, R)} L ${p(fim, r)} A ${r} ${r} 0 ${grande} 0 ${p(ini, r)} Z`
    return { f, d }
  })
  const sel = fatias.find((f) => f.id === ativa)
  return (
    <svg viewBox="0 0 200 200" className="rosca" role="img" aria-label={`${rotulo}: ${fmt(total)}`}>
      {fatias.length === 0 && <circle cx={C} cy={C} r={(R + r) / 2} fill="none" stroke="var(--surf2)" strokeWidth={R - r} />}
      {arcos.map(({ f, d }) => (
        <path key={f.id} d={d} fill={f.cor} opacity={ativa && ativa !== f.id ? 0.35 : 1}
          onMouseEnter={() => setAtiva(f.id)} onMouseLeave={() => setAtiva(null)} style={{ transition: 'opacity .15s', cursor: 'default' }}>
          <title>{`${f.nome}: ${fmt(f.valor)} (${Math.round((f.valor / soma) * 100)}%)`}</title>
        </path>
      ))}
      <text x={C} y={C - 8} textAnchor="middle" className="rosca-rot">{sel ? sel.nome : rotulo}</text>
      <text x={C} y={C + 14} textAnchor="middle" className="rosca-val" style={{ fontSize: tamanhoValor(fmt(sel ? sel.valor : total)) }}>{fmt(sel ? sel.valor : total)}</text>
      {sel && <text x={C} y={C + 32} textAnchor="middle" className="rosca-rot">{Math.round((sel.valor / soma) * 100)}%</text>}
    </svg>
  )
}

export interface PontoMes { mes: string; rotulo: string; renda: number; despesa: number }

/** Barras lado a lado por mês: renda x despesas. Uma escala só. */
export function BarrasMensais({ dados, atual }: { dados: PontoMes[]; atual: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const max = Math.max(1, ...dados.flatMap((d) => [d.renda, d.despesa]))
  const H = 150
  return (
    <div className="barras">
      <div className="barras-area" style={{ height: H }}>
        {[0.5, 1].map((g) => <div key={g} className="barras-grade" style={{ bottom: `${g * 100}%` }} />)}
        {dados.map((d) => (
          <div key={d.mes} className={`barras-col${d.mes === atual ? ' atual' : ''}`} onMouseEnter={() => setHover(d.mes)} onMouseLeave={() => setHover(null)}>
            <div className="barras-par">
              <div className="barra-v renda" style={{ height: `${(d.renda / max) * 100}%` }} />
              <div className="barra-v despesa" style={{ height: `${(d.despesa / max) * 100}%` }} />
            </div>
            {hover === d.mes && (
              <div className="dica" role="tooltip">
                <strong>{d.rotulo}</strong>
                <span><i className="ponto renda" />Renda {fmt(d.renda)}</span>
                <span><i className="ponto despesa" />Despesas {fmt(d.despesa)}</span>
                <span className="muted">Sobrou {fmt(d.renda - d.despesa)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="barras-eixo">{dados.map((d) => <span key={d.mes} className={d.mes === atual ? 'forte' : ''}>{d.rotulo}</span>)}</div>
      <div className="legenda"><span><i className="ponto renda" />Renda</span><span><i className="ponto despesa" />Despesas</span></div>
    </div>
  )
}

/**
 * Fatias de "De onde veio o dinheiro" por tipo de entrada. Cada tipo usado tem a sua cor, pela ordem em Ajustes;
 * do 7º em diante vai para "Outras entradas". Na 1.2 (em teste), resgates de investimento e acertos de quem
 * devia têm sempre nome e cor próprios, e "Outras entradas" diz quais tipos estão dentro.
 */
const ESPECIAIS: Record<string, string> = { 'resgate-investimento': '#7fb3ff', 'valores-recebidos': '#c792ea' }
export function fatiasDeRenda(e: Estado, rendas: Renda[]) {
  const especial = (id?: string) => EM_TESTE && !!id && id in ESPECIAIS
  const tiposUsados = e.tiposEntrada.filter((t) => !especial(t.id) && e.rendas.some((r) => r.tipoId === t.id))
  const ordem = Object.fromEntries(tiposUsados.map((t, i) => [t.id, i]))
  const nomeTipo = Object.fromEntries(e.tiposEntrada.map((t) => [t.id, t.nome]))
  const chave = (id?: string) => (especial(id) ? id! : id && ordem[id] !== undefined && ordem[id] < COR_RENDA.length ? id : 'outras')
  const porTipo: Record<string, number> = {}
  const dentroOutras: Record<string, number> = {}
  for (const r of rendas) {
    const k = chave(r.tipoId)
    porTipo[k] = (porTipo[k] ?? 0) + r.valor
    if (k === 'outras') { const n = (r.tipoId && nomeTipo[r.tipoId]) || r.descricao || 'Sem tipo'; dentroOutras[n] = (dentroOutras[n] ?? 0) + r.valor }
  }
  const detalhe = Object.entries(dentroOutras).sort((a, b) => b[1] - a[1]).map(([n, v]) => `${n} ${fmt(v)}`).join(' · ')
  return Object.entries(porTipo).map(([id, valor]) => ({
    id, valor,
    nome: id === 'outras' ? (EM_TESTE && Object.keys(dentroOutras).length === 1 ? Object.keys(dentroOutras)[0] : 'Outras entradas') : nomeTipo[id] ?? '',
    detalhe: id === 'outras' && EM_TESTE && Object.keys(dentroOutras).length > 1 ? detalhe : undefined,
    cor: id === 'outras' ? '#8B9099' : ESPECIAIS[id] && especial(id) ? ESPECIAIS[id] : COR_RENDA[ordem[id]],
    ordem: id === 'outras' ? 99 : especial(id) ? 50 : ordem[id],
  }))
}
