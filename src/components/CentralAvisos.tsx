import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cicloAtual, contasDoMes, itensDoMes, limiteUsado, mediaPorCategoria, periodoCiclo, porCategoria, previsoesDoCiclo, useStore, type Pagina, inicioUso } from '../store'
import type { Estado, PrefAvisos } from '../types'
import { dataBR, fmt, hojeISO, mesDe, somaMes } from '../util'
import { agenda } from './MinhaSemana'
import { resumoDoPlano } from './PlanejarCiclo'
import { Icone, Janela, toast, type NomeIcone } from './ui'
import { usePagarConta } from './PagarConta'
import { EM_TESTE } from '../recursos'
import { orcamentoDoCiclo, tetosDoCiclo } from '../orcamentoCiclo'

/** Um aviso: algo que pede atenção agora. O `id` muda quando o assunto muda (ex.: outro mês), para voltar a avisar. */
export interface Aviso {
  id: string
  nivel: 'urgente' | 'atencao' | 'info'
  icone: NomeIcone
  titulo: string
  texto: string
  ir?: Pagina
  conta?: ReturnType<typeof contasDoMes>[0]
}

const diasEntre = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 864e5)
const quando = (d: number) => d < 0 ? `atrasada há ${-d} ${d === -1 ? 'dia' : 'dias'}` : d === 0 ? 'vence hoje' : d === 1 ? 'vence amanhã' : `vence em ${d} dias`
const diaNoMes = (mes: string, dia: number) => { const ult = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate(); return `${mes}-${String(Math.min(dia, ult)).padStart(2, '0')}` }

/** Tudo o que merece um aviso hoje, do mais urgente ao informativo. */
export function avisosDe(e: Estado, hoje = hojeISO()): Aviso[] {
  const out: Aviso[] = []
  const antec = e.avisos?.diasConta ?? 2
  // 1. Contas e faturas: atrasadas ou vencendo dentro da antecedência escolhida
  const vistas = new Set<string>(), ini = inicioUso(e)
  for (const m of [somaMes(mesDe(hoje), -1), mesDe(hoje), somaMes(mesDe(hoje), 1)]) for (const x of contasDoMes(e, m)) {
    const k = `${x.conta.id}:${x.mesRef}`
    if (x.pago || (x.valor <= 0 && !x.aInformar) || !x.vence || vistas.has(k) || (ini && x.vence < ini)) continue
    const d = diasEntre(hoje, x.vence)
    if (d > antec || d < -45) continue
    vistas.add(k)
    out.push({ id: `conta:${k}:${d < 0 ? 'atraso' : 'vence'}`, nivel: d < 0 ? 'urgente' : d <= 1 ? 'atencao' : 'info', icone: 'cal', titulo: `${x.conta.nome} ${quando(d)}`, texto: `${x.aInformar ? "valor a informar" : fmt(x.valor)} · vencimento ${dataBR(x.vence)}`, ir: x.conta.tipo === 'fatura' ? 'cartoes' : 'contas', conta: x })
  }
  // 2. Da agenda: tarefas atrasadas e de hoje, avisos antecipados (documentos), fechamento do cartão
  for (const x of agenda(e, 2, hoje)) {
    if (EM_TESTE && x.tipo === 'tarefa' && x.data <= hoje) {
      const atras = x.data < hoje
      out.push({ id: `tarefa:${x.plano.id}:${x.data}`, nivel: atras ? 'atencao' : 'info', icone: 'flag', titulo: x.plano.titulo, texto: atras ? `Tarefa atrasada desde ${dataBR(x.data)}` : `Tarefa para hoje${x.plano.hora ? ` às ${x.plano.hora}` : ''}`, ir: 'tarefas' })
    }
    if (EM_TESTE && x.tipo === 'lembrete' && x.data === hoje) out.push({ id: `lembrete:${x.plano.id}:${x.dias}`, nivel: 'atencao', icone: 'bell', titulo: `${x.plano.titulo}: faltam ${x.faltam ?? x.dias} dias`, texto: `Data: ${dataBR(x.plano.data!)}. Bom momento para se organizar.`, ir: x.plano.area === 'documentos' ? 'documentos' : 'tarefas' })
    if (x.tipo === 'fecha' && diasEntre(hoje, x.data) <= 1) out.push({ id: `fecha:${x.cartao}:${x.data}`, nivel: 'info', icone: 'card', titulo: `${x.cartao} fecha ${x.data === hoje ? 'hoje' : 'amanhã'}`, texto: 'A partir do fechamento, as compras vão para a fatura seguinte.', ir: 'cartoes' })
    if (x.tipo === 'aviso') out.push({ id: `taxas:${e.taxas?.atualizadoEm ?? 'nunca'}`, nivel: 'info', icone: 'cresce', titulo: x.texto, texto: 'Sem as taxas atualizadas, a estimativa dos investimentos fica para trás.', ir: 'investimentos' })
  }
  // 3. Lembretes inteligentes, a partir dos próprios dados
  // Entrada prevista com dia certo que já passou e não chegou
  const ciclo = cicloAtual(e), { inicio } = periodoCiclo(e, ciclo)
  for (const p of previsoesDoCiclo(e, ciclo)) {
    if (p.completa || !p.dia || !p.previsto) continue
    let data = diaNoMes(mesDe(inicio), p.dia)
    if (data < inicio) data = diaNoMes(somaMes(mesDe(inicio), 1), p.dia)
    const d = diasEntre(data, hoje)
    if (d >= 2) out.push({ id: `entrada:${ciclo}:${p.tipoId}`, nivel: 'atencao', icone: 'entrada', titulo: `${p.nome} ainda não registrada`, texto: `Prevista para ${dataBR(data)}: faltam ${fmt(p.falta)}. Se já caiu, registre em A receber.`, ir: 'receber' })
  }
  // Cartão perto do limite
  for (const k of e.cartoes) {
    if (!k.limite) continue
    const pct = limiteUsado(e, k.id, mesDe(hoje)) / k.limite
    if (pct >= 0.8) out.push({ id: `limite:${k.id}:${mesDe(hoje)}:${pct >= 1 ? 100 : 80}`, nivel: pct >= 1 ? 'urgente' : 'atencao', icone: 'card', titulo: `${k.nome} com ${Math.round(pct * 100)}% do limite usado`, texto: `Disponível: ${fmt(Math.max(0, k.limite * (1 - pct)))}.`, ir: 'cartoes' })
  }
  // Categoria bem acima da média no mês (só a partir do dia 10, para não avisar cedo demais)
  if (Number(hoje.slice(8)) >= 10) {
    const { media } = mediaPorCategoria(e, mesDe(hoje))
    const tetos = EM_TESTE ? tetosDoCiclo(e, ciclo) : {}
    const cat = porCategoria(itensDoMes(e, mesDe(hoje)))
    const nome = Object.fromEntries(e.categorias.map((c) => [c.id, c.nome]))
    for (const [id, v] of Object.entries(cat)) {
      // Categoria com teto no orçamento do ciclo: o aviso vem do orçamento (abaixo), não da média
      if (id === 'saldo-cartao' || id === 'fatura-importada' || (EM_TESTE && tetos[id]) || !media[id] || v < media[id] * 1.3 || v - media[id] < 50) continue
      out.push({ id: `categoria:${id}:${mesDe(hoje)}`, nivel: 'info', icone: 'balanca', titulo: `${nome[id] ?? 'Sem categoria'} acima do normal`, texto: `${fmt(v)} no mês, contra média de ${fmt(media[id])}.`, ir: 'resumo' })
    }
  }
  // Planejamento do ciclo com saídas maiores que as entradas
  const plano = e.planejamentos[ciclo]
  if (plano?.revisadoEm) {
    const r = resumoDoPlano(e, ciclo, plano)
    if (r.sobra < 0) out.push({ id: `sobra:${ciclo}`, nivel: 'atencao', icone: 'alvo', titulo: 'O ciclo está no vermelho', texto: `As saídas previstas passam das entradas em ${fmt(-r.sobra)}. Vale rever o planejamento.`, ir: 'inicio' })
  }
  // Orçamento do ciclo (1.2, em teste): grupo chegando a 80% do teto ou passando dele; categoria que passou
  if (EM_TESTE) {
    const nomeC = Object.fromEntries(e.categorias.map((c) => [c.id, c.nome]))
    for (const g of orcamentoDoCiclo(e, ciclo) ?? []) {
      if (g.valor <= 0) continue
      const gastoG = g.cats.filter((c) => c.marcada).reduce((t, c) => t + c.gasto, 0), pct = gastoG / g.valor
      if (pct > 1) out.push({ id: `orc:${ciclo}:${g.g}:passou`, nivel: 'atencao', icone: 'moeda', titulo: `${g.g} passou do orçamento`, texto: `${fmt(gastoG)} gastos de ${fmt(g.valor)} no ciclo: ${fmt(gastoG - g.valor)} acima.`, ir: 'orcamentos' })
      else if (pct >= 0.8) out.push({ id: `orc:${ciclo}:${g.g}:80`, nivel: 'info', icone: 'moeda', titulo: `${g.g}: ${Math.round(pct * 100)}% do orçamento`, texto: `Restam ${fmt(g.valor - gastoG)} até o fim do ciclo.`, ir: 'orcamentos' })
      for (const c of g.cats) if (c.marcada && c.valor > 0 && c.gasto > c.valor && pct <= 1)
        out.push({ id: `orc:${ciclo}:${c.id}:passou`, nivel: 'info', icone: 'moeda', titulo: `${nomeC[c.id] ?? c.nome} passou do orçamento`, texto: `${fmt(c.gasto)} de ${fmt(c.valor)} no ciclo. O grupo ainda tem folga.`, ir: 'orcamentos' })
    }
  }
  const ordem = { urgente: 0, atencao: 1, info: 2 }
  return out.sort((a, b) => ordem[a.nivel] - ordem[b.nivel])
}

/** Está no horário silencioso? (aceita intervalo que passa da meia-noite, ex.: 22:00–07:00) */
export function emSilencio(p: PrefAvisos | undefined, agora = new Date()) {
  if (!p?.silencio) return false
  const [ini, fim] = p.silencio
  const h = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
  return ini <= fim ? h >= ini && h < fim : h >= ini || h < fim
}

/** Frase do resumo do dia: o que pede atenção hoje. */
export function resumoDoDia(e: Estado, hoje = hojeISO()) {
  const a = agenda(e, 1, hoje)
  const contas = a.filter((x) => x.tipo === 'conta')
  const tarefas = a.filter((x) => x.tipo === 'tarefa' || x.tipo === 'habito')
  const partes: string[] = []
  if (contas.length) partes.push(`${contas.length} ${contas.length === 1 ? 'conta' : 'contas'} (${fmt(contas.reduce((s, x) => s + (x.tipo === 'conta' ? x.conta.valor : 0), 0))})`)
  if (tarefas.length) partes.push(`${tarefas.length} ${tarefas.length === 1 ? 'tarefa' : 'tarefas'}`)
  return partes.length ? `Hoje: ${partes.join(' e ')}.` : ''
}

const LS_NOTIF = 'ptkash:notificados', LS_RESUMO = 'ptkash:resumo'
const ler = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
const gravar = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* navegador sem armazenamento */ } }
const suporta = () => typeof window !== 'undefined' && 'Notification' in window

/** Fica rodando com o app aberto: notifica avisos novos (fora do silêncio) e mostra o resumo do dia a partir das 8h. */
export function useNotificacoes() {
  const { estado, pronto } = useStore()
  const ref = useRef(estado)
  ref.current = estado
  useEffect(() => {
    if (!pronto) return
    function rodar() {
      const e = ref.current, p = e.avisos, hoje = hojeISO(), agora = new Date()
      if (e.configurado === false || emSilencio(p, agora)) return
      const pode = p?.notificar && suporta() && Notification.permission === 'granted'
      // Resumo do dia: uma vez por dia, a partir das 8h
      if (p?.resumo !== false && agora.getHours() >= 8 && ler(LS_RESUMO) !== hoje) {
        gravar(LS_RESUMO, hoje)
        const txt = resumoDoDia(e, hoje)
        if (!txt) { /* nada para hoje: sem resumo */ }
        else if (pode) new Notification('PTKash · resumo do dia', { body: txt, tag: 'ptkash-resumo' })
        else toast(txt)
      }
      if (!pode) return
      // Avisos novos: cada um notifica uma vez só
      const ja = new Set((ler(LS_NOTIF) ?? '').split('|').filter(Boolean))
      const lidos = new Set(p?.lidos ?? [])
      const novos = avisosDe(e, hoje).filter((a) => a.nivel !== 'info' && !ja.has(a.id) && !lidos.has(a.id))
      for (const a of novos.slice(0, 3)) new Notification(a.titulo, { body: a.texto, tag: a.id })
      novos.forEach((a) => ja.add(a.id))
      gravar(LS_NOTIF, [...ja].slice(-300).join('|'))
    }
    rodar()
    const t = setInterval(rodar, 10 * 60 * 1000)
    return () => clearInterval(t)
  }, [pronto, estado.configurado])
}

/** Botão do sino no menu lateral, com o número de avisos não vistos. */
export function BotaoAvisos() {
  const { estado, pronto } = useStore()
  const [aberto, setAberto] = useState(false)
  const lidos = new Set(estado.avisos?.lidos ?? [])
  const n = pronto ? avisosDe(estado).filter((a) => !lidos.has(a.id)).length : 0
  return (
    <>
      <button title="Avisos" className={`botao-avisos${aberto ? ' on' : ''}`} aria-label={n ? `Avisos: ${n} novos` : 'Avisos'} onClick={() => setAberto(true)}>
        <span className="sino"><Icone n="bell" s={EM_TESTE ? 24 : 20} />{n > 0 && <b className="contador">{n > 9 ? '9+' : n}</b>}</span><span className="txt">Avisos</span><span className="rotulo" aria-hidden="true">Avisos</span>
      </button>
      {aberto && createPortal(<CentralAvisos onFechar={() => setAberto(false)} />, document.body)}
    </>
  )
}

/** A central: lista dos avisos (os vistos ficam mais apagados) e as preferências de notificação. */
export function CentralAvisos({ onFechar }: { onFechar: () => void }) {
  const { estado, atualizar, irPara } = useStore()
  const { pagar, janela } = usePagarConta()
  const [aba, setAba] = useState<'avisos' | 'ajustes'>('avisos')
  const avisos = avisosDe(estado)
  const lidos = new Set(estado.avisos?.lidos ?? [])
  const novos = avisos.filter((a) => !lidos.has(a.id)), vistos = avisos.filter((a) => lidos.has(a.id))
  const mudar = (f: (p: PrefAvisos) => PrefAvisos) => atualizar((s) => ({ ...s, avisos: f(s.avisos ?? {}) }))
  // Guarda só os ids que ainda existem, para a lista não crescer para sempre
  const marcar = (ids: string[]) => mudar((p) => ({ ...p, lidos: [...new Set([...(p.lidos ?? []).filter((x) => avisos.some((a) => a.id === x)), ...ids])] }))
  function ir(a: Aviso) { marcar([a.id]); onFechar(); if (a.ir) irPara(a.ir) }

  const Linha = ({ a, visto }: { a: Aviso; visto?: boolean }) => (
    <div className={`aviso-item ${a.nivel}${visto ? ' visto' : ''}`}>
      <span className="agenda-ic"><Icone n={a.icone} s={16} /></span>
      <div className="aviso-corpo"><div className="forte">{a.titulo}</div><div className="sub">{a.texto}</div></div>
      <div className="aviso-acoes">
        {a.conta && <button className="btn peq" onClick={() => { pagar(a.conta!); marcar([a.id]) }}><Icone n="check" s={14} w={2.8} /> Paguei</button>}
        {a.ir && <button className="btn peq" onClick={() => ir(a)}>Ver</button>}
        {!visto && <button className="icone-btn" aria-label={`Dispensar: ${a.titulo}`} title="Dispensar" onClick={() => marcar([a.id])}><Icone n="x" s={14} /></button>}
      </div>
    </div>
  )

  return (
    <Janela titulo="Avisos" onFechar={onFechar} largura={600}>
      {janela}
      <div className="pills" role="tablist">
        <button role="tab" aria-selected={aba === 'avisos'} className={`pill${aba === 'avisos' ? ' on' : ''}`} onClick={() => setAba('avisos')}>Avisos{novos.length ? ` (${novos.length})` : ''}</button>
        <button role="tab" aria-selected={aba === 'ajustes'} className={`pill${aba === 'ajustes' ? ' on' : ''}`} onClick={() => setAba('ajustes')}>Como avisar</button>
      </div>
      {aba === 'avisos' ? <div className="central-lista">
        {avisos.length === 0 && <p className="vazio">Tudo em dia. Nenhum aviso agora.</p>}
        {novos.map((a) => <Linha key={a.id} a={a} />)}
        {novos.length > 1 && <button className="link" style={{ alignSelf: 'flex-end' }} onClick={() => marcar(novos.map((a) => a.id))}>Marcar todos como vistos</button>}
        {vistos.length > 0 && <><div className="sub-titulo">Já vistos</div>{vistos.map((a) => <Linha key={a.id} a={a} visto />)}</>}
      </div> : <AjustesAvisos />}
    </Janela>
  )
}

/** Preferências: notificação no computador, resumo do dia, antecedência das contas e horário silencioso. */
function AjustesAvisos() {
  const { estado, atualizar } = useStore()
  const p = estado.avisos ?? {}
  const mudar = (x: Partial<PrefAvisos>) => atualizar((s) => ({ ...s, avisos: { ...(s.avisos ?? {}), ...x } }))
  const [perm, setPerm] = useState(suporta() ? Notification.permission : 'denied')
  async function ligar(on: boolean) {
    if (on && suporta() && Notification.permission === 'default') setPerm(await Notification.requestPermission())
    mudar({ notificar: on })
  }
  return (
    <div className="central-ajustes">
      <label className="check-item"><input type="checkbox" checked={!!p.notificar} onChange={(e) => ligar(e.target.checked)} />
        <span><span className="forte">Notificar no computador</span><span className="sub" style={{ display: 'block' }}>{EM_TESTE ? 'Contas vencendo, tarefas do dia e lembretes' : 'Contas vencendo e lembretes'} aparecem no canto da tela enquanto o PTKash estiver aberto (pode estar minimizado).</span></span><span /></label>
      {p.notificar && !suporta() && <p className="nota" style={{ margin: 0 }}>Este navegador não mostra notificações. Os avisos continuam aqui no sino.</p>}
      {p.notificar && suporta() && perm === 'denied' && <p className="nota" style={{ margin: 0 }}>As notificações estão bloqueadas para o PTKash. Libere no cadeado ao lado do endereço do site e volte aqui.</p>}
      <label className="check-item"><input type="checkbox" checked={p.resumo !== false} onChange={(e) => mudar({ resumo: e.target.checked })} />
        <span><span className="forte">Resumo do dia</span><span className="sub" style={{ display: 'block' }}>Ao abrir o app a partir das 8h, um resumo do que vence e do que fazer hoje.</span></span><span /></label>
      <div className="grid2">
        <div className="campo"><label className="label" htmlFor="av-dias">Avisar das contas</label>
          <select id="av-dias" className="input" value={p.diasConta ?? 2} onChange={(e) => mudar({ diasConta: Number(e.target.value) })}>
            {[[0, 'No dia do vencimento'], [1, '1 dia antes'], [2, '2 dias antes'], [3, '3 dias antes'], [5, '5 dias antes'], [7, '1 semana antes']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select></div>
        <div className="campo"><span className="label">Horário silencioso</span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="time" className="input" aria-label="Silêncio a partir de" value={p.silencio?.[0] ?? ''} onChange={(e) => mudar({ silencio: e.target.value ? [e.target.value, p.silencio?.[1] ?? '07:00'] : undefined })} />
            <span className="sub">até</span>
            <input type="time" className="input" aria-label="Silêncio até" value={p.silencio?.[1] ?? ''} disabled={!p.silencio} onChange={(e) => p.silencio && mudar({ silencio: [p.silencio[0], e.target.value || '07:00'] })} />
          </div></div>
      </div>
      <p className="sub" style={{ margin: 0 }}>Avisos com o app fechado e por e-mail precisam de um servidor, que o PTKash ainda não tem. Por enquanto, os avisos chegam com o app aberto e também pelo Google Agenda (Ajustes → Google Agenda).</p>
    </div>
  )
}
