import { useEffect, useState, type ReactNode } from 'react'
import { useStore } from '../store'
import { nomeMes, somaMes } from '../util'

const PATHS = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  lista: <path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />,
  card: <><rect x="2.5" y="5" width="19" height="14" rx="2" /><path d="M2.5 10h19" /></>,
  cal: <><rect x="3" y="4.5" width="18" height="16" rx="2" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></>,
  flag: <path d="M5 21V4h11l-1.5 4L16 12H5" />,
  ajustes: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  cam: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>,
  check: <path d="M5 12.5 10 17l9-10" />,
  left: <path d="M15 5l-7 7 7 7" />,
  right: <path d="M9 5l7 7-7 7" />,
  bell: <><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></>,
  lixo: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  moeda: <><circle cx="12" cy="12" r="8.5" /><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.9 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6.5V8M12 16v1.5" /></>,
  cima: <path d="M5 15l7-7 7 7" />,
  baixo: <path d="M5 9l7 7 7-7" />,
  receber: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /><path d="M12 13.5v3M10.5 15l1.5 1.5 1.5-1.5" /></>,
  entrada: <><path d="M12 4v11M7 10l5 5 5-5" /><path d="M4 19h16" /></>,
  saida: <><path d="M12 15V4M7 9l5-5 5 5" /><path d="M4 19h16" /></>,
  repetir: <><path d="M17 2l4 4-4 4" /><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" /><path d="M21 13v2a3 3 0 0 1-3 3H3" /></>,
  editar: <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />,
  lupa: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  ano: <><rect x="3" y="4.5" width="18" height="16" rx="2" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4M7.5 14h2M11 14h2M14.5 14h2M7.5 17h2M11 17h2" /></>,
  cresce: <><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>,
  balanca: <><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z" /></>,
  alvo: <><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" /></>,
  carteira: <><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3" /><path d="M4 7.5V17a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6.5A2.5 2.5 0 0 1 4 7.5Z" /><circle cx="16" cy="13.5" r="1.1" /></>,
  vida: <><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" /></>,
  doc: <><path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" /><path d="M14 3v4h4M9 12h6M9 16h4" /></>,
  semana: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4M8 14h2M12 14h2M16 14h0" /></>,
  tarefa: <><rect x="4" y="4" width="16" height="16" rx="3" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>,
  seta: <path d="m9 6 6 6-6 6" />,
  leitura: <><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" /><path d="M8 10h8M8 14h5" /></>,
}
export type NomeIcone = keyof typeof PATHS
export function Icone({ n, s = 20, w = 1.8, cor = 'currentColor' }: { n: NomeIcone; s?: number; w?: number; cor?: string }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={cor} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[n]}
    </svg>
  )
}

export function Topo({ sub, children }: { sub: string; children?: ReactNode }) {
  const { mes, setMes } = useStore()
  return (
    <header className="topo">
      <div className="mesnav">
        <button className="icone-btn" aria-label="Mês anterior" onClick={() => setMes(somaMes(mes, -1))}><Icone n="left" s={18} /></button>
        <div className="mesnav-titulo">
          <div className="sub">{sub}</div>
          <h1>{nomeMes(mes)}</h1>
        </div>
        <button className="icone-btn" aria-label="Próximo mês" onClick={() => setMes(somaMes(mes, 1))}><Icone n="right" s={18} /></button>
      </div>
      {children}
    </header>
  )
}

export function Kpi({ label, valor, nota, cor }: { label: string; valor: string; nota?: string; cor?: string }) {
  return (
    <div className="kpi" style={cor ? { borderTopColor: cor } : undefined}>
      <span className="label">{label}</span>
      <span className="v" style={cor ? { color: cor } : undefined}>{valor}</span>
      {nota && <span className="sub">{nota}</span>}
    </div>
  )
}

export function VerFoto({ fotoId, onFechar }: { fotoId: string; onFechar: () => void }) {
  const { lerFoto } = useStore()
  const [url, setUrl] = useState<string | null>(null)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    let u: string | null = null
    lerFoto(fotoId).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u) } else setFalhou(true) })
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [fotoId, lerFoto])
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onFechar])
  return (
    <div className="modal-fundo" onClick={onFechar}>
      <div className="modal" role="dialog" aria-label="Foto da nota" onClick={(e) => e.stopPropagation()}>
        <div className="linha"><h2>Foto da nota</h2><button className="icone-btn" aria-label="Fechar" onClick={onFechar}><Icone n="x" s={18} /></button></div>
        {url ? <img src={url} alt="Nota fiscal anexada" /> : <p className="muted">{falhou ? 'Foto não encontrada neste navegador.' : 'Carregando…'}</p>}
      </div>
    </div>
  )
}

let avisar: (t: string) => void = () => {}
export const toast = (t: string) => avisar(t)
export function Toast() {
  const [texto, setTexto] = useState<string | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    avisar = (t) => { setTexto(t); clearTimeout(timer); timer = setTimeout(() => setTexto(null), 2600) }
    return () => clearTimeout(timer)
  }, [])
  return texto ? <div className="toast" role="status">{texto}</div> : null
}

// Confirmação dentro da página (o navegador pode bloquear o confirm() nativo).
let pedir: (t: string, r: (ok: boolean) => void) => void = (_t, r) => r(false)
export const confirmar = (texto: string) => new Promise<boolean>((r) => pedir(texto, r))
export function Confirmacao() {
  const [p, setP] = useState<{ texto: string; r: (ok: boolean) => void } | null>(null)
  useEffect(() => { pedir = (texto, r) => setP({ texto, r }) }, [])
  useEffect(() => {
    if (!p) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { p.r(false); setP(null) } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [p])
  if (!p) return null
  const fim = (ok: boolean) => { p.r(ok); setP(null) }
  return (
    <div className="modal-fundo" onClick={() => fim(false)}>
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="conf-t" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
        <p id="conf-t" style={{ margin: 0, lineHeight: 1.5, fontSize: 15 }}>{p.texto}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <button className="btn" autoFocus onClick={() => fim(false)}>Cancelar</button>
          <button className="btn red" onClick={() => fim(true)}>Confirmar</button>
        </div>
      </div>
    </div>
  )
}

/** Janela sobre a tela (formulários rápidos). Fecha com Esc ou clicando fora. */
export function Janela({ titulo, onFechar, children, largura = 520 }: { titulo: string; onFechar: () => void; children: ReactNode; largura?: number }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onFechar()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onFechar])
  return (
    <div className="modal-fundo" onMouseDown={onFechar}>
      <div className="janela" role="dialog" aria-modal="true" aria-label={titulo} style={{ maxWidth: largura }} onMouseDown={(e) => e.stopPropagation()}>
        <div className="linha"><h2>{titulo}</h2><button className="icone-btn" aria-label="Fechar" onClick={onFechar}><Icone n="x" s={18} /></button></div>
        {children}
      </div>
    </div>
  )
}
