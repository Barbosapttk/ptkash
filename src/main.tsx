import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { Session } from '@supabase/supabase-js'
import './index.css'
import './visuais.css'
import App from './App'
import { StoreProvider } from './store'
import { GoogleProvider } from './components/GoogleAgenda'
import { supabase } from './db'
import { Entrar } from './components/Entrar'
import { Abertura, JanelaUnica, avisarPronto } from './components/JanelaUnica'
import { ativarMascaraDeValor } from './mascara'

ativarMascaraDeValor()

// O PTKash pede login: cada pessoa tem a própria conta e os dados ficam na nuvem (Supabase, protegidos por usuário).
// Só a prévia de demonstração (build "single", usada no chat) funciona sem conta, com dados neste navegador.
const DEMONSTRACAO = import.meta.env.MODE === 'single'

function Raiz() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recuperando, setRecuperando] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null))
    const { data } = supabase.auth.onAuthStateChange((ev, s) => {
      setSession(s)
      // Veio pelo link "esqueci minha senha": pede a nova senha antes de abrir o app
      if (ev === 'PASSWORD_RECOVERY') setRecuperando(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => { if (session === null) avisarPronto() }, [session])
  if (session === undefined) return null
  if (recuperando && session) return <Entrar inicial="nova-senha" onFim={() => setRecuperando(false)} />
  if (!session && !DEMONSTRACAO) return <Entrar />
  return (
    <StoreProvider key={session?.user.id ?? 'local'} session={session} abrirLogin={() => supabase.auth.signOut()}>
      <GoogleProvider><App /></GoogleProvider>
    </StoreProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Abertura />
    <JanelaUnica><Raiz /></JanelaUnica>
  </StrictMode>,
)
