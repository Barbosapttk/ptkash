import { useState } from 'react'
import { nomeCiclo, pagoDaPendencia, pendenciasAbertas, previsoesDoCiclo, saldoDaPendencia, useStore, type Previsao } from '../store'
import { TIPO_RESGATE, TIPO_TERCEIROS } from '../seed'
import type { Estado } from '../types'
import { fmt, parseValor, valorParaCampo } from '../util'
import { Icone, Kpi, Topo } from '../components/ui'

const r2 = (n: number) => Math.round(n * 100) / 100
// Tipos que não são "previstos": dependem de uma pendência ou de um investimento
const ESPECIAIS = [TIPO_TERCEIROS.id, TIPO_RESGATE.id]

/** Contas a receber: o que deve entrar no ciclo (previsões, nunca dinheiro recebido) e quem te deve. */
export function Receber() {
  const { estado, mes, atualizar, abrirModal, irPara } = useStore()
  const ciclo = mes // o ciclo é identificado pelo mês em que começa
  const previstas = previsoesDoCiclo(estado, ciclo)
  const outras = estado.tiposEntrada.filter((t) => !ESPECIAIS.includes(t.id) && !previstas.some((p) => p.tipoId === t.id))
  const devem = pendenciasAbertas(estado, 'recebo')
  // Valor mudado esperando a escolha: só este ciclo ou sempre
  const [pend, setPend] = useState<{ tipoId: string; valor: number } | null>(null)

  const previsto = r2(previstas.reduce((s, p) => s + (p.previsto ?? 0), 0))
  const recebido = r2(previstas.reduce((s, p) => s + p.recebido, 0))
  const falta = r2(previstas.reduce((s, p) => s + p.falta, 0))
  const totalDevem = r2(devem.reduce((s, p) => s + saldoDaPendencia(estado, p.id), 0))

  function mudou(tipoId: string, texto: string, atual?: number) {
    const v = parseValor(texto)
    if (!(v >= 0) || v === (atual ?? 0)) return
    setPend({ tipoId, valor: v })
  }
  function aplicar(sempre: boolean) {
    if (!pend) return
    const { tipoId, valor } = pend
    atualizar((s) => sempre ? soSempre(s, ciclo, tipoId, valor) : soCiclo(s, ciclo, tipoId, valor))
    setPend(null)
  }

  const escolha = (tipoId: string) => pend?.tipoId === tipoId && (
    <div className="receber-escolha" role="group" aria-label="Para quando vale o novo valor">
      <span className="sub">{fmt(pend.valor)} vale para:</span>
      <button className="btn peq" onClick={() => aplicar(false)}>Só este ciclo</button>
      <button className="btn peq claro" onClick={() => aplicar(true)}>Sempre</button>
      <button className="icone-btn mini" aria-label="Cancelar a mudança" onClick={() => setPend(null)}><Icone n="x" s={14} /></button>
    </div>
  )

  return (
    <>
      <Topo sub="Contas a receber" />
      <div className="kpis">
        <Kpi label="Previsto no ciclo" valor={fmt(previsto)} nota={`Ciclo ${nomeCiclo(estado, ciclo)}`} />
        <Kpi label="Já recebido" valor={fmt(recebido)} cor="var(--txt)" nota={`${previstas.filter((p) => p.completa).length} de ${previstas.length} completas`} />
        <Kpi label="Falta receber" valor={fmt(falta)} cor="var(--yel)" nota="É previsão: só conta quando você marca que recebeu" />
      </div>

      <section className="card" style={{ padding: '8px 20px 12px' }}>
        <div className="tabela-wrap">
          <table style={{ minWidth: 680 }}>
            <thead><tr><th>Entrada</th><th>Costuma cair</th><th className="direita">Previsto</th><th className="direita">Recebido</th><th className="direita">Status</th></tr></thead>
            <tbody>
              {previstas.length === 0 && <tr><td colSpan={5} className="vazio">Nenhuma entrada prevista neste ciclo. Coloque um valor em "Outras entradas", abaixo.</td></tr>}
              {previstas.map((p) => <LinhaPrevista key={p.tipoId} p={p} onMudar={(t) => mudou(p.tipoId, t, p.previsto)} onRecebi={() => abrirModal(`recebi:${p.tipoId}`)} escolha={escolha(p.tipoId)} />)}
            </tbody>
          </table>
        </div>
      </section>

      {outras.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Outras entradas</h2><span className="sub">Sem previsão neste ciclo. Coloque um valor para prever</span></div>
          {outras.map((t) => (
            <div className="linha conta-linha" key={t.id}>
              <div><div className="forte">{t.nome}</div><div className="sub">{t.dia ? `Costuma cair dia ${t.dia}` : 'Sem dia certo'}</div></div>
              <span className="conta-dir">
                {escolha(t.id) || <>
                  <label className="sr" htmlFor={`ro-${t.id}`}>Valor previsto de {t.nome}</label>
                  <input id={`ro-${t.id}`} key={`${t.id}-${pend ? 1 : 0}`} className="input mini" inputMode="decimal" placeholder={t.valorPrevisto ? valorParaCampo(t.valorPrevisto) : "0,00"} style={{ width: 130 }} onBlur={(e) => mudou(t.id, e.target.value)} />
                  <button className="btn peq" onClick={() => abrirModal(`recebi:${t.id}`)}><Icone n="check" s={14} w={2.8} /> Recebi</button>
                </>}
              </span>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <div className="card-head"><h2>Me devem</h2>{devem.length > 0 ? <span className="sub">{fmt(totalDevem)} sem data certa · fora da previsão</span> : <button className="link" onClick={() => irPara('pendencias')}>Abrir Pendências</button>}</div>
        {devem.length === 0 && <p className="vazio">Ninguém te deve nada no momento.</p>}
        {devem.map((d) => {
          const pago = pagoDaPendencia(estado, d.id)
          return (
            <div className="linha conta-linha" key={d.id}>
              <div><div className="forte">{d.pessoa}</div><div className="sub">{d.descricao ? `${d.descricao} · ` : ''}{pago ? `${fmt(pago)} de ${fmt(d.valor)} recebidos` : `Total ${fmt(d.valor)}`}</div></div>
              <span className="conta-dir"><span className="forte">Faltam {fmt(saldoDaPendencia(estado, d.id))}</span>
                <button className="btn peq" onClick={() => abrirModal(`receber:${d.id}`)}><Icone n="check" s={14} w={2.8} /> Recebi</button></span>
            </div>
          )
        })}
      </section>
    </>
  )
}

function LinhaPrevista({ p, onMudar, onRecebi, escolha }: { p: Previsao; onMudar: (t: string) => void; onRecebi: () => void; escolha: React.ReactNode }) {
  return (
    <tr>
      <td><span className="forte">{p.nome}</span>
        {p.previsto ? <div className="barra" aria-hidden="true" style={{ marginTop: 6, maxWidth: 220 }}><div className={p.completa ? '' : 'yel'} style={{ width: `${Math.min(100, (p.recebido / p.previsto) * 100)}%`, background: p.completa ? '#00a888' : undefined }} /></div> : null}</td>
      <td className="muted">{p.dia ? `Dia ${p.dia}` : '—'}</td>
      <td className="direita">
        {escolha || <><label className="sr" htmlFor={`rp-${p.tipoId}`}>Valor previsto de {p.nome}</label>
          <input id={`rp-${p.tipoId}`} key={`${p.tipoId}-${p.previsto}`} className="input mini" inputMode="decimal" defaultValue={p.previsto ? valorParaCampo(p.previsto) : ''} placeholder="0,00" onBlur={(e) => onMudar(e.target.value)} /></>}
      </td>
      <td className="direita forte">{fmt(p.recebido)}</td>
      <td className="direita">
        {p.completa ? <span className="verde forte"><Icone n="check" s={14} w={2.8} /> Recebida</span>
          : <button className="btn peq" onClick={onRecebi} aria-label={`Registrar recebimento de ${p.nome}`}><Icone n="check" s={14} w={2.6} /> Recebi</button>}
      </td>
    </tr>
  )
}

/** Novo valor só para este ciclo: fica no planejamento do ciclo (sem marcar o planejamento como feito). */
function soCiclo(s: Estado, ciclo: string, tipoId: string, valor: number): Estado {
  const atual = s.planejamentos[ciclo] ?? { entradas: {}, contas: {}, pendencias: {} }
  return { ...s, planejamentos: { ...s.planejamentos, [ciclo]: { ...atual, entradas: { ...atual.entradas, [tipoId]: valor } } } }
}
/** Novo valor para sempre: vira o valor previsto do tipo (que passa a ser fixo) e vale também neste ciclo. */
function soSempre(s: Estado, ciclo: string, tipoId: string, valor: number): Estado {
  const comTipo = { ...s, tiposEntrada: s.tiposEntrada.map((t) => (t.id === tipoId ? { ...t, fixa: valor > 0, valorPrevisto: valor > 0 ? valor : undefined } : t)) }
  return s.planejamentos[ciclo]?.entradas?.[tipoId] !== undefined ? soCiclo(comTipo, ciclo, tipoId, valor) : comTipo
}
