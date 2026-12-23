import { cicloAtual, cicloDaData, concluirTarefa, contasDoMes, feitosNaSemana, periodoCiclo, previsoesDoCiclo, registrarHabito, sequencia, useStore, type ItemConta, inicioUso } from '../store'
import type { Estado, Plano } from '../types'
import { NOME_AREA, NOME_REPETICAO } from '../types'
import { dataBR, diasEntre, fmt, hojeISO, mesDe, somaMes, valorParaCampo } from '../util'
import { conferenciaPendente } from './ConferenciaSemanal'
import { Icone, toast, type NomeIcone } from './ui'
import { usePagarConta } from './PagarConta'
import { EM_TESTE } from '../recursos'

const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const somaDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const diaNoMes = (mes: string, dia: number) => { const ult = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate(); return `${mes}-${String(Math.min(dia, ult)).padStart(2, '0')}` }

/** Um compromisso da agenda: de onde vem, quando e o que dá para fazer com ele. */
export type ItemAgenda =
  | { tipo: 'tarefa'; data: string; plano: Plano }
  | { tipo: 'semana'; data: string; plano: Plano } // tarefa "esta semana", sem dia certo
  | { tipo: 'lembrete'; data: string; plano: Plano; dias: number; faltam?: number } // aviso antecipado (ex.: documento vence em 30 dias)
  | { tipo: 'habito'; data: string; plano: Plano; feitos: number }
  | { tipo: 'conta'; data: string; conta: ItemConta }
  | { tipo: 'entrada'; data: string; tipoId: string; nome: string; falta?: number }
  | { tipo: 'conferencia'; data: string; pendente: boolean }
  | { tipo: 'planejar'; data: string; ciclo: string }
  | { tipo: 'fecha'; data: string; cartao: string }
  | { tipo: 'aviso'; data: string; texto: string; ir: 'investimentos' }

/** Tudo o que acontece de hoje até `dias` à frente (e o que ficou atrasado), em ordem de data. */
export function agenda(e: Estado, dias = 7, hoje = hojeISO()): ItemAgenda[] {
  const fim = somaDias(hoje, dias - 1)
  const itens: ItemAgenda[] = []
  // Tarefas com data (as atrasadas também) e as da semana (tarefas ainda em teste: só na prévia)
  for (const p of EM_TESTE ? e.planos : []) {
    if (p.feito) continue
    const pausada = !!p.pausadoAte && p.pausadoAte >= hoje
    if (p.habito) {
      if (p.habito.inicio && p.habito.inicio > hoje) continue // hábito que ainda não começou
      // Hábito: aparece hoje enquanto a meta da semana não foi batida e ainda não foi feito hoje
      const feitos = feitosNaSemana(p, hoje)
      if (!pausada && feitos < p.habito.vezes && !p.habito.registros.includes(hoje)) itens.push({ tipo: 'habito', data: hoje, plano: p, feitos })
      continue
    }
    if (pausada && (!p.data || p.data <= p.pausadoAte!)) continue
    if (p.prazo === 'data' && p.data && p.data <= fim) itens.push({ tipo: 'tarefa', data: p.data, plano: p })
    if (p.prazo === 'semana') itens.push({ tipo: 'semana', data: fim, plano: p })
    // Avisos antecipados: no dia de cada aviso (ex.: 60, 30 e 7 dias antes do vencimento)
    if (p.prazo === 'data' && p.data && p.avisoDias) for (const d of p.avisoDias) {
      const dia = somaDias(p.data, -d)
      if (dia >= hoje && dia <= fim && p.data > fim) itens.push({ tipo: 'lembrete', data: dia, plano: p, dias: d })
    }
    // Cadastrado já dentro da janela de aviso (ex.: documento que vence em 45 dias, com aviso de 60): avisa nos
    // primeiros 7 dias depois do cadastro, até chegar o próximo aviso
    if (p.prazo === 'data' && p.data && p.avisoDias?.length && p.data > hoje && p.criadoEm) {
      const criado = p.criadoEm.slice(0, 10)
      const passados = p.avisoDias.filter((d) => somaDias(p.data!, -d) <= criado)
      const proximo = p.avisoDias.filter((d) => somaDias(p.data!, -d) > criado).map((d) => somaDias(p.data!, -d)).sort()[0]
      if (passados.length && somaDias(criado, 7) >= hoje && (!proximo || proximo > hoje)) {
        const d = Math.min(...passados)
        itens.push({ tipo: 'lembrete', data: hoje, plano: p, dias: d, faltam: diasEntre(hoje, p.data) })
      }
    }
  }
  // Contas e faturas sem pagar que vencem até o fim (ou já venceram)
  const vistas = new Set<string>(), ini = inicioUso(e)
  for (const m of [mesDe(hoje), somaMes(mesDe(hoje), 1)]) for (const x of contasDoMes(e, m)) {
    const chave = `${x.conta.id}:${x.mesRef}`
    if (x.pago || (x.valor <= 0 && !x.aInformar) || !x.vence || x.vence > fim || vistas.has(chave) || (ini && x.vence < ini)) continue
    vistas.add(chave); itens.push({ tipo: 'conta', data: x.vence, conta: x })
  }
  // Entradas previstas com dia certo: as do ciclo atual que ainda não chegaram por completo (e as do próximo, se caírem na semana)
  for (const ciclo of [cicloAtual(e), somaMes(cicloAtual(e), 1)]) {
    const { inicio } = periodoCiclo(e, ciclo)
    for (const p of previsoesDoCiclo(e, ciclo)) {
      if (p.completa || !p.dia) continue
      let data = diaNoMes(mesDe(inicio), p.dia)
      if (data < inicio) data = diaNoMes(somaMes(mesDe(inicio), 1), p.dia)
      if (data > fim || (ciclo !== cicloAtual(e) && data < hoje) || (ini && data < ini)) continue
      if (!itens.some((x) => x.tipo === 'entrada' && x.tipoId === p.tipoId)) itens.push({ tipo: 'entrada', data, tipoId: p.tipoId, nome: p.nome, falta: p.previsto ? p.falta : undefined })
    }
  }
  // Conferência da semana: pendente (hoje) ou a próxima no dia escolhido
  if (e.configurado !== false) {
    if (conferenciaPendente(e)) itens.push({ tipo: 'conferencia', data: hoje, pendente: true })
    else {
      const dia = e.conferencia?.dia ?? 0
      const prox = somaDias(hoje, (dia - new Date(hoje + 'T12:00:00').getDay() + 7) % 7 || 7)
      if (prox <= fim) itens.push({ tipo: 'conferencia', data: prox, pendente: false })
    }
  }
  // Planejar o ciclo: o atual ainda sem planejamento, ou o próximo se começa na semana
  const atual = cicloAtual(e)
  if (!e.planejamentos[atual]?.revisadoEm) itens.push({ tipo: 'planejar', data: hoje, ciclo: atual })
  const proxCiclo = somaMes(atual, 1), inicioProx = periodoCiclo(e, proxCiclo).inicio
  if (inicioProx <= fim && !e.planejamentos[proxCiclo]?.revisadoEm) itens.push({ tipo: 'planejar', data: inicioProx, ciclo: proxCiclo })
  // Dia de fechamento dos cartões: a partir dele, as compras vão para a fatura seguinte
  for (const k of e.cartoes) {
    if (!k.diaFechamento) continue
    for (const m of [mesDe(hoje), somaMes(mesDe(hoje), 1)]) {
      const d = diaNoMes(m, k.diaFechamento)
      if (d >= hoje && d <= fim) itens.push({ tipo: 'fecha', data: d, cartao: k.nome })
    }
  }
  // Taxas de referência velhas (só para quem tem investimento que depende delas)
  const usaTaxa = e.investimentos.some((i) => i.rendimento && ['cdi', 'ipca', 'poupanca'].includes(i.rendimento.tipo))
  const tx = e.taxas?.atualizadoEm
  // Automáticas (Banco Central): avisa só se faz mais de 3 dias que não conseguem atualizar; à mão: depois de 45 dias
  const manual = !!e.taxas?.manual, diasTx = tx ? (new Date(hoje + 'T12:00:00').getTime() - new Date(tx + 'T12:00:00').getTime()) / 864e5 : Infinity
  if (usaTaxa && diasTx > (manual ? 45 : 3))
    itens.push({ tipo: 'aviso', data: hoje, texto: manual ? (tx ? 'Atualize o CDI e o IPCA (faz mais de 45 dias)' : 'Informe o CDI e o IPCA para estimar os investimentos') : 'Não consegui buscar o CDI e o IPCA no Banco Central', ir: 'investimentos' })
  const ordem: ItemAgenda['tipo'][] = ['aviso', 'conferencia', 'planejar', 'conta', 'entrada', 'lembrete', 'tarefa', 'habito', 'fecha', 'semana']
  return itens.sort((a, b) => a.data.localeCompare(b.data) || ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))
}

/** Agenda dos próximos dias com o botão certo em cada item. `limite` mostra só os primeiros (no painel). */
export function MinhaSemana({ limite, titulo = 'Minha semana', ocultar = [], dias = 7, esconderVazio }: { limite?: number; titulo?: string; ocultar?: ItemAgenda['tipo'][]; dias?: number; esconderVazio?: boolean }) {
  const { estado, atualizar, abrirModal, irPara, setRascunho } = useStore()
  const { pagar, janela } = usePagarConta()
  const hoje = hojeISO()
  const todos = agenda(estado, dias, hoje).filter((x) => !ocultar.includes(x.tipo))
  const itens = limite ? todos.slice(0, limite) : todos
  const amanha = somaDias(hoje, 1)
  const rotulo = (d: string, semana?: boolean) => semana ? 'Durante a semana' : d < hoje ? 'Atrasado' : d === hoje ? 'Hoje' : d === amanha ? 'Amanhã' : `${SEMANA[new Date(d + 'T12:00:00').getDay()]} ${dataBR(d).slice(0, 5)}`
  const grupos: [string, ItemAgenda[]][] = []
  for (const x of itens) {
    const r = rotulo(x.data, x.tipo === 'semana')
    const g = grupos.find(([n]) => n === r)
    if (g) g[1].push(x); else grupos.push([r, [x]])
  }

  function feito(p: Plano) {
    atualizar((s) => concluirTarefa(s, p.id))
    if (p.valor) {
      // Tarefa com valor: oferece lançar o gasto já preenchido
      setRascunho({ valor: valorParaCampo(p.valor), descricao: p.titulo, categoriaId: p.categoriaId, planoId: p.id })
      abrirModal('gasto')
      toast('Tarefa feita. Confira e salve o gasto')
    } else toast(p.repete ? `Feito. A próxima já está na agenda (${NOME_REPETICAO[p.repete].toLowerCase()})` : 'Feito')
  }

  const linha = (x: ItemAgenda, i: number) => {
    let icone: NomeIcone = 'cal', txt = '', sub = '', valor: number | undefined, acao: React.ReactNode = null, classe = '', aprox = false
    if (x.tipo === 'habito') {
      const p = x.plano
      icone = 'alvo'; txt = p.titulo; sub = `Hábito · ${x.feitos} de ${p.habito!.vezes} nesta semana`
      acao = <button className="btn peq" onClick={() => { atualizar((s) => registrarHabito(s, p.id)); toast(`${p.titulo}: feito hoje`) }}><Icone n="check" s={14} w={2.8} /> Fiz hoje</button>
    } else if (x.tipo === 'lembrete') {
      const p = x.plano
      icone = 'bell'; txt = `${p.titulo}: ${p.area === 'documentos' ? 'vence' : 'é'} em ${x.faltam ?? x.dias} ${(x.faltam ?? x.dias) === 1 ? 'dia' : 'dias'}`; sub = `Data: ${dataBR(p.data!)}${p.area ? ` · ${NOME_AREA[p.area]}` : ''}`
      classe = ' info'
      acao = <button className="btn peq" onClick={() => irPara(p.area === 'documentos' ? 'documentos' : 'tarefas')}>Ver</button>
    } else if (x.tipo === 'tarefa' || x.tipo === 'semana') {
      const p = x.plano, seq = p.repete ? sequencia(estado, p.serie ?? p.id) : 0
      const ck = p.checklist?.length ? `${p.checklist.filter((c) => c.feito).length}/${p.checklist.length} itens` : ''
      icone = p.repete ? 'repetir' : p.area === 'documentos' ? 'receipt' : 'flag'; txt = p.titulo; valor = p.valor
      sub = [p.hora && `às ${p.hora}`, p.area && NOME_AREA[p.area], p.repete && NOME_REPETICAO[p.repete], seq > 1 && `${seq} seguidas`, ck, p.obs].filter(Boolean).join(' · ') || (x.tipo === 'semana' ? 'Esta semana' : 'Tarefa')
      acao = <button className="btn peq" onClick={() => feito(p)}><Icone n="check" s={14} w={2.8} /> Feito</button>
    } else if (x.tipo === 'conta') {
      icone = x.conta.conta.tipo === 'fatura' ? 'card' : 'cal'; txt = x.conta.conta.nome; valor = x.conta.valor; aprox = !!x.conta.aInformar
      sub = x.conta.vence! < hoje ? `Venceu ${dataBR(x.conta.vence!)}` : 'Vence'
      classe = x.conta.vence! < hoje ? ' atrasado' : ''
      acao = <button className="btn peq" onClick={() => pagar(x.conta)}><Icone n="check" s={14} w={2.8} /> Paguei</button>
    } else if (x.tipo === 'entrada') {
      icone = 'entrada'; txt = x.nome; valor = x.falta
      sub = x.data < hoje ? 'Ainda não caiu (previsão)' : 'Previsão de entrada'
      acao = <button className="btn peq" onClick={() => abrirModal(`recebi:${x.tipoId}`)}><Icone n="check" s={14} w={2.8} /> Recebi</button>
    } else if (x.tipo === 'conferencia') {
      icone = 'check'; txt = 'Conferência da semana'; sub = x.pendente ? 'Uns 2 minutos com o app do banco aberto' : 'Dia da conferência'
      acao = x.pendente ? <button className="btn peq red" onClick={() => abrirModal('conferir')}>Conferir</button> : null
    } else if (x.tipo === 'planejar') {
      icone = 'flag'; txt = 'Planejar o ciclo'; sub = x.data <= hoje ? 'O ciclo atual ainda não foi planejado' : 'Começa um novo ciclo'
      acao = x.data <= hoje ? <button className="btn peq" onClick={() => abrirModal(`planejar:${x.ciclo}`)}>Planejar</button> : null
    } else if (x.tipo === 'fecha') {
      icone = 'card'; txt = `${x.cartao} fecha a fatura`; sub = 'Compras a partir deste dia vão para a fatura seguinte'
      classe = ' info'
    } else {
      icone = 'bell'; txt = x.texto; sub = 'Taxas de referência'
      acao = <button className="btn peq" onClick={() => irPara(x.ir)}>Atualizar</button>
    }
    return (
      <div className={`agenda-item${classe}`} key={`${x.tipo}-${i}`}>
        <span className="agenda-ic"><Icone n={icone} s={16} /></span>
        <div className="agenda-txt"><div className="forte">{txt}</div>{sub && <div className="sub">{sub}</div>}</div>
        <span className="agenda-dir">{valor ? <span className="forte">{fmt(valor)}</span> : aprox ? <span className="sub amarelo">valor a informar</span> : null}{acao}</span>
      </div>
    )
  }

  if (esconderVazio && todos.length === 0) return null
  return (
    <section className="card minha-semana">
      {janela}
      <div className="card-head"><h2>{titulo}</h2>
        {limite ? <button className="link" onClick={() => irPara(EM_TESTE ? 'semana' : 'contas')}>{todos.length > itens.length ? `Ver tudo (${todos.length})` : EM_TESTE ? 'Abrir Minha semana' : 'Ver A pagar'}</button> : <span className="sub">Hoje até {dataBR(somaDias(hoje, dias - 1)).slice(0, 5)}</span>}
      </div>
      {itens.length === 0 && <p className="vazio">{EM_TESTE ? 'Semana livre: nada vencendo, nenhuma tarefa marcada.' : 'Nada vencendo nem para receber nestes dias.'}</p>}
      {grupos.map(([nome, xs]) => (
        <div className="agenda-dia" key={nome}>
          <div className={`agenda-rotulo${nome === 'Atrasado' ? ' vermelho' : nome === 'Hoje' ? ' amarelo' : ''}`}>{nome}</div>
          {xs.map(linha)}
        </div>
      ))}
    </section>
  )
}

/** Data em que cai o próximo item de cada ciclo (usado no painel para "até o fim do ciclo"). */
export const fimDoCicloAtual = (e: Estado) => periodoCiclo(e, cicloDaData(e, hojeISO())).fim
