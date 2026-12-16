import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { conectar, desconectar, preCarregarGoogle, voltaDoGoogle, eventosDoEstado, googleLiberado, lerInfo, sincronizar, temAcesso, type InfoGoogle } from '../google'
import { Icone, confirmar, toast } from './ui'
import { pedirAbaAjustes } from '../pages/Ajustes'

/** Se o app acabou de voltar da página do Google (app instalado), o resultado fica aqui uma vez. */
let voltaPendente = voltaDoGoogle()

type Situacao = 'parado' | 'sincronizando' | 'erro'
interface Ctx { info: InfoGoogle; situacao: Situacao; erro: string; conectado: boolean; sincronizarAgora: () => Promise<void>; sair: () => void }
const GoogleCtx = createContext<Ctx | null>(null)
export const useGoogle = () => useContext(GoogleCtx)!

/** Mantém a agenda PTKash atualizada: enquanto o acesso do Google estiver válido, cada mudança no app é enviada sozinha. */
export function GoogleProvider({ children }: { children: ReactNode }) {
  const { estado, email, modo, pronto, irPara } = useStore()
  const liberado = googleLiberado(email, modo)
  const [info, setInfo] = useState<InfoGoogle>(lerInfo)
  const [situacao, setSituacao] = useState<Situacao>('parado')
  const [erro, setErro] = useState('')
  const [, forcar] = useState(0)
  const estadoRef = useRef(estado); estadoRef.current = estado
  const rodando = useRef(false)
  const ultimaAssinatura = useRef('')

  const enviar = useCallback(async () => {
    if (rodando.current) return
    rodando.current = true; setSituacao('sincronizando'); setErro('')
    try {
      await sincronizar(estadoRef.current)
      ultimaAssinatura.current = JSON.stringify(eventosDoEstado(estadoRef.current))
      setSituacao('parado')
    } catch (e) { setErro((e as Error).message); setSituacao('erro') }
    finally { rodando.current = false; setInfo(lerInfo()) }
  }, [])

  const sincronizarAgora = useCallback(async () => {
    try { await conectar() } catch (e) { setErro((e as Error).message); setSituacao('erro'); toast((e as Error).message); return }
    forcar((n) => n + 1)
    await enviar()
  }, [enviar])

  // Voltou da página do Google (app instalado): já envia para a agenda e mostra a aba do Google
  useEffect(() => {
    if (!pronto || !voltaPendente) return
    const v = voltaPendente; voltaPendente = null
    pedirAbaAjustes('google'); irPara('ajustes')
    if (v.ok) { forcar((n) => n + 1); void enviar().then(() => toast('Google Agenda conectado')) }
    else { setErro(v.erro); setSituacao('erro'); toast(v.erro) }
  }, [pronto, enviar, irPara])

  // Envio automático: só quando o que vai para a agenda mudou e o acesso ainda vale
  useEffect(() => {
    if (!liberado || !info.calendarioId || !temAcesso()) return
    const ass = JSON.stringify(eventosDoEstado(estado))
    if (ass === ultimaAssinatura.current) return
    const t = setTimeout(enviar, 2500)
    return () => clearTimeout(t)
  }, [estado, info.calendarioId, enviar, liberado])

  // Atualiza a tela quando o acesso de 1 hora vence
  useEffect(() => { const t = setInterval(() => forcar((n) => n + 1), 60_000); return () => clearInterval(t) }, [])

  const sair = useCallback(() => { desconectar(); setInfo({}); setSituacao('parado'); setErro(''); ultimaAssinatura.current = '' }, [])

  return <GoogleCtx.Provider value={{ info, situacao, erro, conectado: liberado && !!info.calendarioId, sincronizarAgora, sair }}>{children}</GoogleCtx.Provider>
}

const hora = (iso?: string) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')

/** Botão discreto (página Planos): mostra se está em dia e sincroniza com um clique. */
export function BotaoGoogle() {
  const g = useGoogle()
  useEffect(() => { if (g.conectado) preCarregarGoogle() }, [g.conectado])
  if (!g.conectado) return null
  const emDia = temAcesso() && g.situacao === 'parado'
  const titulo = g.situacao === 'erro' ? g.erro : emDia ? `Google Agenda atualizado (${hora(g.info.ultimaSync)})` : 'Clique para enviar as mudanças ao Google Agenda'
  return (
    <button className="btn" title={titulo} disabled={g.situacao === 'sincronizando'} onClick={g.sincronizarAgora}>
      <Icone n="cal" s={16} />
      <span className="txt">{g.situacao === 'sincronizando' ? 'Enviando…' : emDia ? 'Agenda em dia' : 'Sincronizar agenda'}</span>
    </button>
  )
}

/** Aba de Ajustes. */
export function AjustesGoogle() {
  const { estado } = useStore()
  const g = useGoogle()
  useEffect(() => { preCarregarGoogle() }, [])
  const ev = eventosDoEstado(estado)
  const contas = ev.filter((e) => e.id.startsWith('ptk' + hex('conta:')) || e.id.startsWith('ptk' + hex('fatura:'))).length
  const semDia = estado.contas.filter((c) => c.tipo === 'despesa' && !c.diaVencimento).length + estado.cartoes.filter((k) => !k.diaVencimento).length
  return (
    <section className="card">
      <h2>Google Agenda</h2>
      <p className="muted">O PTKash cria no seu Google uma agenda separada chamada <strong>PTKash</strong> e mantém nela:</p>
      <ul className="pa-lista">
        <li>Contas fixas e faturas dos cartões: todo mês no dia do vencimento, com aviso às 9h da véspera.</li>
        <li>Dia de planejar o ciclo (o dia do salário, definido em Tipos de entrada): todo mês às 9h.</li>
        <li>A fazer com data marcada: no dia (e na hora, se tiver), com aviso 1 hora e 1 dia antes.</li>
        <li>A fazer "esta semana": aviso na segunda-feira às 8h. "Este mês": dia 1 e 5 dias antes de acabar. "Este ano": no começo de cada trimestre.</li>
      </ul>
      <p className="muted">É só de ida: mudanças feitas direto no Google não voltam para o app. Tarefas marcadas como feitas saem da agenda.</p>
      <div className="google-status">
        <div>
          <div className="forte">{g.conectado ? 'Conectado' : 'Não conectado'}</div>
          <div className="sub">
            {g.conectado
              ? g.info.ultimaSync ? `Última sincronização: ${hora(g.info.ultimaSync)} · ${g.info.eventos ?? 0} eventos` : 'Ainda não sincronizado'
              : `Vai criar ${ev.length} eventos (${contas} de contas e faturas)`}
          </div>
          {g.situacao === 'erro' && <div className="erro">{g.erro}</div>}
          {semDia > 0 && <div className="sub">{semDia === 1 ? '1 conta ou cartão está' : `${semDia} contas ou cartões estão`} sem dia de vencimento e não entra{semDia === 1 ? '' : 'm'} na agenda.</div>}
        </div>
        <div className="google-acoes">
          <button className="btn red" disabled={g.situacao === 'sincronizando'} onClick={g.sincronizarAgora}>
            <Icone n="cal" s={16} /> {g.situacao === 'sincronizando' ? 'Enviando…' : g.conectado ? 'Sincronizar agora' : 'Conectar ao Google Agenda'}
          </button>
          {g.conectado && <button className="btn" onClick={async () => { if (await confirmar('Desconectar o Google Agenda? A agenda PTKash continua no seu Google; você pode apagá-la por lá.')) { g.sair(); toast('Google Agenda desconectado') } }}>Desconectar</button>}
        </div>
      </div>
      <p className="sub">Por segurança, o Google libera o acesso por cerca de 1 hora. Enquanto estiver liberado, cada mudança vai sozinha; depois disso, clique em sincronizar (em Planos ou aqui).</p>
    </section>
  )
}
const hex = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('')
