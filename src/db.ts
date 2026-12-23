import { createClient } from '@supabase/supabase-js'
import type { Conta, Estado, Lancamento, Orcamento, Pendencia } from './types'

// A chave "publishable" é pública por natureza: quem protege os dados são as regras (RLS) do banco.
const SUPA_URL = import.meta.env?.VITE_SUPABASE_URL ?? 'https://twmcsppxjlbnynebauoh.supabase.co'
const SUPA_CHAVE = import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_eGcqvaXiiABarD0HvIm2yg_RIbOXVL6'
export const supabase = createClient(SUPA_URL, SUPA_CHAVE)

type Linha = Record<string, unknown>
const n = (v: unknown) => (v === null || v === undefined ? undefined : Number(v))

// ---------- Estado <-> linhas das tabelas ----------
// Cada coleção vira um mapa chave -> linha, para comparar antes/depois e mandar só o que mudou.
export const TABELAS = ['categorias', 'tipos_entrada', 'cartoes', 'recorrentes', 'contas', 'lancamentos', 'rendas', 'orcamentos', 'desejos', 'planos', 'pendencias', 'planejamentos', 'preferencias', 'investimentos'] as const
export type Tabela = (typeof TABELAS)[number]

export function paraLinhas(e: Estado, uid: string): Record<Tabela, Map<string, Linha>> {
  const m = <T,>(xs: T[], chave: (x: T) => string, linha: (x: T) => Linha) =>
    new Map(xs.map((x) => [chave(x), { user_id: uid, ...linha(x) }]))
  const orc = Object.entries(e.orcamentos).flatMap(([mes, cats]) => Object.entries(cats).map(([categoria_id, valor]) => ({ mes, categoria_id, valor })))
  return {
    categorias: m(e.categorias, (c) => c.id, (c) => ({ id: c.id, nome: c.nome, grupo: c.grupo })),
    tipos_entrada: m(e.tiposEntrada, (t) => t.id, (t) => ({ id: t.id, nome: t.nome, fixa: t.fixa, valor_previsto: t.valorPrevisto ?? null, dia: t.dia ?? null })),
    cartoes: m(e.cartoes, (c) => c.id, (c) => ({ id: c.id, nome: c.nome, cor: c.cor, limite: c.limite ?? null, dia_fechamento: c.diaFechamento ?? null, dia_vencimento: c.diaVencimento ?? null })),
    recorrentes: m(e.recorrentes, (x) => x.id, (x) => ({ id: x.id, cartao_id: x.cartaoId, descricao: x.descricao, valor: x.valor, categoria_id: x.categoriaId, inicio: x.inicio, fim: x.fim ?? null, dia: x.dia ?? null })),
    contas: m(e.contas, (c) => c.id, (c) => ({ id: c.id, nome: c.nome, valor: c.valor, dia_vencimento: c.diaVencimento ?? null, tipo: c.tipo, categoria_id: c.categoriaId ?? null, cartao_id: c.cartaoId ?? null, faturas_pagas: c.faturasPagas, pagas_em: c.pagasEm ?? null, ...(c.pendenciaId ? { pendencia_id: c.pendenciaId } : {}), movimentos: c.antecipacoes?.length || c.acordos?.length ? { antecipacoes: c.antecipacoes ?? [], acordos: c.acordos ?? [] } : null })),
    lancamentos: m(e.lancamentos, (l) => l.id, (l) => ({ id: l.id, data: l.data, valor: l.valor, descricao: l.descricao, categoria_id: l.categoriaId, pagamento: l.pagamento, cartao_id: l.cartaoId ?? null, parcelas: l.parcelas ?? 1, foto_id: l.fotoId ?? null, conta_id: l.contaId ?? null, anterior: !!l.anterior, pendencia_id: l.pendenciaId ?? null, investimento_id: l.investimentoId ?? null, ajustes_parcela: l.ajustesParcela && Object.keys(l.ajustesParcela).length ? l.ajustesParcela : null, cartao_extra: l.acordo || l.antecipadas?.length ? { acordo: l.acordo ?? null, antecipadas: l.antecipadas ?? null } : null })),
    rendas: m(e.rendas, (r) => r.id, (r) => ({ id: r.id, data: r.data, descricao: r.descricao, valor: r.valor, tipo_id: r.tipoId ?? null, pendencia_id: r.pendenciaId ?? null, investimento_id: r.investimentoId ?? null })),
    orcamentos: m(orc, (o) => `${o.mes}|${o.categoria_id}`, (o) => o),
    desejos: m(e.desejos, (d) => d.id, (d) => ({ id: d.id, nome: d.nome, preco: d.preco, guardado: d.guardado, prioridade: d.prioridade, comprado: d.comprado, data_alvo: d.dataAlvo ?? null, investimento_id: d.investimentoId ?? null, extra: extraMeta(d) })),
    planos: m(e.planos, (p) => p.id, (p) => ({ id: p.id, titulo: p.titulo, prazo: p.prazo, data: p.data ?? null, hora: p.hora ?? null, obs: p.obs ?? null, criado_em: p.criadoEm, feito: p.feito, repete: p.repete ?? null, serie: p.serie ?? null, valor: p.valor ?? null, categoria_id: p.categoriaId ?? null, lancamento_id: p.lancamentoId ?? null, extra: extraPlano(p) })),
    pendencias: m(e.pendencias, (p) => p.id, (p) => ({ id: p.id, tipo: p.tipo, pessoa: p.pessoa, descricao: p.descricao ?? null, valor: p.valor, criada_em: p.criadaEm, obs: p.obs ?? null, perdoado: p.perdoado ?? null })),
    planejamentos: m(Object.entries(e.planejamentos), ([c]) => c, ([ciclo, p]) => ({ ciclo, entradas: p.entradas, contas: p.contas, pendencias: p.pendencias, investimentos: p.investimentos ?? {}, metas: p.metas ?? {}, ...(p.orcamento ? { orcamento: p.orcamento } : {}), revisado_em: p.revisadoEm ?? null })),
    // Uma linha por usuário: dia do ciclo e se o primeiro acesso já foi feito
    preferencias: m(e.diaCiclo || e.configurado !== undefined || e.taxas || e.conferencia || e.avisos || e.saldoConta ? [e] : [], () => uid, (x) => ({ dia_ciclo: x.diaCiclo ?? null, configurado: x.configurado ?? null, taxas: x.taxas ?? null, conferencia: x.conferencia ?? null, extra: x.avisos || x.saldoConta ? { ...(x.avisos ? { avisos: x.avisos } : {}), ...(x.saldoConta ? { saldoConta: x.saldoConta } : {}) } : null })),
    investimentos: m(e.investimentos, (i) => i.id, (i) => ({ id: i.id, nome: i.nome, tipo: i.tipo, instituicao: i.instituicao ?? null, meta: i.meta ?? null, obs: i.obs ?? null, saldos: i.saldos, rendimento: i.rendimento ?? null })),
  }
}

/** Lê os dados da conta. Devolve null quando a conta ainda não tem nada (conta nova). */
export async function carregar(): Promise<Estado | null> {
  const res = await Promise.all(TABELAS.map((t) => supabase.from(t).select('*')))
  const erro = res.find((r) => r.error)?.error
  if (erro) throw new Error(erro.message)
  const [cat, tip, car, rec, con, lan, ren, orc, des, pla, pen, plj, pref, inv] = res.map((r) => (r.data ?? []) as Linha[])
  if (res.every((r) => !r.data?.length)) return null
  const orcamentos: Estado['orcamentos'] = {}
  for (const o of orc) (orcamentos[o.mes as string] ??= {})[o.categoria_id as string] = Number(o.valor)
  return {
    versao: 2,
    configurado: pref[0]?.configurado === null || pref[0]?.configurado === undefined ? undefined : !!pref[0].configurado,
    categorias: cat.map((c) => ({ id: c.id as string, nome: c.nome as string, grupo: c.grupo as Estado['categorias'][0]['grupo'] })),
    tiposEntrada: tip.map((t) => ({ id: t.id as string, nome: t.nome as string, fixa: !!t.fixa, valorPrevisto: n(t.valor_previsto), dia: n(t.dia) })),
    recorrentes: rec.map((x) => ({ id: x.id as string, cartaoId: x.cartao_id as string, descricao: x.descricao as string, valor: Number(x.valor), categoriaId: x.categoria_id as string, inicio: x.inicio as string, fim: (x.fim as string) ?? undefined, dia: (x.dia as number) ?? undefined })),
    cartoes: car.map((c) => ({ id: c.id as string, nome: c.nome as string, cor: c.cor as string, limite: n(c.limite), diaFechamento: n(c.dia_fechamento), diaVencimento: n(c.dia_vencimento) })),
    contas: con.map((c) => ({ id: c.id as string, nome: c.nome as string, valor: Number(c.valor), diaVencimento: n(c.dia_vencimento), tipo: c.tipo as 'despesa' | 'fatura', categoriaId: (c.categoria_id as string) ?? undefined, cartaoId: (c.cartao_id as string) ?? undefined, faturasPagas: (c.faturas_pagas as string[]) ?? [], ...(c.pagas_em ? { pagasEm: c.pagas_em as Record<string, string> } : {}), ...(c.pendencia_id ? { pendenciaId: c.pendencia_id as string } : {}), ...movimentosFatura(c.movimentos) })),
    lancamentos: lan.map((l) => ({ id: l.id as string, criadoEm: (l.criado_em as string) ?? undefined, data: l.data as string, valor: Number(l.valor), descricao: l.descricao as string, categoriaId: l.categoria_id as string, pagamento: l.pagamento as Estado['lancamentos'][0]['pagamento'], cartaoId: (l.cartao_id as string) ?? undefined, parcelas: n(l.parcelas), fotoId: (l.foto_id as string) ?? undefined, contaId: (l.conta_id as string) ?? undefined, anterior: l.anterior ? true : undefined, pendenciaId: (l.pendencia_id as string) ?? undefined, investimentoId: (l.investimento_id as string) ?? undefined, ajustesParcela: (l.ajustes_parcela as Record<number, number>) ?? undefined, ...extraCartao(l.cartao_extra) })),
    rendas: ren.map((r) => ({ id: r.id as string, criadoEm: (r.criado_em as string) ?? undefined, data: r.data as string, descricao: r.descricao as string, valor: Number(r.valor), tipoId: (r.tipo_id as string) ?? undefined, pendenciaId: (r.pendencia_id as string) ?? undefined, investimentoId: (r.investimento_id as string) ?? undefined })),
    orcamentos,
    desejos: des.map((d) => ({ id: d.id as string, nome: d.nome as string, preco: Number(d.preco), guardado: Number(d.guardado), prioridade: d.prioridade as 'alta' | 'media' | 'baixa', comprado: !!d.comprado, dataAlvo: (d.data_alvo as string) ?? undefined, investimentoId: (d.investimento_id as string) ?? undefined, ...((d.extra ?? {}) as object) })),
    planos: pla.map((p) => ({ id: p.id as string, titulo: p.titulo as string, prazo: ((p.prazo as string) ?? 'mes') as Estado['planos'][0]['prazo'], data: (p.data as string) ?? undefined, hora: (p.hora as string) ?? undefined, obs: (p.obs as string) ?? undefined, criadoEm: (p.criado_em as string) ?? '', feito: !!p.feito, repete: (p.repete as Estado['planos'][0]['repete']) ?? undefined, serie: (p.serie as string) ?? undefined, valor: p.valor == null ? undefined : Number(p.valor), categoriaId: (p.categoria_id as string) ?? undefined, lancamentoId: (p.lancamento_id as string) ?? undefined, ...((p.extra ?? {}) as object) })),
    pendencias: pen.map((p) => ({ id: p.id as string, tipo: p.tipo as 'devo' | 'recebo', pessoa: p.pessoa as string, descricao: (p.descricao as string) ?? undefined, valor: Number(p.valor), criadaEm: p.criada_em as string, obs: (p.obs as string) ?? undefined, ...(p.perdoado ? { perdoado: p.perdoado as Pendencia['perdoado'] } : {}) })),
    planejamentos: Object.fromEntries(plj.map((p) => [p.ciclo as string, { entradas: (p.entradas ?? {}) as Record<string, number>, contas: (p.contas ?? {}) as Record<string, number>, pendencias: (p.pendencias ?? {}) as Record<string, number>, investimentos: (p.investimentos ?? {}) as Record<string, number>, metas: (p.metas ?? {}) as Record<string, number>, orcamento: (p.orcamento as Orcamento | null) ?? undefined, revisadoEm: (p.revisado_em as string) ?? undefined }])),
    diaCiclo: n(pref[0]?.dia_ciclo),
    taxas: (pref[0]?.taxas as Estado['taxas']) ?? undefined,
    conferencia: (pref[0]?.conferencia as Estado['conferencia']) ?? undefined,
    avisos: ((pref[0]?.extra as { avisos?: Estado['avisos'] } | null)?.avisos) ?? undefined,
    saldoConta: ((pref[0]?.extra as { saldoConta?: Estado['saldoConta'] } | null)?.saldoConta) ?? undefined,
    investimentos: inv.map((i) => ({ id: i.id as string, nome: i.nome as string, tipo: i.tipo as string, instituicao: (i.instituicao as string) ?? undefined, meta: n(i.meta), obs: (i.obs as string) ?? undefined, saldos: ((i.saldos ?? []) as { data: string; valor: number; ajuste?: number }[]), rendimento: (i.rendimento as Estado['investimentos'][0]['rendimento']) ?? undefined })),
  }
}

/** Manda ao banco só as diferenças entre dois estados. */
export async function sincronizar(antes: Estado, depois: Estado, uid: string) {
  const a = paraLinhas(antes, uid), d = paraLinhas(depois, uid)
  for (const t of TABELAS) {
    const mudou = [...d[t].entries()].filter(([k, v]) => JSON.stringify(a[t].get(k)) !== JSON.stringify(v)).map(([, v]) => v)
    const saiu = [...a[t].keys()].filter((k) => !d[t].has(k))
    const conflito = t === 'orcamentos' ? 'user_id,mes,categoria_id' : t === 'planejamentos' ? 'user_id,ciclo' : t === 'preferencias' ? 'user_id' : 'user_id,id'
    for (let i = 0; i < mudou.length; i += 500) {
      const { error } = await supabase.from(t).upsert(mudou.slice(i, i + 500), { onConflict: conflito })
      if (error) throw new Error(`${t}: ${error.message}`)
    }
    if (saiu.length) {
      const q = t === 'orcamentos'
        ? supabase.from(t).delete().or(saiu.map((k) => { const [mes, c] = k.split('|'); return `and(mes.eq.${mes},categoria_id.eq.${c})` }).join(','))
        : t === 'planejamentos' ? supabase.from(t).delete().in('ciclo', saiu)
        : t === 'preferencias' ? supabase.from(t).delete().eq('user_id', uid)
        : supabase.from(t).delete().in('id', saiu)
      const { error } = await q
      if (error) throw new Error(`${t}: ${error.message}`)
    }
  }
}

// ---------- Fotos das notas (bucket privado "notas", pasta do usuário) ----------
export async function enviarFoto(uid: string, id: string, b: Blob) {
  const { error } = await supabase.storage.from('notas').upload(`${uid}/${id}.jpg`, b, { contentType: 'image/jpeg', upsert: true })
  if (error) throw new Error(`Não consegui enviar a foto: ${error.message}`)
}
export async function baixarFoto(uid: string, id: string) {
  const { data, error } = await supabase.storage.from('notas').download(`${uid}/${id}.jpg`)
  return error ? undefined : data
}
export async function removerFoto(uid: string, id: string) {
  await supabase.storage.from('notas').remove([`${uid}/${id}.jpg`])
}

// Campos novos de tarefas e metas vão juntos numa coluna jsonb `extra` (sem nulos, para o diff de sincronização ficar estável)
const limpo = (o: Record<string, unknown>) => { const r: Record<string, unknown> = {}; for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v; return Object.keys(r).length ? r : null }
function extraPlano(p: Estado['planos'][0]) {
  return limpo({ area: p.area, checklist: p.checklist, avisoDias: p.avisoDias, fotoId: p.fotoId, origem: p.origem, repDias: p.repDias, repIntervalo: p.repIntervalo, pausadoAte: p.pausadoAte, habito: p.habito, pacote: p.pacote, feitoEm: p.feitoEm, pessoa: p.pessoa })
}
function extraMeta(d: Estado['desejos'][0]) {
  return limpo({ tipo: d.tipo, refId: d.refId, pct: d.pct, ano: d.ano, criadoEm: d.criadoEm, marcos: d.marcos })
}

/** Colunas jsonb do cartão (1.2): parcelamento de fatura e parcelas antecipadas no lançamento; antecipações e acordos na fatura. */
function extraCartao(v: unknown): Partial<Lancamento> {
  const x = v as { acordo?: Lancamento['acordo'] | null; antecipadas?: Lancamento['antecipadas'] | null } | null
  if (!x) return {}
  return { ...(x.acordo ? { acordo: x.acordo } : {}), ...(x.antecipadas?.length ? { antecipadas: x.antecipadas } : {}) }
}
function movimentosFatura(v: unknown): Partial<Conta> {
  const x = v as { antecipacoes?: Conta['antecipacoes']; acordos?: Conta['acordos'] } | null
  if (!x) return {}
  return { ...(x.antecipacoes?.length ? { antecipacoes: x.antecipacoes } : {}), ...(x.acordos?.length ? { acordos: x.acordos } : {}) }
}
