import { celularLiberado } from '../google'
import { useEffect, useLayoutEffect, useState } from 'react'
import { useStore } from '../store'
import { Icone } from './ui'

/**
 * Passeio pelo app (1.2, em teste): depois do primeiro acesso, mostra cada parte do menu com uma explicação curta.
 * Destaca o elemento na tela e põe um balão ao lado. No celular usa a barra de baixo. Pode ser refeito em
 * Ajustes → Conta ou pelo guia de Primeiros passos. Fica gravado em avisos.passeioVisto.
 */
type Passo = { alvo: string; alvoCel?: string; titulo: string; texto: string }
const PASSOS: Passo[] = [
  { alvo: '.nav button[title="Visão geral"]', alvoCel: '.barra-celular > button:nth-child(1)', titulo: 'Início',
    texto: 'Seu dia em um lugar só: o saldo das contas, quanto deve sobrar até o próximo salário, o que vence hoje e amanhã e os Primeiros passos.' },
  { alvo: '.cab-grupo[title^="Finanças"]', alvoCel: '.barra-celular > button:nth-child(2)', titulo: 'Finanças',
    texto: 'Tudo do dinheiro. Lançamentos (o que entrou e saiu), Cartões (faturas e limite), A pagar (contas fixas), A receber (salário e outras entradas), Orçamento (o que você pretende gastar), Pendências (dívidas e quem te deve), Investimentos e Ano (o resumo do ano).' },
  { alvo: '.cab-grupo[title^="Vida"]', alvoCel: '.barra-celular > button:nth-child(4)', titulo: 'Vida',
    texto: 'Sua rotina. Minha semana (o que vem nos próximos 7 dias), Tarefas, Rotinas prontas (carro, casa, saúde, pet), Hábitos, Metas e Documentos com validade.' },
  { alvo: '.acoes-side', alvoCel: '.barra-celular > button.mais', titulo: 'Lançar rápido',
    texto: 'Gasto, Entrada e Tarefa ficam sempre à mão. Gastou no cartão? Escolha o cartão em "Como pagou" e o app põe na fatura certa.' },
  { alvo: '.side .botao-avisos', alvoCel: '.barra-celular .botao-avisos', titulo: 'Avisos',
    texto: 'O sino junta o que precisa de você: conta vencendo, fatura fechando, entrada que não chegou, orçamento perto do limite e tarefas do dia.' },
  { alvo: '.nav button[title="Ajustes"]', titulo: 'Ajustes',
    texto: 'Categorias, tipos de entrada, cartões e assinaturas, Google Agenda, sua conta e o backup dos dados. Tudo o que você cadastrou no começo pode ser mudado aqui.' },
]

export const pedirPasseio = () => window.dispatchEvent(new Event('ptkash:passeio'))

export function Passeio() {
  const { estado, atualizar, irPara, email, modo } = useStore()
  const [i, setI] = useState<number | null>(null)
  const [r, setR] = useState<DOMRect | null>(null)
  // Passos do celular só onde a barra do celular existe (por enquanto, só na prévia)
  const celular = celularLiberado(email, modo) && typeof window !== 'undefined' && window.matchMedia?.('(max-width: 700px)').matches
  const passos = PASSOS.filter((p) => !celular || p.alvoCel)

  // Abre quando alguém pede: fim do primeiro acesso, guia de Primeiros passos, Ajustes → Conta ou a janela da versão
  useEffect(() => {
    const abrir = () => { irPara('inicio'); setI(0) }
    window.addEventListener('ptkash:passeio', abrir)
    return () => window.removeEventListener('ptkash:passeio', abrir)
  }, [irPara])

  const passo = i === null ? null : passos[i]
  useLayoutEffect(() => {
    if (!passo) return
    const medir = () => {
      const el = document.querySelector(celular && passo.alvoCel ? passo.alvoCel : passo.alvo)
      if (el) { el.scrollIntoView({ block: 'nearest' }); setR(el.getBoundingClientRect()) } else setR(null)
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [passo, celular])

  if (!passo) return null
  const fim = () => { setI(null); if (!estado.avisos?.passeioVisto) atualizar((s) => ({ ...s, avisos: { ...s.avisos, passeioVisto: true } })) }
  const ultimo = i === passos.length - 1
  // Balão: à direita do alvo no computador; acima da barra no celular
  const pad = 6
  const balao: React.CSSProperties = celular
    ? { left: 12, right: 12, bottom: r ? Math.max(12, window.innerHeight - r.top + 14) : 100 }
    : { left: r ? r.right + 18 : 180, top: r ? Math.max(12, Math.min(window.innerHeight - 260, r.top - 10)) : 120, width: 340 }
  return (
    <div className="passeio" role="dialog" aria-modal="true" aria-label={`Passeio pelo app: ${passo.titulo}`}>
      {r && <div className="passeio-foco" style={{ left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }} />}
      {!r && <div className="passeio-fundo" />}
      <div className="passeio-balao" style={balao}>
        <div className="sub">{i! + 1} de {passos.length}</div>
        <h3>{passo.titulo}</h3>
        <p>{passo.texto}</p>
        <div className="passeio-botoes">
          <button className="link" onClick={fim}>Pular</button>
          <span style={{ flex: 1 }} />
          {i! > 0 && <button className="btn peq" onClick={() => setI(i! - 1)}>Voltar</button>}
          <button className="btn peq red" onClick={() => (ultimo ? fim() : setI(i! + 1))}>{ultimo ? <>Começar <Icone n="check" s={14} w={2.8} /></> : 'Próximo'}</button>
        </div>
      </div>
    </div>
  )
}
