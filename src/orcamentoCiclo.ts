import type { Estado, Grupo, ItemOrcamento } from './types'
import { gastoNoCiclo, type GrupoOrc } from './orcamento'
import { GRUPOS } from './types'

/** Gastos planejados do ciclo (orçamento livre). */
export const itensDoCiclo = (e: Estado, ciclo: string): ItemOrcamento[] => e.planejamentos[ciclo]?.orcamento?.itens ?? []

/** Quanto do orçamento do ciclo ainda falta gastar: o planejado menos o que já foi gasto em cada categoria (sem passar do planejado dela). */
export function faltaDoOrcamento(e: Estado, ciclo: string): { planejado: number; falta: number } {
  const itens = itensDoCiclo(e, ciclo)
  if (!itens.length) return { planejado: 0, falta: 0 }
  const gasto = gastoNoCiclo(e, ciclo)
  const porCat: Record<string, number> = {}
  for (const i of itens) porCat[i.categoriaId] = (porCat[i.categoriaId] ?? 0) + i.valor
  const planejado = Object.values(porCat).reduce((t, v) => t + v, 0)
  const gastoPlanejado = Object.entries(porCat).reduce((t, [id, v]) => t + Math.min(gasto[id] ?? 0, v), 0)
  return { planejado: Math.round(planejado * 100) / 100, falta: Math.round(Math.max(0, planejado - gastoPlanejado) * 100) / 100 }
}

/**
 * Orçamento livre do ciclo, somado por categoria e por grupo, com o gasto do ciclo (null se nada foi planejado).
 * Usado pelo painel, pelos avisos e pelo Orçamento × Atual do Resumo do ano.
 */
export function orcamentoDoCiclo(e: Estado, ciclo: string): GrupoOrc[] | null {
  const itens = itensDoCiclo(e, ciclo).filter((i) => i.valor > 0)
  if (!itens.length) return null
  const gasto = gastoNoCiclo(e, ciclo)
  const cat = Object.fromEntries(e.categorias.map((c) => [c.id, c]))
  const porCat: Record<string, number> = {}
  for (const i of itens) porCat[i.categoriaId] = (porCat[i.categoriaId] ?? 0) + i.valor
  const out: GrupoOrc[] = []
  for (const g of GRUPOS as Grupo[]) {
    const cats = Object.entries(porCat).filter(([id]) => (cat[id]?.grupo ?? 'Diversos') === g)
      .map(([id, valor]) => ({ id, nome: cat[id]?.nome ?? 'Sem categoria', marcada: true, pct: 0, valor: Math.round(valor * 100) / 100, gasto: gasto[id] ?? 0 }))
    if (!cats.length) continue
    const valor = cats.reduce((t, c) => t + c.valor, 0)
    out.push({ g, pct: 0, valor, gasto: cats.reduce((t, c) => t + c.gasto, 0), cats })
  }
  return out
}

/** Teto de cada categoria planejada no ciclo (id -> valor e gasto). */
export function tetosDoCiclo(e: Estado, ciclo: string): Record<string, { valor: number; gasto: number }> {
  const out: Record<string, { valor: number; gasto: number }> = {}
  for (const g of orcamentoDoCiclo(e, ciclo) ?? []) for (const c of g.cats) out[c.id] = { valor: c.valor, gasto: c.gasto }
  return out
}
