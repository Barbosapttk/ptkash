import { pedirAbaAjustes } from './Ajustes'
import { useNovaTarefa } from '../components/Tarefas'
import { EM_TESTE } from '../recursos'
import { useMemo, useState } from 'react'
import { itensDoMes, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, NOME_PAGAMENTO, type Lancamento } from '../types'
import { dataBR, fmt, nomeMes, somaMes, valorParaCampo } from '../util'
import { Icone, Topo, VerFoto, confirmar } from '../components/ui'

/** Mesma data, n meses depois (dia limitado ao fim do mês). */
const somaMesData = (iso: string, n: number) => { const m = somaMes(iso.slice(0, 7), n); const ult = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0).getDate(); return `${m}-${String(Math.min(Number(iso.slice(8, 10)), ult)).padStart(2, '0')}` }
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function Lancamentos() {
  const { estado, mes, atualizar, apagarFoto, abrirModal, irPara, setRascunho } = useStore()
  const novaTarefa = useNovaTarefa()
  const [grupo, setGrupo] = useState('')
  const [tipo, setTipo] = useState<'' | 'saidas' | 'entradas'>('')
  const [busca, setBusca] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const cartoes = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.nome]))
  const lanc = Object.fromEntries(estado.lancamentos.map((l) => [l.id, l]))
  const tipos = Object.fromEntries(estado.tiposEntrada.map((t) => [t.id, t.nome]))
  const itens = itensDoMes(estado, mes)
    .filter((x) => !grupo || (cats[x.categoriaId]?.grupo ?? 'Diversos') === grupo)
    .sort((a, b) => b.data.localeCompare(a.data))
  const rendas = rendasDoMes(estado, mes).sort((a, b) => b.data.localeCompare(a.data))
  // Uma lista só, em ordem de data (a mais nova primeiro). A parcela aparece na data em que cai naquele mês
  // (dia da compra, N meses depois), como no extrato do banco.
  const dataDe = (x: (typeof itens)[0]) => x.origem === 'parcela' && x.parcela && x.parcela > 1 ? somaMesData(x.data, x.parcela - 1) : x.data
  const linhas = [
    ...(tipo === 'entradas' ? [] : itens.map((x) => ({ k: 's' as const, data: dataDe(x), x }))),
    ...(tipo === 'saidas' || grupo ? [] : rendas.map((r) => ({ k: 'e' as const, data: r.data, r }))),
  ].sort((a, b) => b.data.localeCompare(a.data) || (a.k === 'e' ? -1 : 1))

  // Busca em todos os meses: descrição, categoria, cartão, tipo de entrada ou valor (ex.: "mercado", "itaú", "200").
  const termo = normal(busca.trim())
  const resultados = useMemo(() => {
    if (!termo) return null
    const valorBusca = termo.replace(/r\$|\s/g, '').replace(/\./g, '').replace(',', '.')
    const bate = (...campos: (string | false | undefined)[]) => campos.some((c) => c && normal(c).includes(termo))
    const bateValor = (v: number) => /^\d+(\.\d+)?$/.test(valorBusca) && (v.toFixed(2).startsWith(valorBusca) || String(v).startsWith(valorBusca))
    const gastos = estado.lancamentos.filter((l) => bate(l.descricao, cats[l.categoriaId]?.nome, l.cartaoId && cartoes[l.cartaoId]) || bateValor(l.valor))
      .map((l) => ({ id: l.id, tipo: 'gasto' as const, data: l.data, descricao: l.descricao, detalhe: cats[l.categoriaId]?.nome ?? 'Sem categoria', pagamento: l.pagamento === 'cartao' ? `${cartoes[l.cartaoId!] ?? 'Cartão'}${(l.parcelas ?? 1) > 1 ? ` · ${l.parcelas}x` : ''}` : NOME_PAGAMENTO[l.pagamento], valor: l.valor }))
    const entradas = estado.rendas.filter((r) => bate(r.descricao, r.tipoId && tipos[r.tipoId]) || bateValor(r.valor))
      .map((r) => ({ id: r.id, tipo: 'entrada' as const, data: r.data, descricao: (r.tipoId && tipos[r.tipoId]) || r.descricao, detalhe: 'Entrada', pagamento: '—', valor: r.valor }))
    return [...gastos, ...entradas].sort((a, b) => b.data.localeCompare(a.data))
  }, [termo, estado, cats, cartoes, tipos])

  async function apagarCompra(id: string) {
    const l = estado.lancamentos.find((x) => x.id === id)
    if (!l) return
    const n = l.parcelas ?? 1
    const msg = n > 1 ? `Apagar a compra "${l.descricao}" de ${fmt(l.valor)} em ${n}x? Todas as parcelas somem de todos os meses.` : `Apagar "${l.descricao}" de ${fmt(l.valor)}?`
    if (!(await confirmar(msg))) return
    if (l.fotoId) apagarFoto(l.fotoId)
    atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((x) => x.id !== id) }))
  }
  async function apagarRenda(id: string) {
    const r = estado.rendas.find((x) => x.id === id)
    if (!r || !(await confirmar(`Apagar a entrada "${r.descricao}" de ${fmt(r.valor)}?`))) return
    atualizar((s) => ({ ...s, rendas: s.rendas.filter((x) => x.id !== id) }))
  }
  // "Lançar de novo": abre o Novo gasto com os mesmos dados (valor, descrição, categoria e pagamento), data de hoje
  const repetir = (l: Lancamento) => {
    setRascunho({ valor: valorParaCampo(l.valor), descricao: l.descricao, categoriaId: l.categoriaId, pag: l.pagamento === 'cartao' ? `cartao:${l.cartaoId}` : l.pagamento, pendenciaId: l.pendenciaId, investimentoId: l.investimentoId })
    abrirModal('gasto')
  }
  const editar = (tipo: 'gasto' | 'entrada', id: string) => abrirModal(tipo === 'gasto' ? `gasto:${id}` : `editar-entrada:${id}`)

  return (
    <>
      <Topo sub="Lançamentos do mês">
        <div className="busca">
          <Icone n="lupa" s={18} />
          <label className="sr" htmlFor="busca">Buscar em todos os meses</label>
          <input id="busca" type="search" placeholder="Buscar em todos os meses" value={busca} onChange={(e) => setBusca(e.target.value)} />
          {busca && <button className="icone-btn mini sem-borda" aria-label="Limpar busca" onClick={() => setBusca('')}><Icone n="x" s={16} /></button>}
        </div>
      </Topo>

      {resultados ? (
        <section className="card">
          <div className="card-head">
            <h2>{resultados.length} {resultados.length === 1 ? 'resultado' : 'resultados'} para "{busca.trim()}"</h2>
            <span className="sub">Gastos {fmt(soma(resultados.filter((r) => r.tipo === 'gasto')))} · Entradas {fmt(soma(resultados.filter((r) => r.tipo === 'entrada')))}</span>
          </div>
          <div className="tabela-wrap">
            <table style={{ minWidth: 620 }}>
              <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pagamento</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
              <tbody>
                {resultados.length === 0 && <tr><td colSpan={6} className="vazio">Nada encontrado. Tente outra palavra ou um valor (ex.: 200).</td></tr>}
                {resultados.map((r) => (
                  <tr key={`${r.tipo}-${r.id}`}>
                    <td>{dataBR(r.data)}</td>
                    <td className="forte">{r.descricao}</td>
                    <td className="muted">{r.detalhe}</td>
                    <td>{r.pagamento}</td>
                    <td className={`direita forte${r.tipo === 'entrada' ? ' verde' : ''}`}>{r.tipo === 'entrada' ? '+ ' : ''}{fmt(r.valor)}</td>
                    <td className="direita acoes"><button className="icone-btn mini" aria-label={`Editar ${r.descricao}`} onClick={() => editar(r.tipo, r.id)}><Icone n="editar" s={16} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <div className="cols">
          <section className="card" style={{ flex: '1 1 100%', minWidth: 0 }}>
            <div className="card-head">
              <h2>Saídas {fmt(soma(itens))} · <span className="verde">Entradas {fmt(soma(rendas))}</span></h2>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <label className="sr" htmlFor="f-tipo">Mostrar</label>
                <select id="f-tipo" className="input" style={{ width: 150, height: 38 }} value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
                  <option value="">Tudo</option><option value="saidas">Só saídas</option><option value="entradas">Só entradas</option>
                </select>
                {tipo !== 'entradas' && <>
                  <label className="sr" htmlFor="f-grupo">Filtrar por grupo</label>
                  <select id="f-grupo" className="input" style={{ width: 180, height: 38 }} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                    <option value="">Todos os grupos</option>
                    {GRUPOS.map((g) => <option key={g}>{g}</option>)}
                  </select>
                </>}
                <button className="btn peq" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={16} /> Nova entrada</button>
                <button className="btn red peq" onClick={() => abrirModal('gasto')}><Icone n="saida" s={16} /> Novo gasto</button>
              </div>
            </div>
            <p className="sub" style={{ margin: 0 }}>Em ordem de data. Compras no cartão aparecem no mês da fatura; cada parcela aparece no mês em que cai. Entradas em verde.</p>
            <div className="tabela-wrap">
              <table style={{ minWidth: 640 }}>
                <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pagamento</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
                <tbody>
                  {linhas.length === 0 && <tr><td colSpan={7} className="vazio">Nenhum lançamento em {nomeMes(mes)}{grupo || tipo ? ' com este filtro' : ''}.</td></tr>}
                  {linhas.map((ln) => {
                    if (ln.k === 'e') {
                      const r = ln.r
                      return (
                        <tr key={`e-${r.id}`} className="linha-entrada">
                          <td>{dataBR(r.data)}</td>
                          <td className="forte">{(r.tipoId && tipos[r.tipoId]) || r.descricao}{r.tipoId && tipos[r.tipoId] && r.descricao !== tipos[r.tipoId] ? <span className="sub"> · {r.descricao}</span> : null}</td>
                          <td className="muted">Entrada</td>
                          <td>—</td>
                          <td><span className="muted">—</span></td>
                          <td className="direita forte verde">+ {fmt(r.valor)}</td>
                          <td className="direita acoes">
                            <button className="icone-btn mini" aria-label={`Editar ${r.descricao}`} onClick={() => editar('entrada', r.id)}><Icone n="editar" s={16} /></button>
                            <button className="icone-btn mini" aria-label={`Apagar ${r.descricao}`} onClick={() => apagarRenda(r.id)}><Icone n="lixo" s={16} /></button>
                          </td>
                        </tr>
                      )
                    }
                    const x = ln.x
                    const l = x.lancamentoId ? lanc[x.lancamentoId] : undefined
                    const recDia = x.origem === 'recorrente' && !!estado.recorrentes.find((r) => r.id === x.recorrenteId)?.dia
                    return (
                      <tr key={x.chave}>
                        <td>{x.origem === 'recorrente' && !recDia ? 'Todo mês' : dataBR(ln.data)}</td>
                        <td className="forte">{x.descricao}{x.parcelas && x.parcelas > 1 && <span className="tag" style={{ marginLeft: 8 }}>{x.parcela}/{x.parcelas}</span>}{x.origem === 'recorrente' && <span className="tag" style={{ marginLeft: 8 }}>recorrente</span>}</td>
                        <td className="muted">{cats[x.categoriaId]?.nome ?? 'Sem categoria'}</td>
                        <td>{x.cartaoId ? cartoes[x.cartaoId] ?? 'Cartão' : l ? NOME_PAGAMENTO[l.pagamento] : '—'}</td>
                        <td>{x.fotoId ? <button className="icone-btn mini" aria-label="Ver foto da nota" onClick={() => setFoto(x.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                        <td className="direita forte">{fmt(x.valor)}</td>
                        <td className="direita acoes">
                          {x.lancamentoId ? <>
                            {l && !l.contaId && !l.anterior && <button className="icone-btn mini" aria-label={`Lançar de novo ${x.descricao}`} title="Lançar de novo (com a data de hoje)" onClick={() => repetir(l)}><Icone n="repetir" s={16} /></button>}
                            {EM_TESTE && <button className="icone-btn mini" aria-label={`Criar lembrete sobre ${x.descricao}`} title="Criar lembrete (reembolso, troca, garantia)" onClick={() => novaTarefa({ origem: { tipo: 'lancamento', id: x.lancamentoId! }, sugestoes: [`Pedir reembolso: ${x.descricao}`, `Trocar: ${x.descricao}`, `Conferir garantia: ${x.descricao}`] })}><Icone n="bell" s={16} /></button>}
                            <button className="icone-btn mini" aria-label={`Editar ${x.descricao}`} onClick={() => editar('gasto', x.lancamentoId!)}><Icone n="editar" s={16} /></button>
                            <button className="icone-btn mini" aria-label={`Apagar ${x.descricao}`} onClick={() => apagarCompra(x.lancamentoId!)}><Icone n="lixo" s={16} /></button>
                          </> : <button className="icone-btn mini" aria-label={`Editar recorrente ${x.descricao} em Ajustes`} onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}><Icone n="editar" s={16} /></button>}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
