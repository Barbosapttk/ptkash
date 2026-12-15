import { contasDoMes, inicioUso, limiteUsado, useStore } from '../store'
import { usePagarConta } from './PagarConta'
import { fmt, hojeISO, mesDe } from '../util'
import { Icone } from './ui'

const quando = (dias: number) => dias < 0 ? `venceu há ${-dias} ${dias === -1 ? 'dia' : 'dias'}` : dias === 0 ? 'vence hoje' : dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`

/** Avisos no topo do painel: contas que vencem nos próximos dias (ou atrasadas) e cartões perto do limite. */
export function Avisos({ soLimite }: { soLimite?: boolean } = {}) {
  const { estado, mes } = useStore()
  const { pagar, janela } = usePagarConta()
  const hoje = hojeISO()
  const mesHoje = mesDe(hoje)
  if (mes !== mesHoje) return null
  const dia = (iso: string) => Math.round((new Date(iso + 'T12:00:00').getTime() - new Date(hoje + 'T12:00:00').getTime()) / 864e5)
  const contas = soLimite ? [] : contasDoMes(estado, mesHoje)
    .filter((x) => !x.pago && (x.valor > 0 || x.aInformar) && x.vence && dia(x.vence) <= 3 && dia(x.vence) >= -15 && !(inicioUso(estado) && x.vence < inicioUso(estado)))
  const cartoes = estado.cartoes
    .filter((k) => k.limite && k.limite > 0)
    .map((k) => ({ k, usado: limiteUsado(estado, k.id, mesHoje) }))
    .filter((x) => x.usado / x.k.limite! >= 0.8)
  if (!contas.length && !cartoes.length) return null
  return (
    <section className="avisos" aria-label="Avisos">
      {janela}
      {contas.map((x) => {
        const d = dia(x.vence!)
        return (
          <div className={`aviso${d < 0 ? ' atrasado' : ''}`} key={x.chave}>
            <Icone n="bell" s={18} />
            <span className="aviso-txt"><strong>{x.conta.nome}</strong> {quando(d)} · {x.aInformar ? 'valor a informar' : fmt(x.valor)}</span>
            <button className="btn peq" onClick={() => pagar(x)}><Icone n="check" s={14} w={2.8} /> Paguei</button>
          </div>
        )
      })}
      {cartoes.map(({ k, usado }) => (
        <div className={`aviso${usado >= k.limite! ? ' atrasado' : ''}`} key={k.id}>
          <Icone n="card" s={18} />
          <span className="aviso-txt"><strong>{k.nome}</strong> com {Math.round((usado / k.limite!) * 100)}% do limite usado · disponível {fmt(Math.max(0, k.limite! - usado))}</span>
        </div>
      ))}
      {janela}
    </section>
  )
}
