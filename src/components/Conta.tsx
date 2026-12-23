import { EM_TESTE } from '../recursos'
import { pedirPasseio } from './Passeio'
import { ResumoDados, SeusDados } from './SeusDados'
import { useEffect, useState } from 'react'
import { useStore } from '../store'
import { supabase } from '../db'
import { traduzErro } from './Entrar'
import { Icone, confirmar, toast } from './ui'

// ---------- Instalar o app no computador/celular ----------
interface EventoInstalar extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let pedidoInstalar: EventoInstalar | null = null
const ouvintes = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedidoInstalar = e as EventoInstalar; ouvintes.forEach((f) => f()) })
  window.addEventListener('appinstalled', () => { pedidoInstalar = null; ouvintes.forEach((f) => f()) })
}
export const rodandoComoApp = () => typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true)
export function useInstalar() {
  const [, forcar] = useState(0)
  useEffect(() => { const f = () => forcar((n) => n + 1); ouvintes.add(f); return () => { ouvintes.delete(f) } }, [])
  return {
    disponivel: !!pedidoInstalar && !rodandoComoApp(),
    instalado: rodandoComoApp(),
    instalar: async () => { if (!pedidoInstalar) return false; await pedidoInstalar.prompt(); const r = await pedidoInstalar.userChoice; if (r.outcome === 'accepted') pedidoInstalar = null; return r.outcome === 'accepted' },
  }
}

/** Bloco "Instalar no computador" (Ajustes → Conta e aviso no painel). */
export function InstalarApp({ compacto }: { compacto?: boolean }) {
  const { disponivel, instalado, instalar } = useInstalar()
  if (instalado) return compacto ? null : <p className="muted" style={{ margin: 0 }}>O PTKash já está instalado neste aparelho. ✓</p>
  if (!disponivel) {
    return compacto ? null : (
      <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
        Para instalar, abra <strong>ptkash.vercel.app</strong> no Chrome ou no Edge e clique no ícone de instalar na barra de endereço (um computador com uma seta).
        No iPhone: Safari → Compartilhar → "Adicionar à Tela de Início".
      </p>
    )
  }
  return (
    <button className={`btn ${compacto ? '' : 'red'}`} style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await instalar()) toast('PTKash instalado! Abra pelo ícone na área de trabalho.') }}>
      <Icone n="saida" s={16} /> Instalar o PTKash no computador
    </button>
  )
}

/** Ajustes → Conta: quem está conectado, trocar senha, instalar o app e sair. */
export function AjustesConta() {
  const { email, nome, sair, modo } = useStore()
  const [dados, setDados] = useState(false)
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  async function trocarSenha(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    if (senha.length < 8) { setErro('A senha precisa ter pelo menos 8 caracteres.'); return }
    if (senha !== senha2) { setErro('As duas senhas não são iguais.'); return }
    setSalvando(true)
    const { error } = await supabase.auth.updateUser({ password: senha }).catch(() => ({ error: { message: 'Sem conexão com o servidor.' } }))
    setSalvando(false)
    if (error) { setErro(traduzErro(error.message)); return }
    setSenha(''); setSenha2(''); toast('Senha alterada')
  }
  return (
    <div className="cols">
      <section className="card col-1">
        <h2>Sua conta</h2>
        {modo === 'local'
          ? <p className="muted" style={{ margin: 0 }}>Versão de demonstração: os dados ficam só neste navegador.</p>
          : <>
            <div><div className="forte">{nome || 'Sem nome'}</div><div className="sub">{email}</div></div>
            <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Seus dados ficam guardados na sua conta, protegidos: só você vê. Entre com o mesmo e-mail em qualquer computador ou celular.</p>
            <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={async () => { if (await confirmar('Sair da conta neste aparelho?')) sair() }}>Sair da conta</button>
          </>}
      </section>
      {modo !== 'local' && (
        <form className="card col-1" onSubmit={trocarSenha}>
          <h2>Trocar senha</h2>
          <div className="campo"><label className="label" htmlFor="c-senha">Nova senha (mínimo 8 caracteres)</label>
            <input id="c-senha" type="password" autoComplete="new-password" className="input" value={senha} onChange={(e) => setSenha(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="c-senha2">Repita a nova senha</label>
            <input id="c-senha2" type="password" autoComplete="new-password" className="input" value={senha2} onChange={(e) => setSenha2(e.target.value)} /></div>
          {erro && <div className="erro" role="alert">{erro}</div>}
          <button className="btn red" type="submit" style={{ alignSelf: 'flex-start' }} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar nova senha'}</button>
        </form>
      )}
      <section className="card col-1">
        <h2>App no computador</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Instale o PTKash para abrir direto pela área de trabalho, numa janela própria, como um programa.</p>
        <InstalarApp />
      </section>
      {EM_TESTE && <section className="card col-1">
        <h2>Seus dados e privacidade</h2>
        <ResumoDados onSaberMais={() => setDados(true)} />
        {dados && <SeusDados onFechar={() => setDados(false)} />}
      </section>}
      {EM_TESTE && <section className="card col-1">
        <h2>Conhecer o app</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>Um passeio rápido pelo menu: o que tem em Finanças, em Vida e onde ficam os botões e os avisos.</p>
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={pedirPasseio}>Fazer o passeio pelo app</button>
      </section>}
    </div>
  )
}

/** Conta nova num computador que já tinha dados do modo sem conta: oferece levar para a conta. */
export function OfertaDadosLocais() {
  const { ofertaLocal, levarLocal, ignorarLocal } = useStore()
  const [levando, setLevando] = useState(false)
  if (!ofertaLocal) return null
  const n = ofertaLocal.lancamentos.length + ofertaLocal.rendas.length
  return (
    <div className="oferta-local" role="dialog" aria-modal="true" aria-labelledby="ol-t">
      <div className="card">
        <h2 id="ol-t">Encontramos dados neste computador</h2>
        <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>
          Este navegador tem dados do PTKash de antes do login: {n} lançamentos e entradas, {ofertaLocal.categorias.length} categorias, {ofertaLocal.cartoes.length} cartões, contas, pendências e investimentos.
          Quer levar tudo para a sua conta? Os dados continuam também neste computador, como cópia.
        </p>
        <div className="acoes">
          <button className="btn red" disabled={levando} onClick={async () => { setLevando(true); await levarLocal(); toast('Dados levados para a sua conta') }}>{levando ? 'Levando…' : 'Levar para a minha conta'}</button>
          <button className="btn" disabled={levando} onClick={ignorarLocal}>Não, começar do zero</button>
        </div>
      </div>
    </div>
  )
}
