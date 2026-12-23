import { useState } from 'react'
import { cicloAtual, nomeCiclo, periodoCiclo, useStore } from '../store'
import { faltaDoOrcamento, itensDoCiclo, orcamentoDoCiclo } from '../orcamentoCiclo'
import { fmt, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { Icone, Janela, Kpi, Topo, confirmar, toast } from '../components/ui'
import { sobraDoCiclo } from '../components/PlanejarCiclo'
import { EditorOrcamento } from '../components/EditorOrcamento'
import { gastoNoCiclo, montarOrcamento, orcamentoInicial } from '../orcamento'
import { COR_GRUPO } from '../components/graficos'
import type { Estado, Grupo, ItemOrcamento, Orcamento } from '../types'
import { GRUPOS } from '../types'
import { NotaCartao } from '../components/NotaCartao'

const NOVA = '__nova'

/**
 * Aba Orçamento (1.2, em teste): orçamento LIVRE do ciclo do mês aberto. A pessoa lista os gastos que pretende ter
 * (nome, categoria e valor: "Mercado do mês", "Vacina do cachorro"…) e acompanha o gasto do ciclo por categoria.
 * O "Orçamento automático" (faixas por grupo) é só uma ferramenta que sugere a lista. Fica fora do passo a passo
 * do planejamento e só começa depois que as contas fixas estão cadastradas.
 */
const normal = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export function Orcamentos() {
  const { estado, mes, atualizar, irPara, setRascunho, abrirModal } = useStore()
  const ciclo = mes // o ciclo é identificado pelo mês em que começa
  const { inicio, fim } = periodoCiclo(estado, ciclo)
  const periodo = `${inicio.slice(8)}/${inicio.slice(5, 7)} a ${fim.slice(8)}/${fim.slice(5, 7)}`
  const [novo, setNovo] = useState(false)
  const [auto, setAuto] = useState(false)
  const fixas = estado.contas.filter((c) => c.tipo === 'despesa')

  if (!fixas.length) {
    return (
      <>
        <Topo sub="Orçamento do ciclo" />
        <section className="card orc-vazio">
          <Icone n="moeda" s={28} cor="var(--yel)" />
          <h2>Primeiro, as contas fixas</h2>
          <p className="sub">O orçamento é o que sobra depois do que você já sabe que vai pagar todo mês. Cadastre suas contas fixas (aluguel, internet, plano de saúde…) e depois volte aqui para planejar os outros gastos do ciclo.</p>
          <button className="btn red" onClick={() => irPara('contas')}>Cadastrar contas fixas</button>
        </section>
      </>
    )
  }

  const itens = itensDoCiclo(estado, ciclo)
  const sobra = sobraDoCiclo(estado, ciclo).sobra
  const gasto = gastoNoCiclo(estado, ciclo)
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const fixasCat = new Set(fixas.map((c) => c.categoriaId).filter(Boolean))
  const planejado = itens.reduce((t, i) => t + i.valor, 0)
  const porCat: Record<string, ItemOrcamento[]> = {}
  for (const i of itens) (porCat[i.categoriaId] ??= []).push(i)
  const gastoPlanejado = Object.keys(porCat).reduce((t, id) => t + Math.min(gasto[id] ?? 0, porCat[id].reduce((s, i) => s + i.valor, 0)), 0)
  // Sem destino: a sobra prevista (que já desconta o que foi gasto) menos o que ainda falta gastar do planejado
  const semDestino = Math.round((sobra - faltaDoOrcamento(estado, ciclo).falta) * 100) / 100
  // O automático divide só o que ainda está sem destino, sem contar os gastos que você listou à mão
  const manuais = itens.filter((i) => !i.auto), porCatM: Record<string, number> = {}
  for (const i of manuais) porCatM[i.categoriaId] = (porCatM[i.categoriaId] ?? 0) + i.valor
  const restaManual = Object.entries(porCatM).reduce((t, [id, v]) => t + Math.max(0, v - (gasto[id] ?? 0)), 0)
  const baseAuto = Math.max(0, Math.round((sobra - restaManual) * 100) / 100)
  const fora = Object.entries(gasto).filter(([id, v]) => v > 0 && !porCat[id] && !fixasCat.has(id) && cats[id]?.grupo !== 'Economias' && cats[id]?.grupo !== 'Obrigações').sort((a, b) => b[1] - a[1])
  const anterior = itensDoCiclo(estado, somaMes(ciclo, -1))
  // Gasto único lançado: um lançamento do ciclo com o mesmo nome e categoria (os do automático são acompanhados pela categoria)
  const lancado = (i: ItemOrcamento) => !i.auto && estado.lancamentos.some((l) => l.categoriaId === i.categoriaId && normal(l.descricao) === normal(i.nome) && l.data >= inicio && l.data <= fim)

  const salvar = (fn: (xs: ItemOrcamento[]) => ItemOrcamento[]) => atualizar((s) => {
    const p = s.planejamentos[ciclo]
    const orc: Orcamento = p?.orcamento ?? { grupos: {}, desmarcadas: [] }
    return { ...s, planejamentos: { ...s.planejamentos, [ciclo]: { ...(p ?? { entradas: {}, contas: {}, pendencias: {} }), orcamento: { ...orc, itens: fn(orc.itens ?? []) } } } }
  })
  function lancar(i: ItemOrcamento) {
    setRascunho({ valor: valorParaCampo(i.valor), descricao: i.nome, categoriaId: i.categoriaId })
    abrirModal('gasto')
  }
  async function remover(i: ItemOrcamento) {
    if (await confirmar(`Tirar "${i.nome}" do orçamento?`)) salvar((xs) => xs.filter((x) => x.id !== i.id))
  }
  function repetir() {
    salvar((xs) => [...xs, ...anterior.filter((a) => !xs.some((x) => normal(x.nome) === normal(a.nome) && x.categoriaId === a.categoriaId)).map((a) => ({ ...a, id: uid() }))])
    toast(`Lista do ciclo ${nomeCiclo(estado, somaMes(ciclo, -1))} copiada`)
  }

  return (
    <>
      <Topo sub={`Orçamento do ciclo · ${periodo}`} />
      <div className="kpis k3">
        <Kpi label="Sobra prevista" valor={fmt(sobra)} nota="Até o fim do ciclo, já sem as contas fixas e faturas" cor="var(--yel)" />
        <Kpi label="Planejado" valor={fmt(planejado)} nota={`${itens.length} ${itens.length === 1 ? 'gasto' : 'gastos'} · ${fmt(gastoPlanejado)} já gastos`} cor="#7fb3ff" />
        <Kpi label={semDestino >= 0 ? 'Sem destino' : 'Passou da sobra'} valor={fmt(Math.abs(semDestino))} nota={semDestino >= 0 ? 'Livre para o que aparecer' : 'O planejado passa do que deve sobrar'} cor={semDestino >= 0 ? '#5fc9ae' : 'var(--red-txt)'} />
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Gastos planejados</h2>
          <div className="orc-acoes">
            {anterior.length > 0 && <button className="btn peq" onClick={repetir}><Icone n="repetir" s={14} /> Repetir o ciclo passado</button>}
            <button className="btn peq" onClick={() => setAuto(true)}><Icone n="moeda" s={14} /> Orçamento automático</button>
            <button className={`btn peq${novo ? '' : ' red'}`} onClick={() => setNovo(!novo)}>{novo ? 'Fechar' : <><Icone n="plus" s={14} /> Adicionar gasto</>}</button>
          </div>
        </div>
        {novo && <FormItem estado={estado} fixasCat={fixasCat} onSalvar={(i) => { salvar((xs) => [...xs, i]); toast(`${i.nome} no orçamento`) }} />}
        {!itens.length && !novo && <p className="vazio">Liste o que você pretende gastar neste ciclo: o mercado do mês, a vacina do cachorro, um presente… Ou use o Orçamento automático para começar com uma sugestão.</p>}
        {Object.entries(porCat).sort((a, b) => (cats[a[0]]?.nome ?? '').localeCompare(cats[b[0]]?.nome ?? '')).map(([id, xs]) => {
          const plan = xs.reduce((t, i) => t + i.valor, 0), g = gasto[id] ?? 0, pct = plan ? Math.min(100, (g / plan) * 100) : 0
          return (
            <div key={id} className="orc-cat" style={{ '--cor': COR_GRUPO[cats[id]?.grupo ?? 'Diversos'] } as React.CSSProperties}>
              <div className="linha"><span className="forte"><i className="ponto" style={{ background: COR_GRUPO[cats[id]?.grupo ?? 'Diversos'] }} />{cats[id]?.nome ?? 'Sem categoria'}</span>
                <span className={`sub${g > plan ? ' vermelho' : ''}`}>{fmt(g)} de {fmt(plan)}{g > plan ? ` · passou ${fmt(g - plan)}` : ` · restam ${fmt(plan - g)}`}</span></div>
              <div className="barra"><div className={g > plan ? 'red' : 'yel'} style={{ width: `${pct}%` }} /></div>
              {xs.map((i) => {
                const feito = lancado(i)
                return (
                  <div key={i.id} className="orc-item">
                    <span className="orc-nome">{feito && <span className="ok-mini" title="Já lançado neste ciclo"><Icone n="check" s={12} w={3} /></span>}{i.nome}{i.auto && <span className="tag">automático</span>}</span>
                    <input className="input mini" inputMode="decimal" aria-label={`Valor de ${i.nome}`} key={`${i.id}-${i.valor}`} defaultValue={valorParaCampo(i.valor)}
                      onBlur={(e) => { const v = parseValor(e.target.value); if (v > 0 && v !== i.valor) salvar((ys) => ys.map((y) => (y.id === i.id ? { ...y, valor: v, auto: undefined } : y))) }} />
                    {!feito && <button className="btn peq" onClick={() => lancar(i)}><Icone n="saida" s={14} /> Lançar gasto</button>}
                    <button className="icone-btn mini" aria-label={`Tirar ${i.nome}`} onClick={() => remover(i)}><Icone n="lixo" s={16} /></button>
                  </div>
                )
              })}
            </div>
          )
        })}
      </section>

      {fora.length > 0 && (
        <section className="card">
          <div className="card-head"><h2>Fora do orçamento</h2><span className="sub">Gastos do ciclo em categorias que você não planejou</span></div>
          {fora.map(([id, v]) => (
            <div className="linha" key={id}>
              <span><i className="ponto" style={{ background: COR_GRUPO[cats[id]?.grupo ?? 'Diversos'] }} />{cats[id]?.nome ?? 'Sem categoria'}</span>
              <span className="forte">{fmt(v)} <button className="link" onClick={() => salvar((xs) => [...xs, { id: uid(), nome: cats[id]?.nome ?? 'Gasto', categoriaId: id, valor: v }])}>Planejar</button></span>
            </div>
          ))}
        </section>
      )}
      {auto && <OrcamentoAutomatico ciclo={ciclo} sobra={baseAuto} onFechar={() => setAuto(false)}
        onUsar={(novos) => { salvar((xs) => [...xs.filter((x) => !x.auto), ...novos.filter((n) => !xs.some((x) => !x.auto && x.categoriaId === n.categoriaId))]); setAuto(false); toast('Sugestão do orçamento automático na lista') }} />}
    </>
  )
}

function FormItem({ estado, fixasCat, onSalvar }: { estado: Estado; fixasCat: Set<string | undefined>; onSalvar: (i: ItemOrcamento) => void }) {
  const opcoes = estado.categorias.filter((c) => !fixasCat.has(c.id) && c.grupo !== 'Economias' && c.id !== 'saldo-cartao')
  const [nome, setNome] = useState('')
  const [cat, setCat] = useState(opcoes[0]?.id ?? NOVA)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  // Nova categoria direto daqui (igual em Ajustes → Categorias)
  const { atualizar } = useStore()
  const [novaNome, setNovaNome] = useState('')
  const [novaGrupo, setNovaGrupo] = useState<Grupo>('Vida diária')
  const criando = cat === NOVA
  function criarCategoria() {
    const n = novaNome.trim()
    if (!n) { setErro('Digite o nome da categoria.'); return }
    const existe = estado.categorias.find((c) => normal(c.nome) === normal(n))
    if (existe) { setCat(existe.id); setNovaNome(''); setErro(''); return }
    const id = uid()
    atualizar((st) => ({ ...st, categorias: [...st.categorias, { id, nome: n, grupo: novaGrupo }] }))
    setCat(id); setNovaNome(''); setErro('')
    toast(`Categoria ${n} criada`)
  }
  function enviar(e: React.FormEvent) {
    e.preventDefault()
    if (criando) { criarCategoria(); return }
    const v = parseValor(valor)
    if (!(v > 0) || !cat) { setErro('Escolha a categoria e digite um valor.'); return }
    onSalvar({ id: uid(), nome: nome.trim() || estado.categorias.find((c) => c.id === cat)?.nome || 'Gasto', categoriaId: cat, valor: v })
    setNome(''); setValor(''); setErro('')
  }
  return (
    <form className="form orc-form" onSubmit={enviar}>
      <div className="grid3">
        <div className="campo"><label className="label" htmlFor="oi-nome">O que é</label><input id="oi-nome" className="input" placeholder="Ex.: Mercado do mês, vacina do cachorro" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        <div className="campo"><label className="label" htmlFor="oi-cat">Categoria</label>
          <select id="oi-cat" className="input" value={cat} onChange={(e) => setCat(e.target.value)}>{opcoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}<option value={NOVA}>+ Nova categoria…</option></select></div>
        <div className="campo"><label className="label" htmlFor="oi-valor">Quanto (R$)</label><input id="oi-valor" className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
      </div>
      {criando && <div className="orc-nova-cat">
        <div className="campo"><label className="label" htmlFor="oi-nc-nome">Nome da nova categoria</label><input id="oi-nc-nome" className="input" placeholder="Ex.: Pet" value={novaNome} onChange={(e) => setNovaNome(e.target.value)} autoFocus /></div>
        <div className="campo"><label className="label" htmlFor="oi-nc-grupo">Grupo</label>
          <select id="oi-nc-grupo" className="input" value={novaGrupo} onChange={(e) => setNovaGrupo(e.target.value as Grupo)}>{GRUPOS.filter((g) => g !== 'Economias').map((g) => <option key={g}>{g}</option>)}</select></div>
        <button type="button" className="btn" onClick={criarCategoria}>Criar categoria</button>
        <NotaCartao nome={novaNome} />
      </div>}
      {erro && <p className="erro">{erro}</p>}
      {!criando && <button className="btn red">Adicionar ao orçamento</button>}
    </form>
  )
}

/** Ferramenta opcional: as faixas por grupo sugerem um valor por categoria, que vira itens da lista (marcados "automático"). */
function OrcamentoAutomatico({ ciclo, sobra, onFechar, onUsar }: { ciclo: string; sobra: number; onFechar: () => void; onUsar: (xs: ItemOrcamento[]) => void }) {
  const { estado } = useStore()
  const [orc, setOrc] = useState<Orcamento>(() => estado.planejamentos[ciclo]?.orcamento?.grupos && Object.keys(estado.planejamentos[ciclo]!.orcamento!.grupos).length ? estado.planejamentos[ciclo]!.orcamento! : orcamentoInicial(estado, ciclo))
  const grupos = montarOrcamento(estado, ciclo, orc, sobra)
  return (
    <Janela titulo="Orçamento automático" onFechar={onFechar} largura={760}>
      <p className="sub" style={{ margin: 0 }}>Divide o que ainda está sem destino ({fmt(sobra)}: a sobra prevista menos os gastos que você listou à mão) entre os grupos do dia a dia pelas faixas abaixo. "Usar estes valores" põe um gasto por categoria na sua lista; os que você criou à mão não mudam.</p>
      <EditorOrcamento ciclo={ciclo} orc={orc} sobra={sobra} onChange={setOrc} detalhado />
      <div className="botoes"><button className="btn" onClick={onFechar}>Cancelar</button>
        <button className="btn red" onClick={() => onUsar(grupos.flatMap((g) => g.cats.filter((c) => c.marcada && c.valor > 0).map((c) => ({ id: uid(), nome: c.nome, categoriaId: c.id, valor: c.valor, auto: true }))))}>Usar estes valores</button></div>
    </Janela>
  )
}

/** Bloco do painel (1.2, em teste): quanto ainda pode gastar no ciclo de hoje, grupo a grupo. Só aparece se há gastos planejados. */
export function OrcamentoPainel() {
  const { estado, irPara } = useStore()
  const ciclo = cicloAtual(estado)
  const grupos = (orcamentoDoCiclo(estado, ciclo) ?? []).filter((g) => g.valor > 0)
  if (!grupos.length) return null
  const total = grupos.reduce((t, g) => t + g.valor, 0)
  const gastoDe = (g: (typeof grupos)[0]) => g.cats.filter((c) => c.marcada).reduce((t, c) => t + c.gasto, 0)
  const gasto = grupos.reduce((t, g) => t + gastoDe(g), 0)
  const resta = Math.round((total - gasto) * 100) / 100
  return (
    <section className="card">
      <div className="card-head"><h2>Orçamento do ciclo</h2><button className="link" onClick={() => irPara('orcamentos')}>Ver orçamento</button></div>
      <div className="linha"><span className="sub">{resta >= 0 ? 'Ainda pode gastar' : 'Passou do orçamento'}</span><span className={`forte${resta < 0 ? ' vermelho' : ''}`}>{fmt(Math.abs(resta))}</span></div>
      {grupos.map((g) => {
        const gg = gastoDe(g), pct = Math.min(100, (gg / g.valor) * 100)
        return (
          <div className="meta-mini" key={g.g}>
            <div className="linha"><span className="forte">{g.g}</span><span className="sub">{fmt(gg)} de {fmt(g.valor)}</span></div>
            <div className="barra"><div className={gg > g.valor ? 'red' : 'yel'} style={{ width: `${pct}%` }} /></div>
          </div>
        )
      })}
    </section>
  )
}
