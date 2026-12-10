import { useEffect, useRef, useState, type ReactNode } from 'react'
import logo from '../assets/logo.webp'

// Só uma janela do PTKash pode ficar ativa por vez (evita duas janelas salvando por cima uma da outra).
// Usa o "Web Locks" do navegador: a janela ativa segura uma trava; uma nova janela vê que a trava está ocupada.
// "Usar nesta janela" toma a trava: a janela antiga para de funcionar e mostra o aviso.
const TRAVA = 'ptkash-janela-ativa'
type Situacao = 'verificando' | 'ativa' | 'outra'

export function JanelaUnica({ children }: { children: ReactNode }) {
  const [situacao, setSituacao] = useState<Situacao>('verificando')
  const soltar = useRef<(() => void) | null>(null)
  const desmontado = useRef(false)

  const segurar = (roubar: boolean) => {
    const locks = navigator.locks
    if (!locks) { setSituacao('ativa'); return } // navegador sem suporte: segue normal
    locks.request(TRAVA, roubar ? { steal: true } : { ifAvailable: true }, (trava) => {
      if (desmontado.current) return // (modo de desenvolvimento monta duas vezes)
      if (!trava) { setSituacao('outra'); avisarPronto(); return }
      setSituacao('ativa')
      // Segura a trava enquanto a janela estiver aberta
      return new Promise<void>((ok) => { soltar.current = ok })
    }).catch(() => {
      // Outra janela tomou a trava ("Usar nesta janela" lá): esta para
      soltar.current = null
      if (!desmontado.current) setSituacao('outra')
    })
  }

  useEffect(() => { desmontado.current = false; segurar(false); return () => { desmontado.current = true; soltar.current?.() } }, [])

  if (situacao === 'verificando') return null
  if (situacao === 'outra') {
    return (
      <div className="outra-janela">
        <div className="card">
          <img src={logo} alt="PTKash" />
          <h2>O PTKash já está aberto em outra janela</h2>
          <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Para não perder nada nem salvar em dobro, ele funciona em uma janela só. Feche esta ou use o PTKash aqui (a outra janela para de funcionar).</p>
          <button className="btn red" onClick={() => { setSituacao('verificando'); segurar(true) }}>Usar nesta janela</button>
        </div>
      </div>
    )
  }
  return <>{children}</>
}

/** O app avisa quando os dados carregaram (ou quando mostra o aviso de outra janela). */
export const avisarPronto = () => window.dispatchEvent(new Event('ptkash:pronto'))

/** Tela de abertura: só o logo, por um instante, enquanto o app carrega. */
export function Abertura() {
  const [pronto, setPronto] = useState(false)
  useEffect(() => { const f = () => setPronto(true); window.addEventListener('ptkash:pronto', f); return () => window.removeEventListener('ptkash:pronto', f) }, [])
  const [minimo, setMinimo] = useState(false)
  const [fora, setFora] = useState(false)
  useEffect(() => { const t = setTimeout(() => setMinimo(true), 1100); return () => clearTimeout(t) }, [])
  const saindo = pronto && minimo
  useEffect(() => { if (!saindo) return; const t = setTimeout(() => setFora(true), 400); return () => clearTimeout(t) }, [saindo])
  if (fora) return null
  return <div className={`abertura${saindo ? ' saindo' : ''}`} aria-hidden={saindo} role="status" aria-label="Abrindo o PTKash"><img src={logo} alt="PTKash" /></div>
}
