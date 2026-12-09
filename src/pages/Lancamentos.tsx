import { useState } from 'react'
import { gastosDoMes, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, NOME_PAGAMENTO } from '../types'
import { dataBR, fmt, hojeISO, mesDe, nomeMes, parseValor, uid } from '../util'
import { Icone, Topo, VerFoto, confirmar, toast } from '../components/ui'

export function Lancamentos() {
  const { estado, mes, atualizar, apagarFoto } = useStore()
  const [grupo, setGrupo] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const cartoes = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.nome]))
  const gastos = gastosDoMes(estado, mes)
    .filter((l) => !grupo || cats[l.categoriaId]?.grupo === grupo)
    .sort((a, b) => b.data.localeCompare(a.data))
  const rendas = rendasDoMes(estado, mes).sort((a, b) => b.data.localeCompare(a.data))

  // Nova renda
  const [rDesc, setRDesc] = useState('')
  const [rValor, setRValor] = useState('')
  const [rData, setRData] = useState(mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`)
  const [rErro, setRErro] = useState('')
  function addRenda(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(rValor)
    if (!rDesc.trim() || !(v > 0)) { setRErro('Preencha a descrição e um valor maior que zero.'); return }
    setRErro('')
    atualizar((s) => ({ ...s, rendas: [...s.rendas, { id: uid(), descricao: rDesc.trim(), valor: v, data: rData }] }))
    setRDesc(''); setRValor('')
    toast('Entrada salva')
  }

  async function apagarGasto(id: string) {
    const l = estado.lancamentos.find((x) => x.id === id)
    if (!l || !(await confirmar(`Apagar "${l.descricao}" de ${fmt(l.valor)}?`))) return
    if (l.fotoId) apagarFoto(l.fotoId)
    atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((x) => x.id !== id) }))
  }
  async function apagarRenda(id: string) {
    const r = estado.rendas.find((x) => x.id === id)
    if (!r || !(await confirmar(`Apagar a entrada "${r.descricao}" de ${fmt(r.valor)}?`))) return
    atualizar((s) => ({ ...s, rendas: s.rendas.filter((x) => x.id !== id) }))
  }

  return (
    <>
      <Topo sub="Lançamentos do mês" />
      <div className="cols">
        <section className="card col-2">
          <div className="card-head">
            <h2>Gastos · {fmt(soma(gastos))}</h2>
            <label className="sr" htmlFor="f-grupo">Filtrar por grupo</label>
            <select id="f-grupo" className="input" style={{ width: 200, height: 38 }} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
              <option value="">Todos os grupos</option>
              {GRUPOS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
          <div className="tabela-wrap">
            <table style={{ minWidth: 680 }}>
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pagamento</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
              <tbody>
                {gastos.length === 0 && <tr><td colSpan={7} className="vazio">Nenhum gasto em {nomeMes(mes)}.</td></tr>}
                {gastos.map((l) => (
                  <tr key={l.id}>
                    <td>{dataBR(l.data)}</td>
                    <td className="forte">{l.descricao}</td>
                    <td className="muted">{cats[l.categoriaId]?.nome ?? '—'}</td>
                    <td>{l.pagamento === 'cartao' ? cartoes[l.cartaoId!] ?? 'Cartão' : NOME_PAGAMENTO[l.pagamento]}</td>
                    <td>{l.fotoId ? <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label="Ver foto da nota" onClick={() => setFoto(l.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                    <td className="direita forte">{fmt(l.valor)}</td>
                    <td className="direita"><button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Apagar ${l.descricao}`} onClick={() => apagarGasto(l.id)}><Icone n="lixo" s={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <div className="col-1">
          <section className="card">
            <h2>Entradas · {fmt(soma(rendas))}</h2>
            {rendas.length === 0 && <p className="vazio">Nenhuma entrada em {nomeMes(mes)}.</p>}
            {rendas.map((r) => (
              <div className="linha" key={r.id}>
                <div><div className="forte">{r.descricao}</div><div className="sub">{dataBR(r.data)}</div></div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="forte">{fmt(r.valor)}</span>
                  <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Apagar ${r.descricao}`} onClick={() => apagarRenda(r.id)}><Icone n="lixo" s={16} /></button>
                </div>
              </div>
            ))}
          </section>
          <form className="card" onSubmit={addRenda} aria-label="Nova entrada">
            <h2>Nova entrada</h2>
            <div className="campo"><label className="label" htmlFor="r-desc">Descrição</label><input id="r-desc" className="input" placeholder="Ex.: Salário, Comissão" value={rDesc} onChange={(e) => setRDesc(e.target.value)} /></div>
            <div className="grid2">
              <div className="campo"><label className="label" htmlFor="r-valor">Valor (R$)</label><input id="r-valor" className="input" inputMode="decimal" placeholder="0,00" value={rValor} onChange={(e) => setRValor(e.target.value)} /></div>
              <div className="campo"><label className="label" htmlFor="r-data">Data</label><input id="r-data" type="date" className="input" value={rData} onChange={(e) => setRData(e.target.value)} /></div>
            </div>
            {rErro && <div className="erro" role="alert">{rErro}</div>}
            <button className="btn claro" type="submit">Salvar entrada</button>
          </form>
        </div>
      </div>
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
