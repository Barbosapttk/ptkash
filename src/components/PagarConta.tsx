import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { mediaPagaConta, pagarConta, useStore, type ItemConta } from '../store'
import { fmt, nomeMes, parseValor, valorParaCampo } from '../util'
import { Janela, toast } from './ui'

/**
 * "Paguei" de uma conta fixa. Conta de valor fixo é paga na hora; a que varia (luz, água)
 * pergunta o valor que veio no mês, já sugerindo o valor do mês ou a média.
 * Uso: const { pagar, janela } = usePagarConta(); ... onClick={() => pagar(x)} ... {janela}
 */
export function usePagarConta(depois?: () => void) {
  const { atualizar } = useStore()
  const [item, setItem] = useState<ItemConta | null>(null)
  function pagar(x: ItemConta) {
    if (x.conta.tipo === 'despesa' && x.conta.variavel) { setItem(x); return }
    atualizar((s) => pagarConta(s, x))
    toast(`${x.conta.nome} paga`)
    depois?.()
  }
  const janela = item ? createPortal(<PagarVariavel item={item} onFechar={(ok) => { setItem(null); if (ok) depois?.() }} />, document.body) : null
  return { pagar, janela }
}

function PagarVariavel({ item, onFechar }: { item: ItemConta; onFechar: (ok: boolean) => void }) {
  const { estado, atualizar } = useStore()
  const media = mediaPagaConta(estado, item.conta.id)
  const [valor, setValor] = useState(item.estimado ? '' : valorParaCampo(item.valor))
  const [erro, setErro] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite o valor que veio na conta.'); ref.current?.focus(); return }
    atualizar((s) => pagarConta(s, { ...item, valor: v }))
    toast(`${item.conta.nome} paga · ${fmt(v)}`)
    onFechar(true)
  }
  return (
    <Janela titulo={`Paguei · ${item.conta.nome}`} onFechar={() => onFechar(false)} largura={440}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sub">Essa conta muda todo mês. Quanto veio em {nomeMes(item.mesRef).toLowerCase()}?{media ? ` A média dos últimos pagamentos é ${fmt(media)}.` : ''}</div>
        <div className="campo"><label className="label" htmlFor="pv-valor">Valor pago (R$)</label>
          <input id="pv-valor" ref={ref} className="input grande" inputMode="decimal" placeholder={item.valor ? valorParaCampo(item.valor) : '0,00'} value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          <button type="button" className="btn" onClick={() => onFechar(false)}>Cancelar</button>
        </div>
      </form>
    </Janela>
  )
}
