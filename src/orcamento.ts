// Orçamento do ciclo (versão 1.2 "Money for Nothing", em teste).
// A sobra prevista do planejamento é dividida entre os grupos do dia a dia por faixas que somam 100%.
// Dentro de cada grupo, o valor vai igual para as categorias marcadas (ou pelas faixas da aba Orçamentos).
// Só porcentagens são guardadas: se a sobra muda numa revisão, os valores se recalculam sozinhos.
import { GRUPOS, type Estado, type Grupo, type Orcamento } from './types'
import { mediaPorCategoria, parcelaDe, periodoCiclo, qtdAntecipadas } from './store'
import { somaMes } from './util'

/** Grupos que entram no orçamento: Moradia e Obrigações são contas fixas; Economias são os aportes, decididos antes. */
export const GRUPOS_ORC: Grupo[] = GRUPOS.filter((g) => !['Moradia', 'Obrigações', 'Economias'].includes(g))

/**
 * Ponto de partida do primeiro ciclo, sem histórico: a média do brasileiro (IBGE, POF 2017-2018,
 * despesa de consumo média mensal familiar), sem habitação e educação, reescalada para os grupos do orçamento:
 * Vida diária = alimentação 17,5 + transporte 18,1 + saúde 8,0 + vestuário 4,3 + higiene 3,6 + serviços pessoais 1,3;
 * Entretenimento = recreação e cultura 2,6 + fumo 0,5; Diversos = despesas diversas 3,0.
 */
export const MEDIA_BRASIL: Partial<Record<Grupo, number>> = { 'Vida diária': 90, Entretenimento: 5, Diversos: 5 }

const r2 = (n: number) => Math.round(n * 100) / 100

/**
 * Categorias que podem entrar no orçamento, por grupo. Ficam de fora as categorias de contas fixas
 * (ex.: academia com conta todo mês): elas já saem na etapa Contas e seriam contadas duas vezes.
 */
export function categoriasDoOrcamento(e: Estado) {
  const deContaFixa = new Set(e.contas.filter((c) => c.tipo === 'despesa' && c.categoriaId).map((c) => c.categoriaId!))
  return GRUPOS_ORC.map((g) => ({ g, cats: e.categorias.filter((c) => c.grupo === g && !deContaFixa.has(c.id)) })).filter((x) => x.cats.length > 0)
}

/** Deixa as porcentagens das chaves ativas somando 100 (sem valor: divide igual). */
export function normalizar(pcts: Record<string, number | undefined>, ativos: string[]): Record<string, number> {
  if (!ativos.length) return {}
  const soma = ativos.reduce((t, k) => t + Math.max(0, pcts[k] ?? 0), 0)
  if (soma <= 0) return Object.fromEntries(ativos.map((k) => [k, 100 / ativos.length]))
  return Object.fromEntries(ativos.map((k) => [k, (Math.max(0, pcts[k] ?? 0) / soma) * 100]))
}

/** Puxou uma faixa: ela fica com o novo valor e as outras dividem o resto na proporção em que estavam. */
export function ajustarFaixa(pcts: Record<string, number>, ativos: string[], chave: string, novo: number): Record<string, number> {
  const v = Math.min(100, Math.max(0, novo))
  const outros = ativos.filter((k) => k !== chave)
  if (!outros.length) return { [chave]: 100 }
  const somaOutros = outros.reduce((t, k) => t + (pcts[k] ?? 0), 0)
  const out: Record<string, number> = { [chave]: v }
  for (const k of outros) out[k] = somaOutros > 0 ? ((pcts[k] ?? 0) / somaOutros) * (100 - v) : (100 - v) / outros.length
  return out
}

/** Sugestão das faixas: pelo que a pessoa costuma gastar em cada grupo; sem histórico, pela média do brasileiro. */
export function preCalculo(e: Estado, ciclo: string, desmarcadas: string[] = []): { grupos: Partial<Record<Grupo, number>>; fonte: 'historico' | 'ibge' } {
  const ativos = gruposAtivos(e, desmarcadas)
  const { media, meses } = mediaPorCategoria(e, ciclo)
  const grupoDe = Object.fromEntries(categoriasDoOrcamento(e).flatMap((x) => x.cats.map((c) => [c.id, c.grupo])))
  const porGrupo: Record<string, number> = {}
  for (const [id, v] of Object.entries(media)) if (!desmarcadas.includes(id) && ativos.includes(grupoDe[id])) porGrupo[grupoDe[id]] = (porGrupo[grupoDe[id]] ?? 0) + v
  const temHistorico = meses.length > 0 && Object.values(porGrupo).some((v) => v > 0)
  return { grupos: normalizar(temHistorico ? porGrupo : MEDIA_BRASIL, ativos), fonte: temHistorico ? 'historico' : 'ibge' }
}

/** Grupos com pelo menos uma categoria marcada. */
export function gruposAtivos(e: Estado, desmarcadas: string[]): Grupo[] {
  return categoriasDoOrcamento(e).filter((x) => x.cats.some((c) => !desmarcadas.includes(c.id))).map((x) => x.g)
}

/** Orçamento novo para o ciclo (tudo marcado, faixas pela sugestão). */
export function orcamentoInicial(e: Estado, ciclo: string): Orcamento {
  return { grupos: preCalculo(e, ciclo).grupos, desmarcadas: [] }
}

/** Gasto do ciclo por categoria: pela data da compra; parcela conta no mês em que cai. Contas fixas ficam de fora. */
export function gastoNoCiclo(e: Estado, ciclo: string): Record<string, number> {
  const { inicio, fim } = periodoCiclo(e, ciclo)
  const out: Record<string, number> = {}
  for (const l of e.lancamentos) {
    // Contas fixas, aportes, dívidas e parcelamento de fatura não são gastos do dia a dia
    if (l.contaId || l.investimentoId || l.pendenciaId || l.acordo) continue
    const n = Math.max(1, l.parcelas ?? 1) - qtdAntecipadas(l)
    // Parcelas antecipadas: contam no dia da antecipação, pelo valor pago
    for (const a of l.antecipadas ?? []) if (a.data >= inicio && a.data <= fim) out[l.categoriaId] = r2((out[l.categoriaId] ?? 0) + a.valor)
    for (let i = 0; i < n; i++) {
      const d = i === 0 ? l.data : somaMesData(l.data, i)
      if (d > fim) break
      if (d >= inicio) out[l.categoriaId] = r2((out[l.categoriaId] ?? 0) + parcelaDe(l, i))
    }
  }
  return out
}
const somaMesData = (iso: string, n: number) => { const m = somaMes(iso.slice(0, 7), n); const ult = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate(); return `${m}-${String(Math.min(Number(iso.slice(8, 10)), ult)).padStart(2, '0')}` }

export interface LinhaOrc { id: string; nome: string; marcada: boolean; pct: number; valor: number; gasto: number }
export interface GrupoOrc { g: Grupo; pct: number; valor: number; gasto: number; cats: LinhaOrc[] }

/** Valores do orçamento a partir da sobra: grupo = sobra × %, categoria = valor do grupo × % dentro dele. */
export function montarOrcamento(e: Estado, ciclo: string, orc: Orcamento, sobra: number): GrupoOrc[] {
  const base = Math.max(0, sobra)
  const ativos = gruposAtivos(e, orc.desmarcadas)
  const pg = normalizar(orc.grupos, ativos)
  const gasto = gastoNoCiclo(e, ciclo)
  return categoriasDoOrcamento(e).map(({ g, cats }) => {
    const valorG = r2((base * (pg[g] ?? 0)) / 100)
    const marcadas = cats.filter((c) => !orc.desmarcadas.includes(c.id)).map((c) => c.id)
    const pc = normalizar(Object.fromEntries(marcadas.map((id) => [id, orc.categorias?.[id]])), marcadas)
    // Sem faixas definidas dentro do grupo: divide igual
    const semFaixa = marcadas.every((id) => orc.categorias?.[id] === undefined)
    const linhas = cats.map((c) => {
      const marcada = marcadas.includes(c.id)
      const pct = !marcada ? 0 : semFaixa ? 100 / marcadas.length : pc[c.id]
      return { id: c.id, nome: c.nome, marcada, pct, valor: r2((valorG * pct) / 100), gasto: gasto[c.id] ?? 0 }
    })
    return { g, pct: pg[g] ?? 0, valor: valorG, gasto: r2(linhas.reduce((t, x) => t + x.gasto, 0)), cats: linhas }
  })
}
