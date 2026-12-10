import { useState } from 'react'
import logo from '../assets/logo.webp'
import { useStore } from '../store'
import { CampoDiaCiclo } from './CampoDiaCiclo'
import { estadoBase, SUGESTOES_CATEGORIAS, SUGESTOES_ENTRADAS } from '../seed'
import { GRUPOS, type Estado, type Grupo } from '../types'
import { fmt, hojeISO, mesDe, nomeMes, parseValor, somaMes, uid, valorParaCampo } from '../util'
import { COR_GRUPO } from './graficos'
import { Icone, toast } from './ui'

/** O app está "sem uso": nunca configurado e só com os dados de teste (ou nada). */
export function precisaPrimeiroAcesso(e: Estado) {
  if (e.configurado === false) return true
  if (e.configurado === true) return false
  return e.lancamentos.every((l) => l.id.startsWith('seed-')) && e.rendas.every((r) => /^r\d$/.test(r.id))
}

const PASSOS = ['Boas-vindas', 'Categorias', 'Entradas', 'Cartões', 'Cobranças no cartão', 'Contas fixas', 'Pronto']
const CORES = ['#7A1C1C', '#2F3238', '#1F3A5F', '#3D2B5C', '#1E4D3A', '#5C4A12']
const SUG_CONTAS = ['Aluguel', 'Conta de luz', 'Conta de água', 'Internet', 'Telefone', 'Academia', 'Condomínio']
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const valorOuVazio = (t: string) => (t.trim() ? parseValor(t) : undefined)
const diaOuVazio = (t: string) => { if (t === '') return undefined; const n = Number(t); return n >= 1 && n <= 31 ? Math.floor(n) : null }

export function PrimeiroAcesso() {
  const { estado, atualizar, substituir, setMes, restaurarTeste } = useStore()
  const [passo, setPasso] = useState(0)
  const mesAtual = mesDe(hojeISO())
  const temTeste = estado.configurado !== false && (estado.lancamentos.length > 0 || estado.rendas.length > 0)

  function comecar() {
    // Começa limpo: estrutura padrão, sem os dados de teste.
    // App com dados de teste (nunca configurado): começa limpo. Configuração em andamento: continua de onde parou.
    if (estado.configurado !== false) substituir(estadoBase())
    setPasso(1)
  }
  function concluir() {
    atualizar((s) => ({ ...s, configurado: true }))
    setMes(mesAtual)
    toast('Tudo pronto! Bom uso do PTKash')
  }

  return (
    <div className="pa-fundo">
      <div className="pa">
        <div className="pa-topo">
          <img src={logo} alt="PTKash" className="pa-logo" />
          {passo > 0 && (
            <ol className="pa-passos" aria-label="Etapas">
              {PASSOS.slice(1).map((p, i) => <li key={p} className={i + 1 === passo ? 'on' : i + 1 < passo ? 'ok' : ''} aria-current={i + 1 === passo ? 'step' : undefined}><span>{i + 1}</span>{p}</li>)}
            </ol>
          )}
        </div>
        <div className="pa-corpo">
          {passo === 0 && <BoasVindas temTeste={temTeste} />}
          {passo === 1 && <PassoCategorias />}
          {passo === 2 && <PassoEntradas />}
          {passo === 3 && <PassoCartoes />}
          {passo === 4 && <PassoCobrancas mesAtual={mesAtual} />}
          {passo === 5 && <PassoContas />}
          {passo === 6 && <PassoPronto />}
        </div>
        <div className="pa-rodape">
          {passo > 0 ? <button className="btn" onClick={() => setPasso(passo - 1)}>Voltar</button>
            /* Só para a fase de testes (até dez/2026): abre o app com novembro, dezembro e janeiro de teste */
            : <button className="btn" title="Abre o app com os dados de teste: novembro (planilha), dezembro e janeiro (simulados)" onClick={restaurarTeste}>Inserir dados de teste</button>}
          <span className="sub">{passo > 0 && passo < 6 ? 'Tudo isso pode ser mudado depois em Ajustes' : ''}</span>
          {passo === 0 && <button className="btn red" onClick={comecar}>Começar configuração</button>}
          {passo > 0 && passo < 6 && <button className="btn red" disabled={passo === 1 && estado.categorias.length === 0} title={passo === 1 && estado.categorias.length === 0 ? 'Cadastre pelo menos uma categoria' : undefined} onClick={() => setPasso(passo + 1)}>Continuar</button>}
          {passo === 6 && <button className="btn red" onClick={concluir}>Começar a usar</button>}
        </div>
      </div>
    </div>
  )
}

function BoasVindas({ temTeste }: { temTeste: boolean }) {
  return (
    <div className="pa-texto">
      <h1>Bem-vindo ao PTKash</h1>
      <p>O PTKash começa vazio: você cadastra do seu jeito. São 5 etapas rápidas:</p>
      <ol className="pa-lista">
        <li><strong>Categorias</strong>: como você quer separar os gastos (mercado, aluguel, lazer…).</li>
        <li><strong>Entradas</strong>: de onde vem o seu dinheiro (salário, comissão…) e o que cai todo mês.</li>
        <li><strong>Cartões</strong>: limite, dia que a fatura fecha e dia que vence.</li>
        <li><strong>Cobranças no cartão</strong>: assinaturas e parcelamentos que já estão rolando.</li>
        <li><strong>Contas fixas</strong>: aluguel, luz, água, internet… com valor e vencimento.</li>
      </ol>
      <p className="muted">Em cada etapa há sugestões que você pode adicionar com um clique. Se não souber algum valor agora, deixe em branco e preencha depois em Ajustes.</p>
      {temTeste && <div className="nota">Os dados de teste (planilha de novembro) serão apagados para você começar do zero.</div>}
    </div>
  )
}

function PassoEntradas() {
  const { estado, atualizar } = useStore()
  const [nome, setNome] = useState('')
  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, tiposEntrada: s.tiposEntrada.map((t) => (t.id === id ? { ...t, [campo]: v } : t)) }))
  const adicionar = (nomeTipo: string, fixa = false, id = uid()) => atualizar((s) => ({ ...s, tiposEntrada: [...s.tiposEntrada, { id, nome: nomeTipo, fixa }] }))
  const sugestoes = SUGESTOES_ENTRADAS.filter((t) => !estado.tiposEntrada.some((x) => x.id === t.id || x.nome === t.nome))
  return (
    <div className="pa-texto">
      <h2>De onde vem o seu dinheiro?</h2>
      <p className="muted">Cadastre os tipos de entrada que você recebe. Marque como <strong>fixa</strong> a que você espera todo mês (salário, vendas…) e coloque o valor previsto: ele aparece como "previsto" e você vai lançando o que realmente receber, mesmo que aos poucos.</p>
      {sugestoes.length > 0 && <div className="pa-chips"><span className="sub" style={{ alignSelf: 'center' }}>Sugestões:</span>{sugestoes.map((t) => <button type="button" key={t.id} className="pill" onClick={() => adicionar(t.nome, t.fixa, t.id)}>+ {t.nome}</button>)}</div>}
      <div className="pa-tabela">
        {estado.tiposEntrada.length === 0 && <p className="vazio">Nenhuma entrada ainda. Use as sugestões ou escreva abaixo.</p>}
        {estado.tiposEntrada.length > 0 && <div className="pa-linha cab c5"><span>Entrada</span><span>Fixa</span><span>Valor previsto</span><span>Dia</span><span /></div>}
        {estado.tiposEntrada.map((t) => (
          <div className="pa-linha c5" key={t.id}>
            <span className="forte">{t.nome}</span>
            <label className="chk"><input type="checkbox" checked={t.fixa} onChange={(e) => editar(t.id, 'fixa', e.target.checked)} aria-label={`${t.nome} é fixa`} /></label>
            <input className="input" inputMode="decimal" placeholder="0,00" aria-label={`Valor previsto de ${t.nome}`} defaultValue={t.valorPrevisto ? valorParaCampo(t.valorPrevisto) : ''}
              onBlur={(e) => { const v = valorOuVazio(e.target.value); if (v === undefined || v >= 0) editar(t.id, 'valorPrevisto', v) }} />
            <input className="input" type="number" min={1} max={31} placeholder="—" aria-label={`Dia de ${t.nome}`} defaultValue={t.dia ?? ''}
              onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(t.id, 'dia', d) }} />
            <button className="icone-btn mini" aria-label={`Remover ${t.nome}`} onClick={() => atualizar((s) => ({ ...s, tiposEntrada: s.tiposEntrada.filter((x) => x.id !== t.id) }))}><Icone n="lixo" s={16} /></button>
          </div>
        ))}
      </div>
      <form className="pa-add" onSubmit={(e) => { e.preventDefault(); if (nome.trim()) { adicionar(nome.trim()); setNome('') } }}>
        <input className="input" placeholder="Outra entrada (ex.: Freela)" aria-label="Nova entrada" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn" type="submit">Adicionar</button>
      </form>
      <div className="pa-ciclo"><CampoDiaCiclo /></div>
    </div>
  )
}

function PassoCartoes() {
  const { estado, atualizar } = useStore()
  const [nome, setNome] = useState('')
  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, cartoes: s.cartoes.map((c) => (c.id === id ? { ...c, [campo]: v } : c)) }))
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const id = uid()
    atualizar((s) => ({ ...s, cartoes: [...s.cartoes, { id, nome: nome.trim(), cor: CORES[s.cartoes.length % CORES.length] }], contas: [...s.contas, { id: `c-${id}`, nome: `Fatura ${nome.trim()}`, valor: 0, tipo: 'fatura', cartaoId: id, faturasPagas: [] }] }))
    setNome('')
  }
  const remover = (id: string) => atualizar((s) => ({ ...s, cartoes: s.cartoes.filter((c) => c.id !== id), contas: s.contas.filter((c) => c.cartaoId !== id), recorrentes: s.recorrentes.filter((r) => r.cartaoId !== id) }))
  return (
    <div className="pa-texto">
      <h2>Seus cartões de crédito</h2>
      <p className="muted">O <strong>dia que fecha</strong> é importante: compras feitas depois dele vão para a fatura do mês seguinte. O <strong>limite</strong> serve para mostrar quanto ainda está disponível.</p>
      {estado.cartoes.map((c) => (
        <div className="pa-cartao" key={c.id} style={{ borderLeftColor: c.cor }}>
          <div className="campo"><label className="label" htmlFor={`pn-${c.id}`}>Nome</label><input id={`pn-${c.id}`} className="input" defaultValue={c.nome} onBlur={(e) => e.target.value.trim() && editar(c.id, 'nome', e.target.value.trim())} /></div>
          <div className="campo"><label className="label" htmlFor={`pl-${c.id}`}>Limite (R$)</label><input id={`pl-${c.id}`} className="input" inputMode="decimal" placeholder="0,00" defaultValue={c.limite ? valorParaCampo(c.limite) : ''} onBlur={(e) => { const v = valorOuVazio(e.target.value); if (v === undefined || v >= 0) editar(c.id, 'limite', v) }} /></div>
          <div className="campo"><label className="label" htmlFor={`pf-${c.id}`}>Dia que fecha</label><input id={`pf-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaFechamento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaFechamento', d) }} /></div>
          <div className="campo"><label className="label" htmlFor={`pv-${c.id}`}>Dia que vence</label><input id={`pv-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaVencimento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaVencimento', d) }} /></div>
          <button className="icone-btn mini" style={{ alignSelf: 'end' }} aria-label={`Remover ${c.nome}`} onClick={() => remover(c.id)}><Icone n="lixo" s={16} /></button>
        </div>
      ))}
      <form className="pa-add" onSubmit={adicionar}>
        <input className="input" placeholder="Outro cartão (ex.: Nubank)" aria-label="Novo cartão" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn" type="submit">Adicionar cartão</button>
      </form>
    </div>
  )
}

function SeletorCategoria({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const { estado } = useStore()
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {GRUPOS.map((g) => <optgroup key={g} label={g}>{estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
    </select>
  )
}

function PassoCobrancas({ mesAtual }: { mesAtual: string }) {
  const { estado, atualizar } = useStore()
  const primeiro = estado.cartoes[0]?.id ?? ''
  const cat0 = estado.categorias[0]?.id ?? ''
  const [rc, setRc] = useState({ cartaoId: primeiro, descricao: '', valor: '', categoriaId: cat0 })
  const [pc, setPc] = useState({ cartaoId: primeiro, descricao: '', parcela: '', atual: '', total: '', categoriaId: cat0 })
  const [erro, setErro] = useState('')
  const nomeCartao = (id: string) => estado.cartoes.find((c) => c.id === id)?.nome ?? ''

  function addRecorrente(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(rc.valor)
    if (!rc.cartaoId || !rc.descricao.trim() || !(v > 0)) { setErro('Assinatura: preencha cartão, descrição e valor.'); return }
    setErro('')
    atualizar((s) => ({ ...s, recorrentes: [...s.recorrentes, { id: uid(), cartaoId: rc.cartaoId, descricao: rc.descricao.trim(), valor: v, categoriaId: rc.categoriaId, inicio: mesAtual }] }))
    setRc({ ...rc, descricao: '', valor: '' })
  }
  function addParcelamento(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(pc.parcela), atual = Number(pc.atual), total = Number(pc.total)
    if (!pc.cartaoId || !pc.descricao.trim() || !(v > 0) || !(total >= 2 && total <= 48) || !(atual >= 1 && atual <= total)) { setErro('Parcelamento: preencha cartão, descrição, valor da parcela e "parcela X de Y" (ex.: 3 de 10).'); return }
    setErro('')
    // A compra é registrada para que a parcela deste mês seja a X: a 1ª caiu (X−1) meses atrás.
    const inicio = somaMes(mesAtual, -(atual - 1))
    atualizar((s) => ({ ...s, lancamentos: [...s.lancamentos, { id: uid(), data: `${inicio}-01`, valor: Math.round(v * total * 100) / 100, descricao: pc.descricao.trim(), categoriaId: pc.categoriaId, pagamento: 'cartao', cartaoId: pc.cartaoId, parcelas: total, anterior: true }] }))
    setPc({ ...pc, descricao: '', parcela: '', atual: '', total: '' })
  }
  const recs = estado.recorrentes
  const parcs = estado.lancamentos.filter((l) => l.pagamento === 'cartao' && (l.parcelas ?? 1) > 1)

  if (!estado.cartoes.length) return <div className="pa-texto"><h2>Cobranças no cartão</h2><p className="muted">Você não cadastrou cartões, então pode pular esta etapa.</p></div>
  return (
    <div className="pa-texto">
      <h2>O que já está sendo cobrado nos cartões</h2>
      <p className="muted">Cadastre aqui o que já vem na fatura todo mês, para os números de {nomeMes(mesAtual)} em diante já saírem certos.</p>
      <div className="pa-duas">
        <form className="card" onSubmit={addRecorrente} aria-label="Assinatura ou cobrança fixa">
          <h2>Assinaturas e cobranças fixas</h2>
          <p className="sub" style={{ margin: 0 }}>Ex.: Netflix, Spotify, plano de celular no cartão.</p>
          <div className="campo"><label className="label" htmlFor="pr-c">Cartão</label><select id="pr-c" className="input" value={rc.cartaoId} onChange={(e) => setRc({ ...rc, cartaoId: e.target.value })}>{estado.cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
          <div className="grid2">
            <div className="campo"><label className="label" htmlFor="pr-d">Descrição</label><input id="pr-d" className="input" value={rc.descricao} onChange={(e) => setRc({ ...rc, descricao: e.target.value })} /></div>
            <div className="campo"><label className="label" htmlFor="pr-v">Valor por mês</label><input id="pr-v" className="input" inputMode="decimal" placeholder="0,00" value={rc.valor} onChange={(e) => setRc({ ...rc, valor: e.target.value })} /></div>
          </div>
          <div className="campo"><label className="label" htmlFor="pr-cat">Categoria</label><SeletorCategoria id="pr-cat" value={rc.categoriaId} onChange={(v) => setRc({ ...rc, categoriaId: v })} /></div>
          <button className="btn" type="submit">Adicionar assinatura</button>
          {recs.map((r) => <div className="linha" key={r.id}><span className="forte">{r.descricao} <span className="sub">· {nomeCartao(r.cartaoId)}</span></span><span className="forte">{fmt(r.valor)}/mês</span></div>)}
        </form>
        <form className="card" onSubmit={addParcelamento} aria-label="Parcelamento em andamento">
          <h2>Parcelamentos em andamento</h2>
          <p className="sub" style={{ margin: 0 }}>Compras parceladas antes de começar a usar o app.</p>
          <div className="campo"><label className="label" htmlFor="pp-c">Cartão</label><select id="pp-c" className="input" value={pc.cartaoId} onChange={(e) => setPc({ ...pc, cartaoId: e.target.value })}>{estado.cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></div>
          <div className="campo"><label className="label" htmlFor="pp-d">Descrição</label><input id="pp-d" className="input" placeholder="Ex.: Geladeira" value={pc.descricao} onChange={(e) => setPc({ ...pc, descricao: e.target.value })} /></div>
          <div className="pa-tres">
            <div className="campo"><label className="label" htmlFor="pp-v">Valor da parcela</label><input id="pp-v" className="input" inputMode="decimal" placeholder="0,00" value={pc.parcela} onChange={(e) => setPc({ ...pc, parcela: e.target.value })} /></div>
            <div className="campo"><label className="label" htmlFor="pp-a">Parcela deste mês</label><input id="pp-a" className="input" type="number" min={1} placeholder="3" value={pc.atual} onChange={(e) => setPc({ ...pc, atual: e.target.value })} /></div>
            <div className="campo"><label className="label" htmlFor="pp-t">De quantas</label><input id="pp-t" className="input" type="number" min={2} max={48} placeholder="10" value={pc.total} onChange={(e) => setPc({ ...pc, total: e.target.value })} /></div>
          </div>
          <div className="campo"><label className="label" htmlFor="pp-cat">Categoria</label><SeletorCategoria id="pp-cat" value={pc.categoriaId} onChange={(v) => setPc({ ...pc, categoriaId: v })} /></div>
          <button className="btn" type="submit">Adicionar parcelamento</button>
          {parcs.map((l) => <div className="linha" key={l.id}><span className="forte">{l.descricao} <span className="sub">· {nomeCartao(l.cartaoId!)}</span></span><span className="forte">{l.parcelas}x de {fmt(l.valor / l.parcelas!)}</span></div>)}
        </form>
      </div>
      {erro && <div className="erro" role="alert">{erro}</div>}
    </div>
  )
}

function PassoContas() {
  const { estado, atualizar } = useStore()
  const [n, setN] = useState({ nome: '', valor: '', dia: '', categoriaId: estado.categorias[0]?.id ?? '' })
  const contas = estado.contas.filter((c) => c.tipo === 'despesa')
  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, contas: s.contas.map((c) => (c.id === id ? { ...c, [campo]: v } : c)) }))
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(n.valor), d = diaOuVazio(n.dia)
    if (!n.nome.trim() || !(v >= 0) || d === null) return
    atualizar((s) => ({ ...s, contas: [...s.contas, { id: uid(), nome: n.nome.trim(), valor: v, diaVencimento: d, tipo: 'despesa', categoriaId: n.categoriaId, faturasPagas: [] }] }))
    setN({ ...n, nome: '', valor: '', dia: '' })
  }
  return (
    <div className="pa-texto">
      <h2>Contas fixas do mês</h2>
      <p className="muted">São as contas que chegam todo mês. Quando você marcar uma como paga, ela vira um gasto do mês. As faturas dos cartões entram sozinhas, não precisa cadastrar.</p>
      <div className="pa-chips"><span className="sub" style={{ alignSelf: 'center' }}>Sugestões:</span>{SUG_CONTAS.filter((x) => !contas.some((c) => c.nome === x)).map((x) => <button type="button" key={x} className="pill" onClick={() => setN({ ...n, nome: x })}>+ {x}</button>)}</div>
      <div className="pa-tabela">
        {contas.length === 0 && <p className="vazio">Nenhuma conta fixa ainda. Use as sugestões ou o formulário abaixo.</p>}
        {contas.length > 0 && <div className="pa-linha cab c4"><span>Conta</span><span>Valor (R$)</span><span>Vence dia</span><span /></div>}
        {contas.map((c) => (
          <div className="pa-linha c4" key={c.id}>
            <span className="forte">{c.nome}</span>
            <input className="input" inputMode="decimal" aria-label={`Valor de ${c.nome}`} defaultValue={valorParaCampo(c.valor)} onBlur={(e) => { const v = parseValor(e.target.value); if (v >= 0) editar(c.id, 'valor', v) }} />
            <input className="input" type="number" min={1} max={31} placeholder="—" aria-label={`Vencimento de ${c.nome}`} defaultValue={c.diaVencimento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaVencimento', d) }} />
            <button className="icone-btn mini" aria-label={`Remover ${c.nome}`} onClick={() => atualizar((s) => ({ ...s, contas: s.contas.filter((x) => x.id !== c.id) }))}><Icone n="lixo" s={16} /></button>
          </div>
        ))}
      </div>
      <form className="pa-add pa-add4" onSubmit={adicionar} aria-label="Nova conta fixa">
        <input className="input" placeholder="Outra conta (ex.: Telefone)" aria-label="Nome da conta" value={n.nome} onChange={(e) => setN({ ...n, nome: e.target.value })} />
        <input className="input" inputMode="decimal" placeholder="Valor" aria-label="Valor da conta" value={n.valor} onChange={(e) => setN({ ...n, valor: e.target.value })} />
        <input className="input" type="number" min={1} max={31} placeholder="Dia" aria-label="Dia de vencimento" value={n.dia} onChange={(e) => setN({ ...n, dia: e.target.value })} />
        <SeletorCategoria id="pc-cat" value={n.categoriaId} onChange={(v) => setN({ ...n, categoriaId: v })} />
        <button className="btn" type="submit">Adicionar</button>
      </form>
    </div>
  )
}

function PassoCategorias() {
  const { estado, atualizar } = useStore()
  const [nome, setNome] = useState('')
  const [grupo, setGrupo] = useState<Grupo>('Vida diária')
  const tem = (n: string) => estado.categorias.some((c) => c.nome.toLowerCase() === n.toLowerCase())
  const adicionar = (lista: { id?: string; nome: string; grupo: Grupo }[]) => atualizar((s) => ({ ...s, categorias: [...s.categorias, ...lista.filter((c) => !s.categorias.some((x) => x.nome.toLowerCase() === c.nome.toLowerCase())).map((c) => ({ id: c.id ?? uid(), nome: c.nome, grupo: c.grupo }))] }))
  const remover = (id: string) => atualizar((s) => ({ ...s, categorias: s.categorias.filter((c) => c.id !== id) }))
  const faltando = SUGESTOES_CATEGORIAS.filter((c) => !tem(c.nome))
  return (
    <div className="pa-texto">
      <h2>Como você quer separar seus gastos?</h2>
      <p className="muted">Escolha as categorias. Clique nas sugestões (vieram da sua planilha) ou crie as suas. Cada categoria fica dentro de um grupo, que é o que aparece no gráfico do painel.</p>
      <form className="pa-add" onSubmit={(e) => { e.preventDefault(); if (nome.trim() && !tem(nome.trim())) { adicionar([{ nome: nome.trim(), grupo }]); setNome('') } }}>
        <input className="input" placeholder="Nova categoria (ex.: Farmácia)" aria-label="Nova categoria" value={nome} onChange={(e) => setNome(e.target.value)} />
        <select className="input" style={{ flex: '0 1 180px' }} aria-label="Grupo da categoria" value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)}>{GRUPOS.map((g) => <option key={g}>{g}</option>)}</select>
        <button className="btn" type="submit">Adicionar</button>
      </form>
      {faltando.length > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => adicionar(faltando)}>Adicionar todas as sugestões ({faltando.length})</button>}
      <div className="pa-grupos">
        {GRUPOS.map((g) => {
          const minhas = estado.categorias.filter((c) => c.grupo === g)
          const sug = SUGESTOES_CATEGORIAS.filter((c) => c.grupo === g && !tem(c.nome))
          return (
            <div key={g} className="pa-grupo">
              <div className="forte"><i className="ponto" style={{ background: COR_GRUPO[g] }} />{g}</div>
              <div className="pa-chips">
                {minhas.map((c) => <span key={c.id} className="chip-cat">{c.nome}<button type="button" aria-label={`Remover ${c.nome}`} onClick={() => remover(c.id)}><Icone n="x" s={12} w={2.4} /></button></span>)}
                {minhas.length === 0 && <span className="sub">Nenhuma ainda</span>}
              </div>
              {sug.length > 0 && <div className="pa-chips">{sug.map((c) => <button type="button" key={c.id} className="pill sugestao" onClick={() => adicionar([c])}>+ {c.nome}</button>)}</div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PassoPronto() {
  const { estado } = useStore()
  const fixas = estado.tiposEntrada.filter((t) => t.fixa)
  const semFechamento = estado.cartoes.filter((c) => !c.diaFechamento)
  return (
    <div className="pa-texto">
      <h1>Tudo pronto!</h1>
      <ul className="pa-resumo">
        <li><Icone n="lista" s={18} /> {plural(estado.categorias.length, 'categoria', 'categorias')}</li>
        <li><Icone n="entrada" s={18} /> {fixas.length ? <>Entradas fixas: {fixas.map((t) => t.nome).join(', ')}</> : 'Nenhuma entrada marcada como fixa'}</li>
        <li><Icone n="card" s={18} /> {plural(estado.cartoes.length, 'cartão', 'cartões')}{semFechamento.length ? <span className="amarelo"> · falta o dia de fechamento de {semFechamento.map((c) => c.nome).join(', ')}</span> : ''}</li>
        <li><Icone n="repetir" s={18} /> {plural(estado.recorrentes.length, 'assinatura', 'assinaturas')} e {plural(estado.lancamentos.filter((l) => (l.parcelas ?? 1) > 1).length, 'parcelamento', 'parcelamentos')} em andamento</li>
        <li><Icone n="cal" s={18} /> {plural(estado.contas.filter((c) => c.tipo === 'despesa').length, 'conta fixa', 'contas fixas')}</li>
      </ul>
      <h2>No dia a dia</h2>
      <ul className="pa-lista">
        <li>Gastou? <strong>Novo gasto</strong> (botão vermelho no menu): valor, categoria, como pagou e, se quiser, a foto da nota.</li>
        <li>Recebeu? <strong>Nova entrada</strong>, ou o botão <strong>Recebi</strong> nas entradas previstas da Visão geral.</li>
        <li>Pagou uma conta fixa? Marque em <strong>Contas a pagar</strong>.</li>
        <li>Compromissos e tarefas vão em <strong>Planos → A fazer</strong>.</li>
      </ul>
    </div>
  )
}
