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
import { Abertura, JanelaUnica } from './components/JanelaUnica'
import { ativarMascaraDeValor } from './mascara'

ativarMascaraDeValor()

// Sem login o PTKash funciona no modo local (dados neste computador).
// O login (dados na nuvem) fica disponível em Ajustes, para uma etapa futura.
function Raiz() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [login, setLogin] = useState(false)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null))
    const { data } = supabase.auth.onAuthStateChange((_ev, s) => { setSession(s); if (s) setLogin(false) })
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return null
  if (!session && login) return <Entrar onVoltar={() => setLogin(false)} />
  return (
    <StoreProvider key={session?.user.id ?? 'local'} session={session} abrirLogin={() => setLogin(true)}>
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
