import { NotaCartao } from '../components/NotaCartao'
import { useRef, useState } from 'react'
import { useStore, primeiraFaturaRecorrente } from '../store'
import { estadoBase, migrar } from '../seed'
import { GRUPOS, type Estado, type Grupo } from '../types'
import { fmt, hojeISO, mesDe, mesFatura, nomeMes, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { Icone, confirmar, toast } from '../components/ui'
import { COR_GRUPO } from '../components/graficos'
import { Atualizacao } from '../components/Atualizacao'
import { AjustesGoogle } from '../components/GoogleAgenda'
import { AjustesConta } from '../components/Conta'
import { BackupAutomatico } from '../components/BackupAutomatico'
import { verNovidades } from '../components/Novidades'
import { googleLiberado } from '../google'
import { CampoDiaCiclo } from '../components/CampoDiaCiclo'
import { JaNoCartao } from '../components/JaNoCartao'
import { EM_TESTE } from '../recursos'

export type Aba = 'categorias' | 'entradas' | 'cartoes' | 'google' | 'dados' | 'conta'
/** Aba pedida por um atalho de outra tela (ex.: "Configurar cartões"); usada uma vez ao abrir Ajustes. */
let abaPedida: Aba | null = null
export function pedirAbaAjustes(a: Aba) { abaPedida = a }
const ABAS: [Aba, string][] = [['categorias', 'Categorias'], ['entradas', 'Tipos de entrada'], ['cartoes', 'Cartões'], ['google', 'Google Agenda'], ['dados', 'Dados e backup'], ['conta', 'Conta']]

export function Ajustes() {
  const [aba, setAba] = useState<Aba>(() => { const a = abaPedida ?? 'categorias'; abaPedida = null; return a })
  const { email, modo } = useStore()
  const abas = ABAS.filter(([id]) => id !== 'google' || googleLiberado(email, modo))
  return (
    <>
      <header className="topo"><div><div className="sub">Configurações do PTKash</div><h1>Ajustes</h1></div></header>
      <div className="abas" role="tablist" aria-label="Seções de ajustes">
        {abas.map(([id, nome]) => <button key={id} role="tab" aria-selected={aba === id} className={aba === id ? 'on' : ''} onClick={() => setAba(id)}>{nome}</button>)}
      </div>
      {aba === 'categorias' && <Categorias />}
      {aba === 'entradas' && <TiposEntrada />}
      {aba === 'cartoes' && <CartoesConfig />}
      {aba === 'google' && <AjustesGoogle />}
      {aba === 'conta' && <AjustesConta />}
      {aba === 'dados' && <Dados />}
    </>
  )
}

// ---------- Categorias ----------
function Categorias() {
  const [abertos, setAbertos] = useState<Set<Grupo>>(new Set())
  const { estado, atualizar } = useStore()
  const [nome, setNome] = useState('')
  const [grupo, setGrupo] = useState<Grupo>('Vida diária')
  const uso = (id: string) => estado.lancamentos.filter((l) => l.categoriaId === id).length

  const renomear = (id: string, novo: string) => { if (novo.trim()) atualizar((s) => ({ ...s, categorias: s.categorias.map((c) => (c.id === id ? { ...c, nome: novo.trim() } : c)) })) }
  const mudarGrupo = (id: string, g: Grupo) => atualizar((s) => ({ ...s, categorias: s.categorias.map((c) => (c.id === id ? { ...c, grupo: g } : c)) }))
  async function excluir(id: string, n: string) {
    const u = uso(id) + estado.recorrentes.filter((r) => r.categoriaId === id).length + estado.contas.filter((c) => c.categoriaId === id).length
    if (id === 'diversos' && u) { toast('"Outros" recebe os gastos de categorias excluídas. Mude a categoria desses gastos antes de excluí-la'); return }
    if (!(await confirmar(u ? `Excluir "${n}"? O que estava nela (${u}) passa para "Outros".` : `Excluir a categoria "${n}"?`))) return
    atualizar((s) => ({
      ...s,
      // Os gastos dela vão para "Outros" (criada se ainda não existir)
      categorias: [...s.categorias.filter((c) => c.id !== id), ...(u && !s.categorias.some((c) => c.id === 'diversos') ? [{ id: 'diversos', nome: 'Outros', grupo: 'Diversos' as Grupo }] : [])],
      lancamentos: s.lancamentos.map((l) => (l.categoriaId === id ? { ...l, categoriaId: 'diversos' } : l)),
      recorrentes: s.recorrentes.map((r) => (r.categoriaId === id ? { ...r, categoriaId: 'diversos' } : r)),
      contas: s.contas.map((c) => (c.categoriaId === id ? { ...c, categoriaId: 'diversos' } : c)),
    }))
  }
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    atualizar((s) => ({ ...s, categorias: [...s.categorias, { id: uid(), nome: nome.trim(), grupo }] }))
    setNome('')
    setAbertos((a) => new Set(a).add(grupo))
    toast('Categoria adicionada')
  }

  return (
    <div className="cols">
      <div className="col-2">
        <div className="grupos-acoes">
          <span className="sub">Clique num grupo para ver e editar as categorias dele.</span>
          <button type="button" className="btn peq" onClick={() => setAbertos(abertos.size === GRUPOS.length ? new Set() : new Set(GRUPOS))}>
            <Icone n={abertos.size === GRUPOS.length ? 'cima' : 'baixo'} s={14} /> {abertos.size === GRUPOS.length ? 'Recolher todos' : 'Expandir todos'}
          </button>
        </div>
        {GRUPOS.map((g) => {
          const cs = estado.categorias.filter((c) => c.grupo === g)
          const aberto = abertos.has(g)
          return (
            <section className="card grupo-cat" key={g}>
              <button type="button" className="grupo-cab" aria-expanded={aberto} onClick={() => setAbertos((a) => { const n = new Set(a); if (n.has(g)) n.delete(g); else n.add(g); return n })}>
                <span className="grupo-tit"><i className="ponto" style={{ background: COR_GRUPO[g] }} />{g}</span>
                <span className="sub grupo-resumo">{aberto ? '' : cs.map((c) => c.nome).join(', ')}</span>
                <span className="sub" style={{ whiteSpace: 'nowrap' }}>{cs.length} {cs.length === 1 ? 'categoria' : 'categorias'}</span>
                <Icone n={aberto ? 'cima' : 'baixo'} s={16} />
              </button>
              {aberto && cs.map((c) => (
                <div className="cfg-linha" key={c.id}>
                  <label className="sr" htmlFor={`cn-${c.id}`}>Nome da categoria</label>
                  <input id={`cn-${c.id}`} className="input" defaultValue={c.nome} onBlur={(e) => e.target.value !== c.nome && renomear(c.id, e.target.value)} />
                  <label className="sr" htmlFor={`cg-${c.id}`}>Grupo de {c.nome}</label>
                  <select id={`cg-${c.id}`} className="input" value={c.grupo} onChange={(e) => mudarGrupo(c.id, e.target.value as Grupo)}>{GRUPOS.map((x) => <option key={x}>{x}</option>)}</select>
                  <button className="icone-btn mini" aria-label={`Excluir ${c.nome}`} onClick={() => excluir(c.id, c.nome)}><Icone n="lixo" s={16} /></button>
                </div>
              ))}
            </section>
          )
        })}
      </div>
      <form className="card col-1" onSubmit={adicionar} aria-label="Nova categoria" style={{ position: 'sticky', top: 20 }}>
        <h2>Nova categoria</h2>
        <div className="campo"><label className="label" htmlFor="nc-nome">Nome</label><input id="nc-nome" className="input" placeholder="Ex.: Farmácia" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        <NotaCartao nome={nome} />
        <div className="campo"><label className="label" htmlFor="nc-grupo">Grupo</label>
          <select id="nc-grupo" className="input" value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)}>{GRUPOS.map((x) => <option key={x}>{x}</option>)}</select></div>
        <button className="btn claro" type="submit">Adicionar categoria</button>
        <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Renomeie direto no campo (salva ao sair dele), troque o grupo ou exclua.</p>
      </form>
    </div>
  )
}

// ---------- Tipos de entrada ----------
function TiposEntrada() {
  const { estado, atualizar } = useStore()
  const [nome, setNome] = useState('')
  const editar = (id: string, campo: 'nome' | 'fixa' | 'valorPrevisto' | 'dia', v: unknown) =>
    atualizar((s) => ({ ...s, tiposEntrada: s.tiposEntrada.map((t) => (t.id === id ? { ...t, [campo]: v } : t)) }))
  async function excluir(id: string, n: string) {
    const u = estado.rendas.filter((r) => r.tipoId === id).length
    if (!(await confirmar(u ? `Excluir o tipo "${n}"? As ${u} entradas já lançadas continuam, só deixam de estar ligadas a ele.` : `Excluir o tipo "${n}"?`))) return
    atualizar((s) => ({ ...s, tiposEntrada: s.tiposEntrada.filter((t) => t.id !== id), rendas: s.rendas.map((r) => (r.tipoId === id ? { ...r, tipoId: undefined } : r)) }))
  }
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    atualizar((s) => ({ ...s, tiposEntrada: [...s.tiposEntrada, { id: uid(), nome: nome.trim(), fixa: false }] }))
    setNome('')
  }
  return (
    <div className="cols">
      <section className="card col-2">
        <div className="card-head"><h2>Tipos de entrada</h2><span className="sub">Entradas do mesmo tipo ficam ligadas entre si</span></div>
        <div className="tabela-wrap">
          <table style={{ minWidth: 520 }}>
            <thead><tr><th>Nome</th><th>Valor previsto todo mês</th><th>Dia</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {estado.tiposEntrada.map((t) => {
                return (
                  <tr key={t.id}>
                    <td><input className="input" aria-label="Nome" defaultValue={t.nome} onBlur={(e) => e.target.value.trim() && e.target.value !== t.nome && editar(t.id, 'nome', e.target.value.trim())} /></td>
                    <td><input className="input mini" aria-label={`Valor previsto de ${t.nome}`} inputMode="decimal" placeholder="0,00" defaultValue={t.valorPrevisto ? valorParaCampo(t.valorPrevisto) : ''}
                      onBlur={(e) => { const v = e.target.value.trim() ? parseValor(e.target.value) : undefined; if (v === undefined || v >= 0) { editar(t.id, 'valorPrevisto', v); editar(t.id, 'fixa', !!v && v > 0) } }} /></td>
                    <td><input className="input mini" style={{ width: 70 }} aria-label={`Dia de ${t.nome}`} type="number" min={1} max={31} defaultValue={t.dia ?? ''}
                      onBlur={(e) => { const n = Number(e.target.value); editar(t.id, 'dia', e.target.value === '' ? undefined : n >= 1 && n <= 31 ? Math.floor(n) : t.dia) }} /></td>
                    <td><button className="icone-btn mini" aria-label={`Excluir ${t.nome}`} onClick={() => excluir(t.id, t.nome)}><Icone n="lixo" s={16} /></button></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>
      <div className="col-1" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
      <section className="card"><CampoDiaCiclo /></section>
      <form className="card" onSubmit={adicionar} aria-label="Novo tipo de entrada">
        <h2>Novo tipo de entrada</h2>
        <div className="campo"><label className="label" htmlFor="nt-nome">Nome</label><input id="nt-nome" className="input" placeholder="Ex.: Freela" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        <button className="btn claro" type="submit">Adicionar tipo</button>
        <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>Entrada <strong>com valor previsto</strong> é esperada todo mês: aparece em "Entradas previstas" e em A receber, e você vai registrando o que chegar. Se o valor muda todo mês, deixe <strong>sem valor</strong> e só registre o que entrar.</p>
      </form>
      </div>
    </div>
  )
}

// ---------- Cartões, limites e recorrentes ----------
const CORES = ['#7A1C1C', '#2F3238', '#1F3A5F', '#3D2B5C', '#1E4D3A', '#5C4A12']
function CartoesConfig() {
  const { estado, atualizar } = useStore()
  const mesAtual = mesDe(hojeISO())
  const [novoCartao, setNovoCartao] = useState('')
  // inicio vazio = automático: a fatura da próxima cobrança (pelo dia e pelo fechamento do cartão)
  const [rc, setRc] = useState({ cartaoId: estado.cartoes[0]?.id ?? '', descricao: '', valor: '', categoriaId: estado.categorias[0]?.id ?? '', inicio: '', dia: '' })
  const diaRc = rc.dia.trim() ? Number(rc.dia) : undefined
  const inicioRc = rc.inicio || primeiraFaturaRecorrente(estado, rc.cartaoId, diaRc && diaRc >= 1 && diaRc <= 31 ? diaRc : undefined)
  const [editRc, setEditRc] = useState<{ id: string; valor: string; dia: string; inicio: string } | null>(null)
  /**
   * Assinatura apontando para uma fatura que já fechou (1.2, em teste): mudaria o valor de uma fatura fechada ou paga
   * e o Saldo atual. Pergunta e sugere começar na fatura da próxima cobrança. Devolve o mês a usar ou null (cancelou).
   */
  async function conferirInicio(cartaoId: string, inicio: string, d: number | undefined, original?: string): Promise<string | null> {
    if (!EM_TESTE || inicio === original) return inicio
    const k = estado.cartoes.find((c) => c.id === cartaoId)
    const aberta = mesFatura(hojeISO(), k?.diaFechamento)
    if (inicio >= aberta) return inicio
    const paga = estado.contas.some((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId && c.faturasPagas.includes(inicio))
    const sug = primeiraFaturaRecorrente(estado, cartaoId, d)
    const ok = await confirmar(`A fatura de ${nomeMes(inicio).toLowerCase()} do ${k?.nome ?? 'cartão'} já fechou${paga ? ' e foi paga' : ''}. Colocar a assinatura nela muda o valor dessa fatura${paga ? ' e o Saldo atual' : ''}. Começar na fatura de ${nomeMes(sug).toLowerCase()}?`)
    return ok ? sug : null
  }
  async function salvarRc() {
    if (!editRc) return
    const v = parseValor(editRc.valor), d = editRc.dia.trim() ? Number(editRc.dia) : undefined
    if (!(v > 0) || (d !== undefined && !(d >= 1 && d <= 31)) || !editRc.inicio) { toast('Confira o valor, o dia (1 a 31) e a primeira fatura'); return }
    const orig = estado.recorrentes.find((r) => r.id === editRc.id)
    const inicio = await conferirInicio(orig?.cartaoId ?? '', editRc.inicio, d, orig?.inicio)
    if (!inicio) return
    atualizar((s) => ({ ...s, recorrentes: s.recorrentes.map((r) => (r.id === editRc.id ? { ...r, valor: v, dia: d, inicio } : r)) }))
    setEditRc(null); toast('Cobrança atualizada')
  }
  const [erroRc, setErroRc] = useState('')

  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, cartoes: s.cartoes.map((c) => (c.id === id ? { ...c, [campo]: v } : c)) }))
  const dia = (t: string) => { if (t === '') return undefined; const n = Number(t); return n >= 1 && n <= 31 ? Math.floor(n) : null }

  function adicionarCartao(e: React.FormEvent) {
    e.preventDefault()
    if (!novoCartao.trim()) return
    const id = uid()
    atualizar((s) => ({
      ...s,
      cartoes: [...s.cartoes, { id, nome: novoCartao.trim(), cor: CORES[s.cartoes.length % CORES.length] }],
      contas: [...s.contas, { id: `c-${id}`, nome: `Fatura ${novoCartao.trim()}`, valor: 0, tipo: 'fatura', cartaoId: id, faturasPagas: [] }],
    }))
    setNovoCartao('')
  }
  async function excluirCartao(id: string, nome: string) {
    if (estado.lancamentos.some((l) => l.cartaoId === id)) { toast(`O ${nome} tem compras lançadas e não pode ser excluído`); return }
    // Cobranças recorrentes que já entraram em faturas fazem parte do histórico: não dá para apagar junto
    if (estado.recorrentes.some((r) => r.cartaoId === id && r.inicio <= mesDe(hojeISO()))) { toast(`O ${nome} tem cobranças recorrentes que já entraram em faturas. Ele fica guardado para o histórico; encerre as cobranças para elas pararem.`); return }
    if (!(await confirmar(`Excluir o ${nome}?`))) return
    atualizar((s) => ({ ...s, cartoes: s.cartoes.filter((c) => c.id !== id), contas: s.contas.filter((c) => c.cartaoId !== id), recorrentes: s.recorrentes.filter((r) => r.cartaoId !== id) }))
  }
  async function adicionarRecorrente(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(rc.valor)
    if (!rc.descricao.trim() || !(v > 0) || !rc.cartaoId || !rc.categoriaId) { setErroRc('Preencha cartão, descrição, categoria e um valor maior que zero.'); return }
    if (diaRc !== undefined && !(diaRc >= 1 && diaRc <= 31)) { setErroRc('O dia da cobrança vai de 1 a 31.'); return }
    setErroRc('')
    const inicio = await conferirInicio(rc.cartaoId, inicioRc, diaRc)
    if (!inicio) return
    atualizar((s) => ({ ...s, recorrentes: [...s.recorrentes, { id: uid(), cartaoId: rc.cartaoId, descricao: rc.descricao.trim(), valor: v, categoriaId: rc.categoriaId, inicio, dia: diaRc }] }))
    setRc({ ...rc, descricao: '', valor: '', dia: '', inicio: '' })
    toast('Recorrente adicionada')
  }
  async function encerrar(id: string, desc: string) {
    if (!(await confirmar(`Encerrar "${desc}"? Ela deixa de aparecer a partir de ${nomeMes(mesAtual)}; os meses anteriores ficam como estão.`))) return
    atualizar((s) => ({ ...s, recorrentes: s.recorrentes.map((r) => (r.id === id ? { ...r, fim: somaMes(mesAtual, -1) } : r)) }))
  }

  return (
    <div className="cols">
      <div className="col-2">
        {estado.cartoes.map((c) => {
          const recs = estado.recorrentes.filter((r) => r.cartaoId === c.id && (!r.fim || r.fim >= mesAtual))
          return (
            <section className="card" key={c.id} style={{ borderLeft: `4px solid ${c.cor}` }}>
              <div className="card-head">
                <input className="input" style={{ maxWidth: 320, fontWeight: 700 }} aria-label="Nome do cartão" defaultValue={c.nome} onBlur={(e) => e.target.value.trim() && editar(c.id, 'nome', e.target.value.trim())} />
                <button className="icone-btn mini" aria-label={`Excluir ${c.nome}`} onClick={() => excluirCartao(c.id, c.nome)}><Icone n="lixo" s={16} /></button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
                <div className="campo"><label className="label" htmlFor={`l-${c.id}`}>Limite (R$)</label>
                  <input id={`l-${c.id}`} className="input" inputMode="decimal" placeholder="0,00" defaultValue={c.limite ? valorParaCampo(c.limite) : ''}
                    onBlur={(e) => { const v = e.target.value.trim() ? parseValor(e.target.value) : undefined; if (v === undefined || v >= 0) editar(c.id, 'limite', v) }} /></div>
                <div className="campo"><label className="label" htmlFor={`f-${c.id}`}>Dia que fecha</label>
                  <input id={`f-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaFechamento ?? ''} onBlur={(e) => { const d = dia(e.target.value); if (d !== null) editar(c.id, 'diaFechamento', d) }} /></div>
                <div className="campo"><label className="label" htmlFor={`v-${c.id}`}>Dia que vence</label>
                  <input id={`v-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaVencimento ?? ''} onBlur={(e) => { const d = dia(e.target.value); if (d !== null) editar(c.id, 'diaVencimento', d) }} /></div>
                <div className="campo"><span className="label">Cor</span>
                  <div className="pills">{CORES.map((cor) => <button type="button" key={cor} className={`cor${c.cor === cor ? ' on' : ''}`} style={{ background: cor }} aria-label={`Cor ${cor}`} aria-pressed={c.cor === cor} onClick={() => editar(c.id, 'cor', cor)} />)}</div></div>
              </div>
              <div className="sub-titulo">Cobranças recorrentes neste cartão</div>
              {recs.length === 0 && <p className="sub" style={{ margin: 0 }}>Nenhuma. Use o formulário ao lado para cadastrar assinaturas e compras fixas.</p>}
              {recs.map((r) => editRc?.id === r.id ? (
                <div className="rc-edit" key={r.id}>
                  <div className="forte">{r.descricao}</div>
                  <div className="rc-edit-campos">
                    <div className="campo"><label className="label" htmlFor={`erv-${r.id}`}>Valor por mês</label><input id={`erv-${r.id}`} className="input" inputMode="decimal" value={editRc.valor} onChange={(e) => setEditRc({ ...editRc, valor: e.target.value })} /></div>
                    <div className="campo"><label className="label" htmlFor={`erd-${r.id}`}>Dia da cobrança</label><input id={`erd-${r.id}`} className="input" type="number" min={1} max={31} placeholder="—" value={editRc.dia} onChange={(e) => setEditRc({ ...editRc, dia: e.target.value })} /></div>
                    <div className="campo"><label className="label" htmlFor={`eri-${r.id}`}>Primeira fatura</label><input id={`eri-${r.id}`} className="input" type="month" value={editRc.inicio} onChange={(e) => setEditRc({ ...editRc, inicio: e.target.value })} /></div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}><button className="btn peq red" onClick={salvarRc}>Salvar</button><button className="btn peq" onClick={() => setEditRc(null)}>Cancelar</button></div>
                </div>
              ) : (
                <div className="linha" key={r.id}>
                  <div style={{ minWidth: 0 }}><div className="forte">{r.descricao}</div><div className="sub">{estado.categorias.find((x) => x.id === r.categoriaId)?.nome}{r.dia ? ` · cobra dia ${r.dia}` : ''} · desde a fatura de {nomeMes(r.inicio).toLowerCase()}</div></div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}><span className="forte">{fmt(r.valor)}/mês</span>
                    <button className="btn peq" onClick={() => setEditRc({ id: r.id, valor: valorParaCampo(r.valor), dia: r.dia ? String(r.dia) : '', inicio: r.inicio })}>Editar</button>
                    <button className="btn peq" onClick={() => encerrar(r.id, r.descricao)}>Encerrar</button></div>
                </div>
              ))}
              <p className="sub" style={{ margin: 0 }}>Compras novas parceladas são lançadas no "Novo gasto", escolhendo o cartão e o número de parcelas.</p>
              <details className="pa-ja">
                <summary>O que já estava neste cartão antes do PTKash? <span className="sub">fatura atual, fatura fechada, parcelamentos, assinaturas</span></summary>
                <JaNoCartao cartao={c} />
              </details>
            </section>
          )
        })}
      </div>
      <div className="col-1">
        <form className="card" onSubmit={adicionarRecorrente} aria-label="Nova cobrança recorrente">
          <h2>Nova cobrança recorrente</h2>
          <div className="campo"><label className="label" htmlFor="rc-c">Cartão</label>
            <select id="rc-c" className="input" value={rc.cartaoId} onChange={(e) => setRc({ ...rc, cartaoId: e.target.value })}>{estado.cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
          <div className="campo"><label className="label" htmlFor="rc-d">Descrição</label><input id="rc-d" className="input" placeholder="Ex.: Streaming, plano de celular" value={rc.descricao} onChange={(e) => setRc({ ...rc, descricao: e.target.value })} /></div>
          <div className="grid2">
            <div className="campo"><label className="label" htmlFor="rc-v">Valor por mês</label><input id="rc-v" className="input" inputMode="decimal" placeholder="0,00" value={rc.valor} onChange={(e) => setRc({ ...rc, valor: e.target.value })} /></div>
            <div className="campo"><label className="label" htmlFor="rc-dia">Dia da cobrança</label><input id="rc-dia" className="input" type="number" min={1} max={31} placeholder="Ex.: 20" value={rc.dia} onChange={(e) => setRc({ ...rc, dia: e.target.value, inicio: '' })} /></div>
          </div>
          <div className="campo"><label className="label" htmlFor="rc-i">Primeira fatura</label><input id="rc-i" className="input" type="month" value={inicioRc} onChange={(e) => setRc({ ...rc, inicio: e.target.value })} /></div>
          <p className="sub" style={{ margin: 0 }}>Pelo dia da cobrança e pelo fechamento do cartão, a primeira cobrança entra na fatura de {nomeMes(inicioRc).toLowerCase()}. Ela só ocupa o limite depois de cobrada.</p>
          <div className="campo"><label className="label" htmlFor="rc-cat">Categoria</label>
            <select id="rc-cat" className="input" value={rc.categoriaId} onChange={(e) => setRc({ ...rc, categoriaId: e.target.value })}>
              {GRUPOS.map((g) => <optgroup key={g} label={g}>{estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
            </select></div>
          {erroRc && <div className="erro" role="alert">{erroRc}</div>}
          <button className="btn claro" type="submit">Adicionar recorrente</button>
        </form>
        <form className="card" onSubmit={adicionarCartao} aria-label="Novo cartão">
          <h2>Novo cartão</h2>
          <div className="campo"><label className="label" htmlFor="ncart">Nome</label><input id="ncart" className="input" placeholder="Ex.: Cartão principal" value={novoCartao} onChange={(e) => setNovoCartao(e.target.value)} /></div>
          <button className="btn" type="submit">Adicionar cartão</button>
        </form>
      </div>
    </div>
  )
}

// ---------- Dados e backup ----------
function Dados() {
  const { estado, substituir, restaurarTeste } = useStore()
  const arq = useRef<HTMLInputElement>(null)
  const [erro, setErro] = useState('')
  async function copiar() {
    try { await navigator.clipboard.writeText(JSON.stringify(estado)); toast('Backup copiado. Cole num arquivo de texto para guardar.') }
    catch { setErro('O navegador não deixou copiar. Use "Baixar backup".') }
  }
  function exportar() {
    const blob = new Blob([JSON.stringify(estado, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `ptkash-backup-${hojeISO()}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  async function importar(f: File) {
    try {
      const e = JSON.parse(await f.text()) as { versao?: number; lancamentos?: unknown }
      if (!(e?.versao === 1 || e?.versao === 2) || !Array.isArray(e.lancamentos)) throw new Error()
      if (!(await confirmar('Substituir todos os dados atuais pelos do arquivo?'))) return
      substituir(migrar(e as never) as Estado)
      toast('Backup importado')
    } catch {
      setErro('Esse arquivo não é um backup válido do PTKash.')
    }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 760 }}>
      <section className="card">
        <h2>Backup</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Guarde o arquivo num lugar seguro (uma pasta do computador ou um drive na nuvem). As fotos dos comprovantes não vão no backup.</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn claro" onClick={exportar}>Baixar backup</button>
          <button className="btn" onClick={copiar}>Copiar backup</button>
          <button className="btn" onClick={() => arq.current?.click()}>Importar backup</button>
          <input ref={arq} type="file" accept="application/json,.json" className="sr" aria-label="Arquivo de backup" onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
        </div>
        {erro && <div className="erro" role="alert">{erro}</div>}
      </section>
      {EM_TESTE && <BackupAutomatico />}
      <section className="card">
        <h2>Versão do app</h2>
        <Atualizacao />
        {EM_TESTE && <button className="link" style={{ alignSelf: 'flex-start' }} onClick={verNovidades}>Ver as novidades da versão 1.2</button>}
      </section>
      <section className="card">
        <h2>Começar do zero</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Apaga <strong>tudo</strong>: gastos, entradas, categorias, tipos de entrada, cartões, cobranças no cartão, contas fixas, pendências, planos e planejamentos. Depois abre o passo a passo de primeiro acesso, como num app recém-instalado. Faça um backup antes se quiser guardar algo.</p>
        <button className="btn red" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await confirmar('Apagar TUDO e começar do zero? Lançamentos, categorias, entradas, cartões, contas, pendências e planos serão apagados. Não dá para desfazer.')) { substituir(estadoBase()); toast('Tudo apagado. Vamos configurar do zero.') } }}>Apagar tudo e começar do zero</button>
      </section>
      <section className="card">
        <h2>Dados de teste</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Insere 3 meses de teste: novembro/2026 (planilha) e dezembro/2026 e janeiro/2027 (simulados, com altos e baixos). Apaga o que foi lançado e configurado antes.</p>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await confirmar('Apagar tudo e inserir os dados de teste (novembro, dezembro e janeiro)?')) { restaurarTeste(); toast('Dados de teste inseridos') } }}>Inserir dados de teste</button>
      </section>
    </div>
  )
}
