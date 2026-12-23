import { pedirAbaAjustes } from './Ajustes'
import { useNovaTarefa } from '../components/Tarefas'
import { EM_TESTE } from '../recursos'
import React, { useMemo, useState } from 'react'
import { itensDoMes, mesDaParcela, parcelaDe, rendasDoMes, soma, useStore } from '../store'
import { GRUPOS, NOME_PAGAMENTO, type Lancamento } from '../types'
import { dataBR, fmt, mesDe, nomeMes, somaMes, valorParaCampo } from '../util'
import { Icone, Topo, VerFoto, confirmar } from '../components/ui'
import { COR_GRUPO } from '../components/graficos'

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
/** "Quarta, 16/12" (e "Hoje"/"Ontem" quando for o caso). */
function rotuloDia(iso: string) {
  const d = new Date(`${iso}T12:00:00`), hoje = new Date(); hoje.setHours(12, 0, 0, 0)
  const dif = Math.round((hoje.getTime() - d.getTime()) / 864e5)
  const nome = dif === 0 ? 'Hoje' : dif === 1 ? 'Ontem' : DIAS[d.getDay()].charAt(0).toUpperCase() + DIAS[d.getDay()].slice(1)
  return `${nome}, ${iso.slice(8, 10)}/${iso.slice(5, 7)}`
}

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
  // Compras feitas neste mês que só entram numa fatura de mês seguinte (1.2, em teste)
  const proximaFatura = estado.lancamentos.filter((l) => l.pagamento === 'cartao' && !l.anterior && !l.acordo && mesDe(l.data) === mes && mesDaParcela(estado, l, 0) > mes)
    .map((l) => ({ ...l, fatura: mesDaParcela(estado, l, 0), parcela: parcelaDe(l, 0) })).sort((a, b) => b.data.localeCompare(a.data))
    .filter((x) => !grupo || (cats[x.categoriaId]?.grupo ?? 'Diversos') === grupo)
  const rendas = rendasDoMes(estado, mes)
  // Uma lista só, em ordem de data (a mais nova primeiro). A parcela aparece na data em que cai naquele mês
  // (dia da compra, N meses depois), como no extrato do banco.
  const dataDe = (x: (typeof itens)[0]) => x.origem === 'parcela' && x.parcela && x.parcela > 1 ? somaMesData(x.data, x.parcela - 1) : x.data
  const linhas = [
    ...(tipo === 'entradas' ? [] : itens.map((x) => ({ k: 's' as const, data: dataDe(x), x }))),
    ...(tipo === 'saidas' || grupo ? [] : rendas.map((r) => ({ k: 'e' as const, data: r.data, r }))),
  ]
  // Mais novo primeiro: pela data e, no mesmo dia, pela hora em que foi lançado (a hora não aparece).
  const horaDe = (ln: (typeof linhas)[0]) => (ln.k === 'e' ? ln.r.criadoEm : ln.x.lancamentoId ? lanc[ln.x.lancamentoId]?.criadoEm : '') ?? ''
  const semDia = (ln: (typeof linhas)[0]) => ln.k === 's' && ln.x.origem === 'recorrente' && !estado.recorrentes.find((r) => r.id === ln.x.recorrenteId)?.dia
  linhas.sort((a, b) => b.data.localeCompare(a.data) || horaDe(b).localeCompare(horaDe(a)))
  const dias: { data: string; entra: number; sai: number; linhas: typeof linhas }[] = []
  for (const ln of [...linhas.filter((l) => !semDia(l)), ...linhas.filter(semDia)]) {
    const chave = semDia(ln) ? 'todo-mes' : ln.data
    let d = dias[dias.length - 1]
    if (!d || d.data !== chave) dias.push((d = { data: chave, entra: 0, sai: 0, linhas: [] }))
    d.linhas.push(ln)
    if (ln.k === 'e') d.entra += ln.r.valor; else d.sai += ln.x.valor
  }
  // Pagamentos antecipados de fatura feitos neste mês (aparecem à parte, fora dos totais)
  const antecipacoesMes = estado.contas.flatMap((c) => (c.antecipacoes ?? []).map((a) => ({ ...a, cartaoId: c.cartaoId ?? '' }))).filter((a) => a.data.slice(0, 7) === mes).sort((x, y) => y.data.localeCompare(x.data))
  const totEntradas = soma(rendas), totSaidas = soma(itens), resultado = Math.round((totEntradas - totSaidas) * 100) / 100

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
        <>
          <div className="kpis k3">
            <div className="kpi cor-verde"><span className="label">Entradas do mês</span><span className="v verde">{fmt(totEntradas)}</span><span className="sub">{rendas.length} {rendas.length === 1 ? 'entrada' : 'entradas'}</span></div>
            <div className="kpi cor-vermelha"><span className="label">Saídas do mês</span><span className="v">{fmt(totSaidas)}</span><span className="sub">{itens.length} {itens.length === 1 ? 'lançamento' : 'lançamentos'} · cartão pelo mês da fatura</span></div>
            <div className="kpi cor-neutra"><span className="label">Resultado do mês</span><span className={`v ${resultado < 0 ? 'vermelho' : ''}`}>{resultado < 0 ? '− ' : ''}{fmt(Math.abs(resultado))}</span><span className="sub">{resultado < 0 ? 'Saiu mais do que entrou' : 'Entrou mais do que saiu'}</span></div>
          </div>
          <section className="card">
            <div className="lanc-barra">
              <div className="abas" role="tablist" aria-label="Mostrar">
                {([['', 'Tudo'], ['saidas', 'Saídas'], ['entradas', 'Entradas']] as const).map(([v, t]) => (
                  <button key={v} role="tab" aria-selected={tipo === v} className={tipo === v ? 'on' : ''} onClick={() => setTipo(v)}>{t}</button>
                ))}
              </div>
              {tipo !== 'entradas' && <>
                <label className="sr" htmlFor="f-grupo">Filtrar por grupo</label>
                <select id="f-grupo" className="input" style={{ width: 180, height: 40 }} value={grupo} onChange={(e) => setGrupo(e.target.value)}>
                  <option value="">Todos os grupos</option>
                  {GRUPOS.map((g) => <option key={g}>{g}</option>)}
                </select>
              </>}
              <span className="lanc-barra-fim">
                <button className="btn peq" onClick={() => abrirModal('entrada')}><Icone n="entrada" s={16} /> Nova entrada</button>
                <button className="btn red peq" onClick={() => abrirModal('gasto')}><Icone n="saida" s={16} /> Novo gasto</button>
              </span>
            </div>
            {dias.length === 0 && <p className="vazio">Nenhum lançamento em {nomeMes(mes)}{grupo || tipo ? ' com este filtro' : ''}.</p>}
            {dias.map((d) => (
              <div key={d.data} className="lanc-dia">
                <div className="lanc-dia-cab">
                  <span>{d.data === 'todo-mes' ? 'Todo mês (sem dia certo)' : rotuloDia(d.data)}</span>
                  <span className="sub">
                    {d.entra > 0 && <span className="verde">+ {fmt(d.entra)}</span>}
                    {d.entra > 0 && d.sai > 0 && ' · '}
                    {d.sai > 0 && <span>− {fmt(d.sai)}</span>}
                  </span>
                </div>
                {d.linhas.map((ln) => {
                  if (ln.k === 'e') {
                    const r = ln.r
                    const nome = (r.tipoId && tipos[r.tipoId]) || r.descricao
                    return (
                      <div key={`e-${r.id}`} className="mov entrada" style={{ '--cor': '#2fd3a8' } as React.CSSProperties}>
                        <span className="mov-txt">
                          <span className="forte">{nome}</span>
                          <span className="sub">Entrada{r.descricao && r.descricao !== nome ? ` · ${r.descricao}` : ''}</span>
                        </span>
                        <span className="mov-valor verde">+ {fmt(r.valor)}<span className="comprovante vazio-c" aria-hidden="true" /></span>
                        <span className="mov-acoes">
                          <button className="icone-btn mini" aria-label={`Editar ${r.descricao}`} onClick={() => editar('entrada', r.id)}><Icone n="editar" s={16} /></button>
                          <button className="icone-btn mini" aria-label={`Apagar ${r.descricao}`} onClick={() => apagarRenda(r.id)}><Icone n="lixo" s={16} /></button>
                        </span>
                      </div>
                    )
                  }
                  const x = ln.x
                  const l = x.lancamentoId ? lanc[x.lancamentoId] : undefined
                  const cat = cats[x.categoriaId]
                  const cor = COR_GRUPO[cat?.grupo ?? 'Diversos']
                  const pag = x.cartaoId ? cartoes[x.cartaoId] ?? 'Cartão' : l ? NOME_PAGAMENTO[l.pagamento] : ''
                  return (
                    <div key={x.chave} className="mov" style={{ '--cor': cor } as React.CSSProperties}>
                      <span className="mov-txt">
                        <span className="forte">{x.descricao}
                          {x.parcelas && x.parcelas > 1 && <span className="tag">{x.parcela}/{x.parcelas}</span>}
                          {x.origem === 'recorrente' && <span className="tag">assinatura</span>}
                        </span>
                        <span className="sub"><i className="ponto" style={{ background: cor }} />{cat?.nome ?? 'Sem categoria'}{pag ? ` · ${pag}` : ''}</span>
                      </span>
                      <span className="mov-valor">− {fmt(x.valor)}{x.fotoId
                        ? <button className="comprovante" aria-label={`Ver comprovante de ${x.descricao}`} title="Comprovante anexado (clique para ver)" onClick={() => setFoto(x.fotoId!)}><Icone n="check" s={12} w={3} /></button>
                        : <span className="comprovante vazio-c" aria-hidden="true" />}</span>
                      <span className="mov-acoes">
                        {x.lancamentoId ? <>
                          {l && !l.contaId && !l.anterior && <button className="icone-btn mini" aria-label={`Lançar de novo ${x.descricao}`} title="Lançar de novo (com a data de hoje)" onClick={() => repetir(l)}><Icone n="repetir" s={16} /></button>}
                          {EM_TESTE && <button className="icone-btn mini" aria-label={`Criar lembrete sobre ${x.descricao}`} title="Criar lembrete (reembolso, troca, garantia)" onClick={() => novaTarefa({ origem: { tipo: 'lancamento', id: x.lancamentoId! }, sugestoes: [`Pedir reembolso: ${x.descricao}`, `Trocar: ${x.descricao}`, `Conferir garantia: ${x.descricao}`] })}><Icone n="bell" s={16} /></button>}
                          <button className="icone-btn mini" aria-label={`Editar ${x.descricao}`} onClick={() => editar('gasto', x.lancamentoId!)}><Icone n="editar" s={16} /></button>
                          <button className="icone-btn mini" aria-label={`Apagar ${x.descricao}`} onClick={() => apagarCompra(x.lancamentoId!)}><Icone n="lixo" s={16} /></button>
                        </> : <button className="icone-btn mini" aria-label={`Editar assinatura ${x.descricao} em Ajustes`} onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}><Icone n="editar" s={16} /></button>}
                      </span>
                    </div>
                  )
                })}
              </div>
            ))}
            {EM_TESTE && proximaFatura.length > 0 && tipo !== 'entradas' && (
              <details className="lanc-proxima">
                <summary><span className="forte">Compras deste mês que entram na próxima fatura</span><span className="sub">{proximaFatura.length} {proximaFatura.length === 1 ? 'compra' : 'compras'} · {fmt(soma(proximaFatura.map((l) => ({ valor: l.parcela }))))}</span></summary>
                {proximaFatura.map((l) => (
                  <div key={l.id} className="mov" style={{ '--cor': COR_GRUPO[cats[l.categoriaId]?.grupo ?? 'Diversos'] } as React.CSSProperties}>
                    <span className="mov-txt"><span className="forte">{l.descricao}{(l.parcelas ?? 1) > 1 && <span className="tag">1/{l.parcelas}</span>}</span><span className="sub">{dataBR(l.data)} · {cartoes[l.cartaoId!] ?? 'Cartão'} · fatura de {nomeMes(l.fatura).split(' ')[0].toLowerCase()}</span></span>
                    <span className="mov-valor">− {fmt(l.parcela)}<span className="comprovante vazio-c" aria-hidden="true" /></span>
                    <span className="mov-acoes"><button className="icone-btn mini" aria-label={`Editar ${l.descricao}`} onClick={() => editar('gasto', l.id)}><Icone n="editar" s={16} /></button></span>
                  </div>
                ))}
              </details>
            )}
            {EM_TESTE && antecipacoesMes.length > 0 && tipo !== 'entradas' && (
              <div className="lanc-antecipacoes">
                <div className="sub">Pagamentos antecipados de fatura (não são gastos novos: as compras já estão na lista)</div>
                {antecipacoesMes.map((a) => (
                  <div key={a.id} className="mov neutro" style={{ '--cor': '#8a8a93' } as React.CSSProperties}>
                    <span className="mov-txt"><span className="forte">Pagamento antecipado · {cartoes[a.cartaoId] ?? 'Cartão'}</span><span className="sub">{dataBR(a.data)} · fatura de {nomeMes(a.mesRef).split(' ')[0].toLowerCase()}</span></span>
                    <span className="mov-valor muted">{fmt(a.valor)}<span className="comprovante vazio-c" aria-hidden="true" /></span>
                    <span className="mov-acoes" />
                  </div>
                ))}
              </div>
            )}
            <p className="sub" style={{ margin: 0 }}>Compras no cartão aparecem no mês da fatura; cada parcela aparece no dia em que cai neste mês.</p>
          </section>
        </>
      )}
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
