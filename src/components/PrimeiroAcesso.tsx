import { NotaCartao, pareceCartao } from './NotaCartao'
import { useEffect, useRef, useState } from 'react'
import logo from '../assets/logo.webp'
import { useStore } from '../store'
import { CampoDiaCiclo } from './CampoDiaCiclo'
import { JaNoCartao, cartoesComValorPendente } from './JaNoCartao'
import { InstalarApp } from './Conta'
import { descreverRendimento, montarRendimento } from '../pages/Investimentos'
import { estadoBase, SUGESTOES_CATEGORIAS, SUGESTOES_ENTRADAS, TIPOS_INVESTIMENTO } from '../seed'
import { GRUPOS, NOME_RENDIMENTO, type Estado, type Grupo, type TipoRendimento } from '../types'
import { fmt, hojeISO, mesDe, parseValor, uid, valorParaCampo } from '../util'
import { COR_GRUPO } from './graficos'
import { confirmar, Icone, toast } from './ui'

/** O app está "sem uso": nunca configurado e só com os dados de teste (ou nada). */
export function precisaPrimeiroAcesso(e: Estado) {
  if (e.configurado === false) return true
  if (e.configurado === true) return false
  return e.lancamentos.every((l) => l.id.startsWith('seed-')) && e.rendas.every((r) => /^r\d$/.test(r.id))
}

const PASSOS = ['Boas-vindas', 'Categorias', 'Entradas', 'Cartões', 'Contas fixas', 'Investimentos', 'Pronto']
const CORES = ['#7A1C1C', '#2F3238', '#1F3A5F', '#3D2B5C', '#1E4D3A', '#5C4A12']
const SUG_CONTAS = ['Aluguel', 'Conta de luz', 'Conta de água', 'Internet', 'Telefone', 'Academia', 'Condomínio']
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const valorOuVazio = (t: string) => (t.trim() ? parseValor(t) : undefined)
const diaOuVazio = (t: string) => { if (t === '') return undefined; const n = Number(t); return n >= 1 && n <= 31 ? Math.floor(n) : null }

export function PrimeiroAcesso() {
  const { estado, atualizar, substituir, setMes, restaurarTeste, irPara } = useStore()
  const [passo, setPasso] = useState(0)
  /** Antes de sair dos cartões: valor digitado sem "Adicionar" não pode se perder. */
  async function avancar() {
    const p = passo === 3 ? cartoesComValorPendente() : []
    if (passo === 5 && investimentoPendente.atual) {
      const ok = await confirmar(`Você preencheu "${investimentoPendente.atual.nome}" e não clicou em "Adicionar". Adicionar agora e continuar?`)
      if (!ok || !investimentoPendente.atual.gravar()) return
    }
    if (p.length) {
      const nomes = p.map((x) => x.nome).join(', ')
      if (!(await confirmar(`Você digitou um valor em ${nomes} e não clicou em "Adicionar". Adicionar agora e continuar?`))) return
      if (!p.every((x) => x.gravar())) return // faltou algo: fica no passo e mostra o erro no cartão
    }
    setPasso(passo + 1)
  }
  const mesAtual = mesDe(hojeISO())
  const temTeste = estado.configurado !== false && (estado.lancamentos.length > 0 || estado.rendas.length > 0)

  function comecar() {
    // Começa limpo: estrutura padrão, sem os dados de teste.
    // App com dados de teste (nunca configurado): começa limpo. Configuração em andamento: continua de onde parou.
    if (estado.configurado !== false) substituir(estadoBase())
    setPasso(1)
  }
  function concluir() {
    // A primeira conferência da semana fica para o próximo domingo (dá para mudar o dia na própria conferência)
    atualizar((s) => ({ ...s, configurado: true, conferencia: s.conferencia ?? { dia: 0, ultima: hojeISO() } }))
    setMes(mesAtual)
    irPara('inicio')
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
          {passo === 4 && <PassoContas />}
          {passo === 5 && <PassoInvestimentos />}
          {passo === 6 && <PassoPronto />}
        </div>
        <div className="pa-rodape">
          {passo > 0 ? <button className="btn" onClick={() => setPasso(passo - 1)}>Voltar</button>
            /* Só para a fase de testes (até dez/2026): abre o app com novembro, dezembro e janeiro de teste */
            : <button className="btn" title="Abre o app com os dados de teste: novembro (planilha), dezembro e janeiro (simulados)" onClick={restaurarTeste}>Inserir dados de teste</button>}
          <span className="sub">{passo > 0 && passo < 6 ? 'Tudo isso pode ser mudado depois em Ajustes' : ''}</span>
          {passo === 0 && <button className="btn red" onClick={comecar}>Começar configuração</button>}
          {passo > 0 && passo < 6 && <button className="btn red" disabled={passo === 1 && estado.categorias.length === 0} title={passo === 1 && estado.categorias.length === 0 ? 'Cadastre pelo menos uma categoria' : undefined} onClick={avancar}>Continuar</button>}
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
        <li><strong>Cartões</strong>: limite, dia que fecha e dia que vence, e o que já está lançado em cada um (fatura atual, fatura fechada, parcelamentos e assinaturas).</li>
        <li><strong>Contas fixas</strong>: aluguel, luz, água, internet… com valor e vencimento.</li>
        <li><strong>Investimentos</strong>: onde você já guarda dinheiro e o saldo de hoje (opcional).</li>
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
  // Como a entrada chega: todo mês com valor certo (fixa), todo mês com valor que varia (previsão pela média) ou de vez em quando
  const comoEntra = (id: string, v: string) => atualizar((s) => ({ ...s, tiposEntrada: s.tiposEntrada.map((t) => (t.id === id ? { ...t, fixa: v !== 'avulso', variavel: v === 'varia' || undefined } : t)) }))
  const adicionar = (nomeTipo: string, fixa = false, id = uid()) => atualizar((s) => ({ ...s, tiposEntrada: [...s.tiposEntrada, { id, nome: nomeTipo, fixa }] }))
  const sugestoes = SUGESTOES_ENTRADAS.filter((t) => !estado.tiposEntrada.some((x) => x.id === t.id || x.nome === t.nome))
  return (
    <div className="pa-texto">
      <h2>De onde vem o seu dinheiro?</h2>
      <p className="muted">Cadastre os tipos de entrada que você recebe. Diga como cada uma chega: <strong>todo mês com valor certo</strong> (como o salário), <strong>todo mês com valor que varia</strong> (como comissão: o valor é opcional e a previsão usa a média do que entrou) ou <strong>de vez em quando</strong>. Você vai lançando o que realmente receber, mesmo que aos poucos.</p>
      {sugestoes.length > 0 && <div className="pa-chips"><span className="sub" style={{ alignSelf: 'center' }}>Sugestões:</span>{sugestoes.map((t) => <button type="button" key={t.id} className="pill" onClick={() => adicionar(t.nome, t.fixa, t.id)}>+ {t.nome}</button>)}</div>}
      <div className="pa-tabela">
        {estado.tiposEntrada.length === 0 && <p className="vazio">Nenhuma entrada ainda. Use as sugestões ou escreva abaixo.</p>}
        {estado.tiposEntrada.length > 0 && <div className="pa-linha cab c5"><span>Entrada</span><span>Como entra</span><span>Valor previsto</span><span>Dia</span><span /></div>}
        {estado.tiposEntrada.map((t) => (
          <div className="pa-linha c5" key={t.id}>
            <span className="forte">{t.nome}</span>
            <select className="input" aria-label={`Como ${t.nome} entra`} value={t.variavel ? 'varia' : t.fixa ? 'fixo' : 'avulso'} onChange={(e) => comoEntra(t.id, e.target.value)}>
              <option value="fixo">Todo mês, valor certo</option><option value="varia">Todo mês, valor varia</option><option value="avulso">De vez em quando</option></select>
            <input className="input" inputMode="decimal" placeholder={t.variavel ? 'aproximado' : '0,00'} aria-label={`Valor previsto de ${t.nome}`} defaultValue={t.valorPrevisto ? valorParaCampo(t.valorPrevisto) : ''}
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
  const [abertos, setAbertos] = useState<string[]>([])
  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, cartoes: s.cartoes.map((c) => (c.id === id ? { ...c, [campo]: v } : c)) }))
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    const id = uid()
    atualizar((s) => ({ ...s, cartoes: [...s.cartoes, { id, nome: nome.trim(), cor: CORES[s.cartoes.length % CORES.length] }], contas: [...s.contas, { id: `c-${id}`, nome: `Fatura ${nome.trim()}`, valor: 0, tipo: 'fatura', cartaoId: id, faturasPagas: [] }] }))
    setNome('')
    setAbertos((a) => [...a, id]) // já abre o "o que já está neste cartão?"
  }
  const remover = (id: string) => atualizar((s) => ({ ...s, cartoes: s.cartoes.filter((c) => c.id !== id), contas: s.contas.filter((c) => c.cartaoId !== id), recorrentes: s.recorrentes.filter((r) => r.cartaoId !== id) }))
  return (
    <div className="pa-texto">
      <h2>Seus cartões de crédito</h2>
      <p className="muted">O <strong>dia que fecha</strong> é importante: compras feitas depois dele vão para a fatura do mês seguinte. O <strong>limite</strong> serve para mostrar quanto ainda está disponível. Em cada cartão, conte o que já está lançado nele para os números já saírem certos.</p>
      {estado.cartoes.map((c) => (
        <div className="pa-cartao" key={c.id} style={{ borderLeftColor: c.cor }}>
          <div className="campo"><label className="label" htmlFor={`pn-${c.id}`}>Nome</label><input id={`pn-${c.id}`} className="input" defaultValue={c.nome} onBlur={(e) => e.target.value.trim() && editar(c.id, 'nome', e.target.value.trim())} /></div>
          <div className="campo"><label className="label" htmlFor={`pl-${c.id}`}>Limite (R$)</label><input id={`pl-${c.id}`} className="input" inputMode="decimal" placeholder="0,00" defaultValue={c.limite ? valorParaCampo(c.limite) : ''} onBlur={(e) => { const v = valorOuVazio(e.target.value); if (v === undefined || v >= 0) editar(c.id, 'limite', v) }} /></div>
          <div className="campo"><label className="label" htmlFor={`pf-${c.id}`}>Dia que fecha</label><input id={`pf-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaFechamento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaFechamento', d) }} /></div>
          <div className="campo"><label className="label" htmlFor={`pv-${c.id}`}>Dia que vence</label><input id={`pv-${c.id}`} className="input" type="number" min={1} max={31} placeholder="—" defaultValue={c.diaVencimento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaVencimento', d) }} /></div>
          <button className="icone-btn mini" style={{ alignSelf: 'end' }} aria-label={`Remover ${c.nome}`} onClick={() => remover(c.id)}><Icone n="lixo" s={16} /></button>
          <details className="pa-ja" open={abertos.includes(c.id)}>
            <summary>O que já está neste cartão? <span className="sub">fatura atual, fatura fechada, parcelamentos, assinaturas</span></summary>
            <JaNoCartao cartao={c} />
          </details>
        </div>
      ))}
      <form className="pa-add" onSubmit={adicionar}>
        <input className="input" placeholder="Outro cartão (ex.: Cartão principal)" aria-label="Novo cartão" value={nome} onChange={(e) => setNome(e.target.value)} />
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

function PassoContas() {
  const { estado, atualizar } = useStore()
  const [n, setN] = useState({ nome: '', valor: '', dia: '', categoriaId: estado.categorias[0]?.id ?? '', varia: false })
  const contas = estado.contas.filter((c) => c.tipo === 'despesa')
  const editar = (id: string, campo: string, v: unknown) => atualizar((s) => ({ ...s, contas: s.contas.map((c) => (c.id === id ? { ...c, [campo]: v } : c)) }))
  function adicionar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(n.valor), d = diaOuVazio(n.dia)
    if (!n.nome.trim() || d === null || (!n.varia && !(v >= 0))) return
    atualizar((s) => ({ ...s, contas: [...s.contas, { id: uid(), nome: n.nome.trim(), valor: v > 0 ? v : 0, diaVencimento: d, tipo: 'despesa', categoriaId: n.categoriaId, faturasPagas: [], ...(n.varia ? { variavel: true } : {}) }] }))
    setN({ ...n, nome: '', valor: '', dia: '', varia: false })
  }
  return (
    <div className="pa-texto">
      <h2>Contas fixas do mês</h2>
      <p className="muted">São as contas que chegam todo mês. Quando você marcar uma como paga, ela vira um gasto do mês. As faturas dos cartões entram sozinhas, não precisa cadastrar. Conta que muda de valor todo mês (luz, água, gás…)? Marque <strong>varia</strong>: o valor é opcional, a previsão usa a média e o app pergunta o valor quando você pagar.</p>
      <div className="pa-chips"><span className="sub" style={{ alignSelf: 'center' }}>Sugestões:</span>{SUG_CONTAS.filter((x) => !contas.some((c) => c.nome === x)).map((x) => <button type="button" key={x} className="pill" onClick={() => setN({ ...n, nome: x })}>+ {x}</button>)}</div>
      <div className="pa-tabela">
        {contas.length === 0 && <p className="vazio">Nenhuma conta fixa ainda. Use as sugestões ou o formulário abaixo.</p>}
        {contas.length > 0 && <div className="pa-linha cab c4"><span>Conta</span><span>Valor (R$)</span><span>Vence dia</span><span /></div>}
        {contas.map((c) => (
          <div className="pa-linha c4" key={c.id}>
            <span className="forte">{c.nome}<label className="check-linha mini-check"><input type="checkbox" checked={!!c.variavel} onChange={(e) => editar(c.id, 'variavel', e.target.checked || undefined)} aria-label={`O valor de ${c.nome} varia todo mês`} /> varia todo mês</label></span>
            <input className="input" inputMode="decimal" aria-label={`Valor de ${c.nome}`} placeholder={c.variavel ? 'aproximado' : '0,00'} defaultValue={c.valor ? valorParaCampo(c.valor) : ''} onBlur={(e) => { const v = e.target.value.trim() ? parseValor(e.target.value) : 0; if (v >= 0) editar(c.id, 'valor', v) }} />
            <input className="input" type="number" min={1} max={31} placeholder="—" aria-label={`Vencimento de ${c.nome}`} defaultValue={c.diaVencimento ?? ''} onBlur={(e) => { const d = diaOuVazio(e.target.value); if (d !== null) editar(c.id, 'diaVencimento', d) }} />
            <button className="icone-btn mini" aria-label={`Remover ${c.nome}`} onClick={() => atualizar((s) => ({ ...s, contas: s.contas.filter((x) => x.id !== c.id) }))}><Icone n="lixo" s={16} /></button>
          </div>
        ))}
      </div>
      <form className="pa-add pa-add4" onSubmit={adicionar} aria-label="Nova conta fixa">
        <input className="input" placeholder="Outra conta (ex.: Telefone)" aria-label="Nome da conta" value={n.nome} onChange={(e) => setN({ ...n, nome: e.target.value })} />
        <input className="input" inputMode="decimal" placeholder={n.varia ? 'Aproximado' : 'Valor'} aria-label="Valor da conta" value={n.valor} onChange={(e) => setN({ ...n, valor: e.target.value })} />
        <input className="input" type="number" min={1} max={31} placeholder="Dia" aria-label="Dia de vencimento" value={n.dia} onChange={(e) => setN({ ...n, dia: e.target.value })} />
        <SeletorCategoria id="pc-cat" value={n.categoriaId} onChange={(v) => setN({ ...n, categoriaId: v })} />
        <button className="btn" type="submit">Adicionar</button>
      </form>
      <label className="check-linha"><input type="checkbox" checked={n.varia} onChange={(e) => setN({ ...n, varia: e.target.checked })} /> O valor dessa conta varia todo mês</label>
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
      <NotaCartao />
      <form className="pa-add" onSubmit={(e) => { e.preventDefault(); if (nome.trim() && !tem(nome.trim())) { adicionar([{ nome: nome.trim(), grupo }]); setNome('') } }}>
        <input className="input" placeholder="Nova categoria (ex.: Farmácia)" aria-label="Nova categoria" value={nome} onChange={(e) => setNome(e.target.value)} />
        <select className="input" style={{ flex: '0 1 180px' }} aria-label="Grupo da categoria" value={grupo} onChange={(e) => setGrupo(e.target.value as Grupo)}>{GRUPOS.map((g) => <option key={g}>{g}</option>)}</select>
        <button className="btn" type="submit">Adicionar</button>
      </form>
      {pareceCartao(nome) && <p className="sub amarelo" style={{ margin: 0 }}>O cartão você escolhe em Como pagou, no lançamento. A categoria é o que você comprou.</p>}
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

// Investimento preenchido e ainda não adicionado (o "Continuar" confere)
const investimentoPendente: { atual: { nome: string; gravar: () => boolean } | null } = { atual: null }

function PassoInvestimentos() {
  const { estado, atualizar } = useStore()
  const vazio = { nome: '', tipo: TIPOS_INVESTIMENTO[0], instituicao: '', saldo: '', rTipo: 'cdi' as TipoRendimento, rTaxa: '100' }
  const [n, setN] = useState(vazio)
  const [erro, setErro] = useState('')
  const lista = estado.investimentos
  function gravar(): boolean {
    const v = parseValor(n.saldo)
    if (!n.nome.trim()) { setErro('Dê um nome para o investimento (ex.: Reserva no banco).'); return false }
    if (!(v >= 0)) { setErro('Digite o saldo de hoje (pode ser 0,00).'); return false }
    const rend = montarRendimento(n.rTipo, n.rTaxa)
    if (typeof rend === 'string') { setErro(rend); return false }
    atualizar((s) => ({ ...s, investimentos: [...s.investimentos, { id: uid(), nome: n.nome.trim(), tipo: n.tipo, instituicao: n.instituicao.trim() || undefined, rendimento: rend, saldos: [{ data: hojeISO(), valor: v }] }] }))
    setN(vazio); setErro('')
    return true
  }
  const pendente = n.nome.trim() !== '' || n.saldo.trim() !== ''
  const gravarRef = useRef(gravar)
  gravarRef.current = gravar
  useEffect(() => {
    investimentoPendente.atual = pendente ? { nome: n.nome.trim() || 'um investimento', gravar: () => gravarRef.current() } : null
    return () => { investimentoPendente.atual = null }
  }, [pendente, n.nome])
  return (
    <div className="pa-texto">
      <h2>Seus investimentos</h2>
      <p className="muted">Onde você já guarda dinheiro: reserva, CDB, Tesouro, poupança... Coloque o saldo de hoje e como ele rende (ex.: 100% do CDI): com isso o app estima o saldo bruto a cada dia, e você confere com o banco uma vez por semana. Cada aporte entra nas despesas do mês e cada resgate entra como entrada. Se ainda não investe, é só continuar.</p>
      <div className="pa-chips"><span className="sub" style={{ alignSelf: 'center' }}>Sugestões:</span>{SUG_INVEST.filter(([nome]) => !lista.some((i) => i.nome === nome)).map(([nome, tipo]) => <button type="button" key={nome} className="pill" onClick={() => setN({ ...n, nome, tipo })}>+ {nome}</button>)}</div>
      <div className="pa-tabela">
        {lista.length === 0 && <p className="vazio">Nenhum investimento ainda.</p>}
        {lista.length > 0 && <div className="pa-linha cab c3"><span>Investimento</span><span className="direita">Saldo de hoje</span><span /></div>}
        {lista.map((i) => (
          <div className="pa-linha c3" key={i.id}>
            <span><span className="forte">{i.nome}</span><span className="sub" style={{ display: 'block' }}>{[i.tipo, i.instituicao, i.rendimento && descreverRendimento(i.rendimento)].filter(Boolean).join(' · ')}</span></span>
            <span className="forte direita">{fmt(i.saldos[0]?.valor ?? 0)}</span>
            <button className="icone-btn mini" aria-label={`Remover ${i.nome}`} onClick={() => atualizar((s) => ({ ...s, investimentos: s.investimentos.filter((x) => x.id !== i.id) }))}><Icone n="lixo" s={16} /></button>
          </div>
        ))}
      </div>
      <form className="pa-add pa-inv" onSubmit={(e) => { e.preventDefault(); gravar() }} aria-label="Novo investimento">
        <input className="input" placeholder="Nome (ex.: Reserva no banco)" aria-label="Nome do investimento" value={n.nome} onChange={(e) => setN({ ...n, nome: e.target.value })} />
        <select className="input" aria-label="Tipo do investimento" value={n.tipo} onChange={(e) => setN({ ...n, tipo: e.target.value })}>{TIPOS_INVESTIMENTO.map((t) => <option key={t}>{t}</option>)}</select>
        <input className="input" placeholder="Banco ou corretora" aria-label="Instituição" value={n.instituicao} onChange={(e) => setN({ ...n, instituicao: e.target.value })} />
        <input className="input" inputMode="decimal" placeholder="Saldo de hoje" aria-label="Saldo de hoje" value={n.saldo} onChange={(e) => setN({ ...n, saldo: e.target.value })} />
        <select className="input" aria-label="Como rende" value={n.rTipo} onChange={(e) => { const t = e.target.value as TipoRendimento; setN({ ...n, rTipo: t, rTaxa: t === 'cdi' ? '100' : t === 'pre' ? '12' : t === 'ipca' ? '6' : '' }) }}>
          {(['cdi', 'pre', 'ipca', 'poupanca', 'variavel'] as TipoRendimento[]).map((t) => <option key={t} value={t}>{NOME_RENDIMENTO[t]}</option>)}
        </select>
        {['cdi', 'pre', 'ipca'].includes(n.rTipo) && <input className="input" inputMode="decimal" data-sem-mascara="1" aria-label={n.rTipo === 'cdi' ? 'Quantos % do CDI' : n.rTipo === 'pre' ? 'Taxa ao ano (%)' : 'IPCA + quanto (% ao ano)'} placeholder={n.rTipo === 'cdi' ? '% do CDI' : '% ao ano'} value={n.rTaxa} onChange={(e) => setN({ ...n, rTaxa: e.target.value.replace(/[^\d,.]/g, '') })} />}
        <button className={`btn${pendente ? ' red' : ''}`} type="submit">Adicionar</button>
      </form>
      {erro && <div className="erro" role="alert">{erro}</div>}
      {pendente && !erro && <p className="sub amarelo" style={{ margin: 0 }}>Clique em <strong>Adicionar</strong> para guardar este investimento.</p>}
    </div>
  )
}
const SUG_INVEST: [string, string][] = [['Reserva de emergência', 'Reserva de emergência'], ['CDB', 'Renda fixa (CDB, LCI, LCA)'], ['Tesouro Selic', 'Tesouro Direto'], ['Poupança', 'Poupança'], ['Ações', 'Ações e FIIs'], ['Previdência', 'Previdência']]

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
        <li><Icone n="cresce" s={18} /> {estado.investimentos.length ? <>{plural(estado.investimentos.length, 'investimento', 'investimentos')} · {fmt(estado.investimentos.reduce((t, i) => t + (i.saldos[0]?.valor ?? 0), 0))}</> : 'Nenhum investimento'}</li>
      </ul>
      <h2>No dia a dia</h2>
      <ul className="pa-lista">
        <li>Gastou? <strong>Novo gasto</strong> (botão vermelho no menu): valor, categoria, como pagou e, se quiser, a foto da nota.</li>
        <li>Recebeu? <strong>Nova entrada</strong>, ou o botão <strong>Recebi</strong> nas entradas previstas da Visão geral.</li>
        <li>Pagou uma conta fixa? Marque em <strong>Contas a pagar</strong>.</li>
        <li>Compromissos e tarefas vão em <strong>Planos → A fazer</strong>.</li>
      </ul>
      <h2>No computador</h2>
      <p className="muted" style={{ margin: 0 }}>Instale o PTKash para abrir direto pela área de trabalho, como um programa. Dá para fazer depois em Ajustes → Conta.</p>
      <InstalarApp />
    </div>
  )
}
