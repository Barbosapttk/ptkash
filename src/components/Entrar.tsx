import logo from '../assets/logo.webp'
import { useState } from 'react'
import { supabase } from '../db'

const TRADUZ: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail pelo link que enviamos antes de entrar.',
  'User already registered': 'Já existe uma conta com este e-mail. Use "Entrar".',
  'Signups not allowed for this instance': 'Novos cadastros estão desativados neste app.',
}
const traduz = (m: string) => TRADUZ[m] ?? (m.includes('Password should be') ? 'A senha precisa ter pelo menos 6 caracteres.' : m)

export function Entrar({ onVoltar }: { onVoltar: () => void }) {
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(''); setAviso(''); setEnviando(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
        if (error) setErro(traduz(error.message))
      } else {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: window.location.origin } })
        if (error) setErro(traduz(error.message))
        else if (!data.session) { setAviso('Conta criada. Abra o e-mail de confirmação que enviamos e depois volte aqui para entrar.'); setModo('entrar') }
      }
    } catch {
      setErro('Sem conexão com o servidor. Verifique a internet e tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <form className="card topo-red" style={{ width: '100%', maxWidth: 400 }} onSubmit={enviar}>
        <img src={logo} alt="PTKash" style={{ width: '100%', maxWidth: 300, alignSelf: 'center' }} />
        <h1 style={{ fontSize: 24 }}>{modo === 'entrar' ? 'Entrar' : 'Criar sua conta'}</h1>
        <div className="campo"><label className="label" htmlFor="e-email">E-mail</label>
          <input id="e-email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="campo"><label className="label" htmlFor="e-senha">Senha</label>
          <input id="e-senha" type="password" autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required minLength={6} className="input" value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="nota" role="status">{aviso}</div>}
        <button className="btn red" type="submit" disabled={enviando}>{enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
        <button type="button" className="link" style={{ alignSelf: 'center' }} onClick={() => { setModo(modo === 'entrar' ? 'criar' : 'entrar'); setErro(''); setAviso('') }}>
          {modo === 'entrar' ? 'Primeiro acesso? Criar conta' : 'Já tenho conta. Entrar'}
        </button>
        <button type="button" className="btn" onClick={onVoltar}>Voltar e continuar sem conta</button>
      </form>
    </div>
  )
}
