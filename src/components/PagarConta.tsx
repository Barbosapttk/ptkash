import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { pagarConta, useStore, type ItemConta } from '../store'
import { fmt, nomeMes, parseValor } from '../util'
import { Janela, toast } from './ui'
import { EM_TESTE } from '../recursos'
import { PagarFatura } from './CartaoPagamentos'

/**
 * "Paguei" de uma conta. Conta com valor (fixo ou já informado no mês) é paga na hora;
 * conta sem valor fixo e sem o valor do mês pergunta quanto foi pago.
 * Uso: const { pagar, janela } = usePagarConta(); ... onClick={() => pagar(x)} ... {janela}
 */
export function usePagarConta(depois?: () => void) {
  const { atualizar } = useStore()
  const [item, setItem] = useState<ItemConta | null>(null)
  const [fatura, setFatura] = useState<ItemConta | null>(null)
  function pagar(x: ItemConta) {
    if (x.conta.tipo === 'despesa' && !(x.valor > 0)) { setItem(x); return }
    // Fatura (1.2, em teste): pergunta se pagou à vista ou parcelou com o banco
    if (EM_TESTE && x.conta.tipo === 'fatura' && x.valor > 0) { setFatura(x); return }
    atualizar((s) => pagarConta(s, x))
    toast(x.conta.tipo === 'despesa' ? `${x.conta.nome} paga · ${fmt(x.valor)} lançado nas despesas` : `${x.conta.nome} paga`)
    depois?.()
  }
  const janela = item ? createPortal(<PagarSemValor item={item} onFechar={(ok) => { setItem(null); if (ok) depois?.() }} />, document.body)
    : fatura ? createPortal(<PagarFatura item={fatura} onFechar={(ok) => { setFatura(null); if (ok) depois?.() }} />, document.body) : null
  return { pagar, janela }
}

function PagarSemValor({ item, onFechar }: { item: ItemConta; onFechar: (ok: boolean) => void }) {
  const { atualizar } = useStore()
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite o valor que você pagou.'); ref.current?.focus(); return }
    atualizar((s) => pagarConta(s, { ...item, valor: v }))
    toast(`${item.conta.nome} paga · ${fmt(v)} lançado nas despesas`)
    onFechar(true)
  }
  return (
    <Janela titulo={`Paguei · ${item.conta.nome}`} onFechar={() => onFechar(false)} largura={440}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sub">Essa conta não tem valor fixo. Quanto você pagou em {nomeMes(item.mesRef).toLowerCase()}?</div>
        <div className="campo"><label className="label" htmlFor="ps-valor">Valor pago (R$)</label>
          <input id="ps-valor" ref={ref} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          <button type="button" className="btn" onClick={() => onFechar(false)}>Cancelar</button>
        </div>
      </form>
    </Janela>
  )
}
