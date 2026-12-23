import logo from '../assets/logo.webp'
import { useState } from 'react'
import { supabase } from '../db'
import { EM_TESTE } from '../recursos'
import { ResumoDados, SeusDados } from './SeusDados'

type Modo = 'entrar' | 'criar' | 'esqueci' | 'nova-senha'

const TRADUZ: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Este e-mail ainda não foi confirmado. Fale com o administrador do PTKash.',
  'User already registered': 'Já existe uma conta com este e-mail. Use "Entrar".',
  'Signups not allowed for this instance': 'Novos cadastros estão desativados no momento.',
  'New password should be different from the old password.': 'A nova senha precisa ser diferente da atual.',
}
export function traduzErro(m: string) {
  if (TRADUZ[m]) return TRADUZ[m]
  if (m.includes('Password should be') || m.includes('at least')) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (m.toLowerCase().includes('rate limit') || m.includes('only request this after')) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.'
  if (m.toLowerCase().includes('email address') && m.toLowerCase().includes('invalid')) return 'Este e-mail não parece válido. Confira se digitou certo.'
  if (m.toLowerCase().includes('sending') && m.toLowerCase().includes('email')) return 'Não foi possível enviar o e-mail agora. Fale com o administrador do PTKash.'
  return m
}

/** Tela de acesso: entrar, criar conta, esqueci a senha e definir nova senha (vindo do link do e-mail). */
export function Entrar({ inicial = 'entrar', onFim }: { inicial?: Modo; onFim?: () => void }) {
  const [modo, setModo] = useState<Modo>(inicial)
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [ver, setVer] = useState(false)
  const [dados, setDados] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  const trocar = (m: Modo) => { setModo(m); setErro(''); setAviso(''); setSenha(''); setSenha2('') }

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setErro(''); setAviso('')
    if ((modo === 'criar' || modo === 'nova-senha') && senha.length < 8) { setErro('A senha precisa ter pelo menos 8 caracteres.'); return }
    if ((modo === 'criar' || modo === 'nova-senha') && senha !== senha2) { setErro('As duas senhas não são iguais.'); return }
    if (modo === 'criar' && !nome.trim()) { setErro('Digite seu nome.'); return }
    setEnviando(true)
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: senha })
        if (error) setErro(traduzErro(error.message))
      } else if (modo === 'criar') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: senha, options: { data: { nome: nome.trim() }, emailRedirectTo: window.location.origin } })
        if (error) setErro(traduzErro(error.message))
        else if (!data.session) {
          // Supabase devolve sucesso sem sessão quando o e-mail já existe ou quando pede confirmação
          if (data.user && data.user.identities && data.user.identities.length === 0) setErro('Já existe uma conta com este e-mail. Use "Entrar".')
          else { trocar('entrar'); setAviso('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre aqui.') }
        }
      } else if (modo === 'esqueci') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin })
        if (error) setErro(traduzErro(error.message))
        else setAviso('Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira a caixa de entrada e o spam.')
      } else {
        const { error } = await supabase.auth.updateUser({ password: senha })
        if (error) setErro(traduzErro(error.message))
        else { setAviso('Senha alterada.'); onFim?.() }
      }
    } catch {
      setErro('Sem conexão com o servidor. Verifique a internet e tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  const titulo = { entrar: 'Entrar', criar: 'Criar sua conta', esqueci: 'Esqueci minha senha', 'nova-senha': 'Criar nova senha' }[modo]
  const botao = { entrar: 'Entrar', criar: 'Criar conta', esqueci: 'Enviar link', 'nova-senha': 'Salvar nova senha' }[modo]
  return (
    <div className="acesso">
      <form className="card acesso-card" onSubmit={enviar} noValidate>
        <img src={logo} alt="PTKash" className="acesso-logo" />
        <div className="acesso-topo">
          <h1>{titulo}</h1>
          <p className="sub">{modo === 'criar' ? 'Seus dados ficam protegidos na sua conta e você pode usar no computador e no celular.' : modo === 'esqueci' ? 'Digite o e-mail da sua conta.' : modo === 'nova-senha' ? 'Escolha uma senha nova para a sua conta.' : 'Suas finanças, do seu jeito.'}</p>
        </div>
        {modo === 'criar' && (
          <div className="campo"><label className="label" htmlFor="a-nome">Seu nome</label>
            <input id="a-nome" autoComplete="name" className="input" value={nome} onChange={(e) => setNome(e.target.value)} /></div>
        )}
        {modo !== 'nova-senha' && (
          <div className="campo"><label className="label" htmlFor="a-email">E-mail</label>
            <input id="a-email" type="email" autoComplete="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        )}
        {modo !== 'esqueci' && <>
          <div className="campo"><label className="label" htmlFor="a-senha">{modo === 'entrar' ? 'Senha' : 'Senha (mínimo 8 caracteres)'}</label>
            <div className="senha-linha">
              <input id="a-senha" type={ver ? 'text' : 'password'} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} required className="input" value={senha} onChange={(e) => setSenha(e.target.value)} />
              <button type="button" className="btn" onClick={() => setVer(!ver)} aria-pressed={ver}>{ver ? 'Ocultar' : 'Mostrar'}</button>
            </div></div>
          {(modo === 'criar' || modo === 'nova-senha') && (
            <div className="campo"><label className="label" htmlFor="a-senha2">Repita a senha</label>
              <input id="a-senha2" type={ver ? 'text' : 'password'} autoComplete="new-password" required className="input" value={senha2} onChange={(e) => setSenha2(e.target.value)} /></div>
          )}
        </>}
        {EM_TESTE && modo === 'criar' && <ResumoDados onSaberMais={() => setDados(true)} />}
        {erro && <div className="erro" role="alert">{erro}</div>}
        {aviso && <div className="nota" role="status">{aviso}</div>}
        <button className="btn red" type="submit" disabled={enviando}>{enviando ? 'Aguarde…' : botao}</button>
        {modo === 'entrar' && <>
          <button type="button" className="link acesso-link" onClick={() => trocar('esqueci')}>Esqueci minha senha</button>
          <div className="acesso-sep"><span>Ainda não tem conta?</span></div>
          <button type="button" className="btn" onClick={() => trocar('criar')}>Criar conta grátis</button>
        </>}
        {(modo === 'criar' || modo === 'esqueci') && <button type="button" className="link acesso-link" onClick={() => trocar('entrar')}>Já tenho conta. Entrar</button>}
      </form>
      {dados && <SeusDados onFechar={() => setDados(false)} />}
    </div>
  )
}
