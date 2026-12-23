// Integração com o Google Agenda (só de ida: PTKash → Google).
// Usa o login do Google no próprio navegador (Google Identity Services, "token client"):
// não há servidor nem chave secreta. O acesso vale ~1 hora; depois o Patrick clica em "Sincronizar" de novo.
// Escopo calendar.app.created: o app só enxerga e mexe na agenda "PTKash" que ele mesmo criou.
import type { Estado } from './types'
import { hojeISO } from './util'
import { EM_TESTE, PREVIA } from './recursos'

/** Por enquanto o Google Agenda fica liberado só para estas contas (e na prévia de demonstração, sem conta). */
// Quem pode usar o Google Agenda. Guardamos só a "impressão digital" do e-mail (não o e-mail),
// porque este arquivo vai para o navegador de qualquer visitante.
// Para liberar alguém: node -e "<função digital abaixo>" com o e-mail em minúsculas.
const LIBERADOS = ['26zxkdaxz35'] // Patrick
function digital(s: string, seed = 0) {
  let h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}
/** Layout de celular: na prévia para todos; no site oficial, por enquanto, só para as mesmas contas do Google Agenda. */
export const celularLiberado = (email: string, modo: 'local' | 'nuvem') => PREVIA || (modo === 'nuvem' && LIBERADOS.includes(digital(email.trim().toLowerCase())))
export const googleLiberado = (email: string, modo: 'local' | 'nuvem') => modo === 'local' || LIBERADOS.includes(digital(email.trim().toLowerCase()))

export const GOOGLE_CLIENT_ID = '167540336845-ig1a378beej3hb37n60sapmnsiifi3g0.apps.googleusercontent.com'
const ESCOPO = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'
const FUSO = 'America/Sao_Paulo'
const CHAVE = 'ptkash:google'

// ---------- estado guardado neste navegador ----------
export interface InfoGoogle { calendarioId?: string; ultimaSync?: string; eventos?: number }
export function lerInfo(): InfoGoogle {
  try { return JSON.parse(localStorage.getItem(CHAVE) ?? '{}') } catch { return {} }
}
function gravarInfo(i: InfoGoogle) { try { localStorage.setItem(CHAVE, JSON.stringify(i)) } catch { /* sem armazenamento */ } }
export function esquecer() { try { localStorage.removeItem(CHAVE) } catch { /* nada */ } token = null }

// ---------- login (token de acesso) ----------
interface TokenResp { access_token?: string; expires_in?: number; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResp) => void }
declare global {
  interface Window { google?: { accounts: { oauth2: { initTokenClient: (c: Record<string, unknown>) => TokenClient; revoke: (t: string, cb?: () => void) => void } } } }
}
let token: { valor: string; expira: number } | null = null

// ---------- login sem janelinha (app instalado) ----------
// No app instalado o navegador pode bloquear a janelinha do Google. Aí a própria janela vai ao Google
// e volta por /google.html, que guarda o acesso nesta janela (sessionStorage) e retorna ao app.
const TOKEN_SESSAO = 'ptkash:google-token'
const VOLTA = 'ptkash:google-volta'
const noAppInstalado = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches } catch { return false } }
function guardarToken() { try { if (token) sessionStorage.setItem(TOKEN_SESSAO, JSON.stringify(token)); else sessionStorage.removeItem(TOKEN_SESSAO) } catch { /* nada */ } }
try { const t = JSON.parse(sessionStorage.getItem(TOKEN_SESSAO) ?? 'null'); if (t?.valor && t.expira > Date.now()) token = t } catch { /* nada */ }

/** Leva esta janela à página do Google; a volta é tratada por `voltaDoGoogle`. */
function irAoGoogle() {
  const estado = Math.random().toString(36).slice(2) + Date.now().toString(36)
  try { sessionStorage.setItem('ptkash:google-estado', estado) } catch { /* nada */ }
  const q = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: location.origin + '/google.html', response_type: 'token',
    scope: ESCOPO, state: estado, include_granted_scopes: 'true', ...(lerInfo().calendarioId ? {} : { prompt: 'consent' }),
  })
  location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + q)
}

/** Chamado ao abrir o app: se acabou de voltar do Google, guarda o acesso. null = não veio do Google. */
export function voltaDoGoogle(): { ok: true } | { ok: false; erro: string } | null {
  let v: { token?: { valor: string; expira: number }; erro?: string } | null = null
  try { v = JSON.parse(sessionStorage.getItem(VOLTA) ?? 'null'); sessionStorage.removeItem(VOLTA) } catch { return null }
  if (!v) return null
  if (v.token?.valor) { token = v.token; guardarToken(); return { ok: true } }
  return { ok: false, erro: v.erro === 'access_denied' ? 'Permissão negada no Google.' : 'Não foi possível conectar ao Google. Tente de novo.' }
}
let carregando: Promise<void> | null = null

function carregarGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  carregando ??= new Promise((ok, erro) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => ok()
    s.onerror = () => { carregando = null; erro(new Error('Não foi possível carregar o login do Google. Verifique a internet.')) }
    document.head.appendChild(s)
  })
  return carregando
}

/** Baixa o login do Google antes do clique, para a janela abrir na hora (sem ser bloqueada). */
export function preCarregarGoogle() { carregarGis().catch(() => { /* tenta de novo no clique */ }) }

export const temAcesso = () => !!token && token.expira > Date.now() + 60_000

/** Abre a janela do Google (precisa vir de um clique). Na primeira vez pede permissão; depois só confirma a conta. */
export async function conectar(): Promise<void> {
  if (temAcesso()) return
  if (noAppInstalado()) { irAoGoogle(); return new Promise<void>(() => { /* a janela vai sair para o Google */ }) }
  await carregarGis()
  await new Promise<void>((ok, erro) => {
    const cliente = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: ESCOPO,
      callback: (r: TokenResp) => {
        if (r.error || !r.access_token) { erro(new Error(r.error === 'access_denied' ? 'Permissão negada no Google.' : r.error_description || r.error || 'Falha no login do Google.')); return }
        token = { valor: r.access_token, expira: Date.now() + (r.expires_in ?? 3600) * 1000 }
        guardarToken()
        ok()
      },
      error_callback: (e: { type?: string }) => e?.type === 'popup_failed_to_open' ? irAoGoogle() : erro(new Error(e?.type === 'popup_closed' ? 'A janela do Google foi fechada.' : e?.type === 'popup_failed_to_open' ? 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.' : 'Falha no login do Google.')),
    })
    cliente.requestAccessToken({ prompt: lerInfo().calendarioId ? '' : 'consent' })
  })
}

export function desconectar() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.valor)
  esquecer()
  guardarToken()
}

async function api<T = unknown>(caminho: string, metodo = 'GET', corpo?: unknown): Promise<{ status: number; dados: T }> {
  if (!temAcesso()) throw new Error('Conecte de novo ao Google para sincronizar.')
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${token!.valor}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  if (r.status === 401) { token = null; guardarToken(); throw new Error('O acesso ao Google expirou. Clique em sincronizar de novo.') }
  const texto = await r.text()
  return { status: r.status, dados: (texto ? JSON.parse(texto) : {}) as T }
}

// ---------- o que vira evento ----------
export interface EventoPTKash {
  id: string
  summary: string
  description: string
  start: Record<string, string>
  end: Record<string, string>
  recurrence?: string[]
  reminders: { useDefault: false; overrides: { method: 'popup'; minutes: number }[] }
  colorId?: string
}

// IDs de evento do Google aceitam só letras a-v e números: usamos o id do item em hexadecimal (sempre o mesmo para o mesmo item).
const idEvento = (chave: string) => 'ptk' + [...new TextEncoder().encode(chave)].map((b) => b.toString(16).padStart(2, '0')).join('')
const soma = (iso: string, dias: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10) }
const ultimoDia = (ano: number, mes: number) => new Date(ano, mes, 0).getDate()
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const DESC = 'Criado pelo PTKash. Para mudar, altere no app: as alterações feitas aqui no Google podem ser substituídas.'

function diaInteiro(chave: string, titulo: string, data: string, lembretes: number[], extra: Partial<EventoPTKash> = {}): EventoPTKash {
  return { id: idEvento(chave), summary: titulo, description: DESC, start: { date: data }, end: { date: soma(data, 1) }, reminders: { useDefault: false, overrides: lembretes.map((minutes) => ({ method: 'popup', minutes })) }, ...extra }
}
function horario(chave: string, titulo: string, data: string, hora: string, duracaoMin: number, lembretes: number[]): EventoPTKash {
  const [h, m] = hora.split(':').map(Number)
  const fim = h * 60 + m + duracaoMin
  const hf = `${String(Math.min(23, Math.floor(fim / 60))).padStart(2, '0')}:${String(fim >= 24 * 60 ? 59 : fim % 60).padStart(2, '0')}`
  return {
    id: idEvento(chave), summary: titulo, description: DESC,
    start: { dateTime: `${data}T${hora}:00`, timeZone: FUSO }, end: { dateTime: `${data}T${hf}:00`, timeZone: FUSO },
    reminders: { useDefault: false, overrides: lembretes.map((minutes) => ({ method: 'popup', minutes })) },
  }
}

/** Monta a lista de eventos que a agenda PTKash deve ter agora. */
export function eventosDoEstado(e: Estado, hoje = hojeISO()): EventoPTKash[] {
  const ev: EventoPTKash[] = []
  const [ay, am] = hoje.split('-').map(Number)
  // Primeiro vencimento a partir deste mês (dia ajustado em meses curtos)
  const proximo = (dia: number) => iso(ay, am, Math.min(dia, ultimoDia(ay, am)))
  // Dia 29 a 31: em meses mais curtos o aviso cai no último dia do mês
  const mensal = (dia: number) => [dia > 28 ? `RRULE:FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: dia - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${dia}`]
  // Lembrete às 9h do dia anterior (evento de dia inteiro começa à meia-noite: 15 h antes)
  const VESPERA_9H = 15 * 60

  // Contas fixas: todo mês no dia do vencimento, aviso na véspera
  for (const c of e.contas) {
    if (c.tipo !== 'despesa' || !c.diaVencimento) continue
    ev.push(diaInteiro(`conta:${c.id}`, `Vence: ${c.nome}`, proximo(c.diaVencimento), [VESPERA_9H], { recurrence: mensal(c.diaVencimento), colorId: '11' }))
  }
  // Faturas dos cartões
  for (const k of e.cartoes) {
    if (!k.diaVencimento) continue
    ev.push(diaInteiro(`fatura:${k.id}`, `Vence a fatura do ${k.nome}`, proximo(k.diaVencimento), [VESPERA_9H], { recurrence: mensal(k.diaVencimento), colorId: '11' }))
  }
  // Dia de planejar o ciclo (dia do salário), 9h
  if (e.diaCiclo) {
    const ev1 = horario('ciclo', 'Planejar o ciclo no PTKash', proximo(e.diaCiclo), '09:00', 30, [0])
    ev.push({ ...ev1, recurrence: mensal(e.diaCiclo), colorId: '5' })
  }
  // Conferência da semana: toda semana no dia escolhido (padrão domingo), 10h
  {
    const dia = e.conferencia?.dia ?? 0
    const hojeD = new Date(hoje + 'T12:00:00')
    hojeD.setDate(hojeD.getDate() + ((dia - hojeD.getDay() + 7) % 7))
    const prox = iso(hojeD.getFullYear(), hojeD.getMonth() + 1, hojeD.getDate())
    const ev1 = horario('conferencia', 'Conferência da semana no PTKash', prox, '10:00', 20, [0])
    ev.push({ ...ev1, recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'][dia]}`], colorId: '5' })
  }
  // A fazer (só o que não foi feito)
  for (const p of e.planos) {
    if (p.feito) continue
    const t = p.titulo
    if (p.prazo === 'data' && p.data) {
      if (p.data < hoje) continue
      ev.push(p.hora ? horario(`plano:${p.id}`, t, p.data, p.hora, 60, [60, 24 * 60]) : diaInteiro(`plano:${p.id}`, t, p.data, [VESPERA_9H]))
      // Avisos antecipados (ex.: documento: 60, 30 e 7 dias antes), cada um às 9h do dia
      for (const dias of EM_TESTE ? p.avisoDias ?? [] : []) {
        const dia = soma(p.data, -dias)
        if (dia >= hoje) ev.push(horario(`plano:${p.id}:aviso${dias}`, `Faltam ${dias} dias: ${t}`, dia, '09:00', 15, [0]))
      }
    } else if (p.prazo === 'semana') {
      // Segunda-feira da semana em que foi criado, 8h
      const d = new Date(p.criadoEm + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      const seg = d.toISOString().slice(0, 10)
      if (soma(seg, 6) >= hoje) ev.push(horario(`plano:${p.id}:semana`, `Esta semana: ${t}`, seg < hoje ? hoje : seg, '08:00', 15, [0]))
    } else if (p.prazo === 'mes') {
      const [y, m] = p.criadoEm.split('-').map(Number)
      const dias = [iso(y, m, 1), iso(y, m, ultimoDia(y, m) - 5)]
      dias.forEach((dia, i) => { if (dia >= hoje) ev.push(horario(`plano:${p.id}:mes${i}`, `Este mês: ${t}`, dia, '08:00', 15, [0])) })
    } else if (p.prazo === 'ano') {
      const y = Number(p.criadoEm.slice(0, 4))
      ;[1, 4, 7, 10].forEach((m, i) => { const dia = iso(y, m, 1); if (dia >= hoje) ev.push(horario(`plano:${p.id}:tri${i}`, `Este ano: ${t}`, dia, '08:00', 15, [0])) })
    }
  }
  // Prazo das metas: no dia 1º do mês escolhido, 9h, e um aviso um mês antes
  for (const d of EM_TESTE ? e.desejos : []) {
    if (d.comprado || !d.dataAlvo) continue
    const dia = `${d.dataAlvo}-01`
    if (dia >= hoje) ev.push(horario(`meta:${d.id}`, `Prazo da meta: ${d.nome}`, dia, '09:00', 15, [0]))
    const [y, m] = d.dataAlvo.split('-').map(Number), antes = m === 1 ? iso(y - 1, 12, 1) : iso(y, m - 1, 1)
    if (antes >= hoje) ev.push(horario(`meta:${d.id}:antes`, `Falta 1 mês para a meta: ${d.nome}`, antes, '09:00', 15, [0]))
  }
  return ev
}

// ---------- sincronização ----------
async function garantirAgenda(): Promise<string> {
  const info = lerInfo()
  if (info.calendarioId) {
    const r = await api(`/calendars/${encodeURIComponent(info.calendarioId)}`)
    if (r.status === 200) return info.calendarioId
  }
  const r = await api<{ id: string }>('/calendars', 'POST', { summary: 'PTKash', description: 'Contas, faturas e tarefas do PTKash', timeZone: FUSO })
  if (r.status >= 300) throw new Error('Não foi possível criar a agenda PTKash no Google.')
  gravarInfo({ ...info, calendarioId: r.dados.id })
  return r.dados.id
}

/** Deixa a agenda PTKash igual ao app: cria/atualiza os eventos e apaga os que não existem mais. */
export async function sincronizar(e: Estado): Promise<{ eventos: number }> {
  const cal = encodeURIComponent(await garantirAgenda())
  const desejados = eventosDoEstado(e)
  // O que já está lá
  const existentes = new Set<string>()
  let pagina: string | undefined
  do {
    const r = await api<{ items?: { id: string; status?: string }[]; nextPageToken?: string }>(`/calendars/${cal}/events?maxResults=2500&showDeleted=true${pagina ? `&pageToken=${pagina}` : ''}`)
    for (const it of r.dados.items ?? []) if (it.status !== 'cancelled') existentes.add(it.id)
    pagina = r.dados.nextPageToken
  } while (pagina)
  for (const ev of desejados) {
    const r = existentes.has(ev.id)
      ? await api(`/calendars/${cal}/events/${ev.id}`, 'PUT', ev)
      : await api(`/calendars/${cal}/events`, 'POST', ev)
    // Evento apagado antes (fica "cancelado" com o mesmo id): reativa atualizando
    if (r.status === 409) await api(`/calendars/${cal}/events/${ev.id}`, 'PUT', { ...ev, status: 'confirmed' })
    else if (r.status >= 300) throw new Error(`O Google recusou o evento "${ev.summary}".`)
  }
  const ids = new Set(desejados.map((d) => d.id))
  for (const id of existentes) if (!ids.has(id)) await api(`/calendars/${cal}/events/${id}`, 'DELETE')
  gravarInfo({ ...lerInfo(), ultimaSync: new Date().toISOString(), eventos: desejados.length })
  return { eventos: desejados.length }
}
