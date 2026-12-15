import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { jaNoSaldo, saldoEmConta, useStore } from '../store'
import { dataBR, fmt, hojeISO, parseValor, valorParaCampo } from '../util'
import { Janela, toast } from './ui'

/**
 * Número "Saldo atual" do painel: quanto deveria ter nas contas agora, a partir do último saldo informado.
 * "Conferir" compara com o saldo do banco e guarda o novo valor como referência.
 */
export function SaldoAtual() {
  const { estado } = useStore()
  const [aberto, setAberto] = useState(false)
  const s = saldoEmConta(estado)
  return (
    <div className="kpi cor-verde" style={{ borderTopColor: '#3ecf8e' }}>
      <span className="label">Saldo atual</span>
      {s ? <>
        <span className="v" style={{ color: s.valor < 0 ? 'var(--red-txt)' : undefined }}>{fmt(s.valor)}</span>
        <span className="sub">Conferido em {dataBR(s.ref.data).slice(0, 5)} · <button className="link" onClick={() => setAberto(true)}>Conferir com o banco</button></span>
      </> : <>
        <span className="v">—</span>
        <span className="sub"><button className="link" onClick={() => setAberto(true)}>Informe quanto tem nas contas</button> para o app acompanhar</span>
      </>}
      {aberto && createPortal(<ConferirSaldo onFechar={() => setAberto(false)} />, document.body)}
    </div>
  )
}

function ConferirSaldo({ onFechar }: { onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const s = saldoEmConta(estado)
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { ref.current?.focus() }, [])
  const v = parseValor(valor)
  const dif = s && valor.trim() ? Math.round((v - s.valor) * 100) / 100 : null
  function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (!valor.trim() || Number.isNaN(v)) { setErro('Digite o saldo de hoje.'); return }
    const hoje = hojeISO()
    atualizar((x) => ({ ...x, saldoConta: [...(x.saldoConta ?? []).filter((y) => y.data !== hoje), { data: hoje, valor: v, em: new Date().toISOString(), ja: jaNoSaldo(x, hoje) }] }))
    toast(dif && Math.abs(dif) >= 0.01 ? `Saldo atualizado · diferença de ${fmt(Math.abs(dif))}` : 'Saldo conferido')
    onFechar()
  }
  return (
    <Janela titulo={s ? 'Conferir o saldo' : 'Saldo atual'} onFechar={onFechar} largura={460}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="sub">Some o que você tem hoje nas suas contas (corrente, carteira digital, dinheiro), sem os investimentos. Daqui em diante o app soma as entradas e tira o que sair por Pix, débito, contas e faturas pagas. Compra no cartão só sai quando a fatura é paga.</div>
        <div className="sub"><strong>Lance antes o que já entrou e saiu hoje.</strong> O saldo do banco já inclui isso; o que você lançar depois de salvar mexe no saldo.</div>
        {s && <div className="sub">Pelo app, hoje: <strong>{fmt(s.valor)}</strong> ({fmt(s.ref.valor)} em {dataBR(s.ref.data)} + {fmt(s.entrou)} de entradas − {fmt(s.saiu)} de saídas)</div>}
        <div className="campo"><label className="label" htmlFor="sa-valor">Saldo no banco hoje (R$)</label>
          <input id="sa-valor" ref={ref} className="input grande" inputMode="decimal" placeholder={s ? valorParaCampo(s.valor) : '0,00'} value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        {dif !== null && Math.abs(dif) >= 0.01 && <div className="nota" style={{ margin: 0 }}>Diferença de {fmt(Math.abs(dif))} {dif > 0 ? 'a mais' : 'a menos'} no banco. Pode ser {dif > 0 ? 'uma entrada' : 'um gasto'} que não foi lançado; o saldo do banco passa a valer como o novo ponto de partida.</div>}
        {dif !== null && Math.abs(dif) < 0.01 && <div className="verde forte">Bate certinho com o app.</div>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Janela>
  )
}
