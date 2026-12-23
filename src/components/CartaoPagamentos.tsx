import { useMemo, useState } from 'react'
import {
  aPagarDaFatura, anteciparPagamento, anteciparParcelas, desfazerAntecipacaoParcelas, desfazerParcelamento, jurosDaParcelaInformada, limiteUsado, mudarEncargos, pagarConta,
  pagarParteDaFatura, parcelaComJuros, parcelarFatura, parcelasParaAntecipar, removerAntecipacao, situacaoCartao, useStore, type ItemConta,
} from '../store'
import type { Estado } from '../types'
import { dataBR, fmt, hojeISO, nomeMes, parseValor, somaMes, valorParaCampo } from '../util'
import { Icone, Janela, confirmar, toast } from './ui'

/*
 * Pagamentos do cartão (1.2, em teste):
 * - Antecipar pagamento: paga parte (ou tudo) de uma fatura antes; libera o limite na hora e desconta do que falta pagar.
 * - Paguei a fatura: à vista ou parcelado com o banco (entrada + parcelas com juros nas próximas faturas).
 * - Antecipar parcelas de uma compra: as últimas parcelas saem das faturas futuras e caem na fatura aberta, com desconto.
 */

const r2 = (n: number) => Math.round(n * 100) / 100

/** Janela "Antecipar pagamento": escolhe o cartão e a fatura (aberta ou fechada sem pagar), o valor e o dia. */
export function AnteciparPagamento({ cartaoInicial, mesInicial, onFechar }: { cartaoInicial?: string; mesInicial?: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const [cartaoId, setCartaoId] = useState(cartaoInicial || estado.cartoes[0]?.id || '')
  const k = estado.cartoes.find((c) => c.id === cartaoId)
  const st = k ? situacaoCartao(estado, k.id) : null
  // Só a fatura aberta: a fechada é paga pelo "Paguei" (valor todo, uma parte ou parcelado)
  const opcoes = st ? [st.aberta] : []
  const [mesRef, setMesRef] = useState(mesInicial ?? '')
  const m = opcoes.some((f) => f.mesRef === mesRef) ? mesRef : st?.aberta.mesRef ?? ''
  const f = k && m ? aPagarDaFatura(estado, k.id, m) : null
  const [valor, setValor] = useState('')
  const [data, setData] = useState(hojeISO())
  const [erro, setErro] = useState('')
  const conta = estado.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartaoId)
  const feitas = (conta?.antecipacoes ?? []).filter((a) => a.mesRef === m)
  const aberta = m === st?.aberta.mesRef
  function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    const v = parseValor(valor)
    if (!k || !m) return
    if (!(v > 0)) { setErro('Digite quanto você pagou.'); return }
    if (data > hojeISO()) { setErro('A data não pode ser depois de hoje.'); return }
    atualizar((s) => anteciparPagamento(s, k.id, m, v, data))
    const sobra = f ? r2(v - f.aPagar) : 0
    toast(sobra > 0.004 ? `${fmt(v)} antecipado · ${fmt(sobra)} fica de crédito para a próxima fatura` : `${fmt(v)} antecipado · o limite do ${k.nome} foi liberado`)
    onFechar()
  }
  if (!estado.cartoes.length) return null
  return (
    <Janela titulo="Antecipar pagamento" onFechar={onFechar} largura={500}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="sub" style={{ margin: 0 }}>Pagou parte da fatura aberta antes de ela fechar? Registre aqui: o valor volta para o limite disponível na hora e sai do que falta pagar quando a fatura vencer.</p>
        {estado.cartoes.length > 1 && <div className="pills" role="group" aria-label="Cartão">
          {estado.cartoes.map((c) => <button type="button" key={c.id} className={`pill${c.id === cartaoId ? ' on' : ''}`} aria-pressed={c.id === cartaoId} onClick={() => { setCartaoId(c.id); setMesRef('') }}><span className="bola" style={{ background: c.cor }} />{c.nome}</button>)}
        </div>}
        {opcoes.length > 1 && <div className="pills" role="group" aria-label="Fatura">
          {opcoes.map((x) => <button type="button" key={x.mesRef} className={`pill${x.mesRef === m ? ' on' : ''}`} aria-pressed={x.mesRef === m} onClick={() => setMesRef(x.mesRef)}>{x.mesRef === st?.aberta.mesRef ? 'Fatura aberta' : `Fechada · ${nomeMes(x.mesRef).toLowerCase()}`}</button>)}
        </div>}
        {f && <div className="antecipar-resumo">
          <div className="linha"><span>{aberta ? 'Fatura aberta até agora' : `Fatura de ${nomeMes(m).toLowerCase()}`}</span><strong>{fmt(f.total)}</strong></div>
          {f.antecipado + f.credito > 0 && <div className="linha sub"><span>Já pago antes</span><span>− {fmt(r2(f.antecipado + f.credito))}</span></div>}
          <div className="linha"><span>Falta pagar</span><strong>{fmt(f.aPagar)}</strong></div>
          {aberta && <div className="sub">A fatura aberta ainda pode crescer até fechar. Se você pagar mais do que ela der, a diferença fica de crédito para a fatura seguinte.</div>}
        </div>}
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="ap-valor">Valor pago (R$)</label>
            <input id="ap-valor" className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus /></div>
          <div className="campo"><label className="label" htmlFor="ap-data">Dia do pagamento</label>
            <input id="ap-data" className="input" type="date" max={hojeISO()} value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        {f && f.aPagar > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={() => setValor(valorParaCampo(f.aPagar))}>Paguei tudo o que falta ({fmt(f.aPagar)})</button>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        {feitas.length > 0 && <div className="antecipar-lista">
          <div className="label">Já antecipado nesta fatura</div>
          {feitas.map((a) => <div className="linha" key={a.id}><span>{dataBR(a.data)} · {fmt(a.valor)}</span>
            <button type="button" className="icone-btn mini" aria-label={`Apagar o pagamento antecipado de ${fmt(a.valor)}`} onClick={async () => { if (await confirmar(`Apagar o pagamento antecipado de ${fmt(a.valor)} (${dataBR(a.data)})?`)) { atualizar((s) => removerAntecipacao(s, cartaoId, a.id)); toast('Pagamento antecipado apagado') } }}><Icone n="lixo" s={16} /></button></div>)}
        </div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Antecipar pagamento</button>
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Janela>
  )
}

/** Como fica o limite do cartão depois de uma mudança (para mostrar antes de salvar). */
function LimiteDepois({ cartaoId, depois }: { cartaoId: string; depois: (s: Estado) => Estado }) {
  const { estado } = useStore()
  const k = estado.cartoes.find((c) => c.id === cartaoId)
  if (!k?.limite) return null
  const hoje = hojeISO().slice(0, 7)
  const antes = limiteUsado(estado, cartaoId, hoje)
  let dep = antes
  try { dep = limiteUsado(depois(estado), cartaoId, hoje) } catch { /* sem prévia */ }
  return (
    <div className="linha sub limite-depois"><span>Limite disponível do {k.nome}</span>
      <span>{fmt(Math.max(0, k.limite - antes))} → <strong>{fmt(Math.max(0, k.limite - dep))}</strong></span></div>
  )
}

/** "Paguei" de uma fatura: o valor todo, só uma parte (o resto vai para a próxima fatura) ou parcelado com o banco. */
export function PagarFatura({ item, onFechar }: { item: ItemConta; onFechar: (ok: boolean) => void }) {
  const { estado, atualizar } = useStore()
  const [modo, setModo] = useState<'' | 'parte' | 'parcelado'>('')
  const k = estado.cartoes.find((c) => c.id === item.conta.cartaoId)
  if (modo === 'parcelado' && k) return <ParcelarFatura item={item} onFechar={onFechar} onVoltar={() => setModo('')} />
  if (modo === 'parte' && k) return <PagarParte item={item} onFechar={onFechar} onVoltar={() => setModo('')} />
  return (
    <Janela titulo={`Paguei · fatura de ${nomeMes(item.mesRef).toLowerCase()}`} onFechar={() => onFechar(false)} largura={460}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="antecipar-resumo">
          <div className="linha"><span>{item.conta.nome}</span><strong>{fmt(item.valor)}</strong></div>
          {(item.antecipado ?? 0) > 0 && <div className="sub">Total da fatura {fmt(item.total ?? item.valor)}, com {fmt(item.antecipado!)} já pago antes.</div>}
          {k && <LimiteDepois cartaoId={k.id} depois={(s) => pagarConta(s, item)} />}
        </div>
        <button className="btn red" style={{ alignSelf: 'flex-start' }} onClick={() => { atualizar((s) => pagarConta(s, item)); toast(`${item.conta.nome} paga`); onFechar(true) }}><Icone n="check" s={16} w={2.8} /> Paguei o valor todo</button>
        <div className="pagar-fatura-outras">
          <button className="link" onClick={() => setModo('parte')}>Paguei só uma parte</button>
          <button className="link" onClick={() => setModo('parcelado')}>Parcelei com o banco</button>
        </div>
      </div>
    </Janela>
  )
}

/** Pagou só uma parte: o resto vai para a próxima fatura ("saldo da fatura anterior"), com os juros e impostos do banco. */
function PagarParte({ item, onFechar, onVoltar }: { item: ItemConta; onFechar: (ok: boolean) => void; onVoltar: () => void }) {
  const { estado, atualizar } = useStore()
  const k = estado.cartoes.find((c) => c.id === item.conta.cartaoId)!
  const [valor, setValor] = useState('')
  const [juros, setJuros] = useState('')
  const [erro, setErro] = useState('')
  const total = item.valor
  const pago = parseValor(valor) || 0, enc = parseValor(juros) || 0
  const resto = r2(total - pago)
  const prox = somaMes(item.mesRef, 1)
  function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!(pago > 0)) { setErro('Digite quanto você pagou.'); return }
    if (pago >= total) { setErro('Esse valor paga a fatura toda: volte e use "Paguei o valor todo".'); return }
    atualizar((s) => pagarParteDaFatura(s, k.id, item.mesRef, total, pago, enc))
    toast(`${fmt(pago)} pago · ${fmt(resto)} foi para a fatura de ${nomeMes(prox).toLowerCase()}`)
    onFechar(true)
  }
  return (
    <Janela titulo={`Paguei uma parte · fatura de ${nomeMes(item.mesRef).toLowerCase()}`} onFechar={() => onFechar(false)} largura={500}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="sub" style={{ margin: 0 }}>O que faltar vai para a próxima fatura como saldo da fatura anterior, com os juros e impostos do banco (crédito rotativo). Esse resto não conta como gasto de novo; só os juros e impostos entram nos gastos.</p>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="pp-valor">Quanto você pagou (R$)</label><input id="pp-valor" className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} autoFocus /></div>
          <div className="campo"><label className="label" htmlFor="pp-juros">Juros e impostos (R$)</label><input id="pp-juros" className="input grande" inputMode="decimal" placeholder="0,00" value={juros} onChange={(e) => setJuros(e.target.value)} /></div>
        </div>
        <div className="sub">Ainda não sabe os juros? Deixe em branco e informe quando a fatura de {nomeMes(prox).toLowerCase()} fechar (em A pagar, "Alterar juros").</div>
        {pago > 0 && pago < total && <div className="antecipar-resumo">
          <div className="linha"><span>Fatura</span><strong>{fmt(total)}</strong></div>
          <div className="linha"><span>Pago agora</span><span>− {fmt(pago)}</span></div>
          <div className="linha"><span>Vai para a fatura de {nomeMes(prox).toLowerCase()}</span><strong>{fmt(r2(resto + enc))}</strong></div>
          {enc > 0 && <div className="sub">{fmt(resto)} de saldo + {fmt(enc)} de juros e impostos</div>}
          <LimiteDepois cartaoId={k.id} depois={(s) => pagarParteDaFatura(s, k.id, item.mesRef, total, pago, enc)} />
        </div>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          <button type="button" className="btn" onClick={onVoltar}>Voltar</button>
        </div>
      </form>
    </Janela>
  )
}

/** Parcelamento da fatura com o banco: a pessoa informa os juros ao mês ou o valor da parcela (um calcula o outro). */
function ParcelarFatura({ item, onFechar, onVoltar }: { item: ItemConta; onFechar: (ok: boolean) => void; onVoltar: () => void }) {
  const { estado, atualizar } = useStore()
  const k = estado.cartoes.find((c) => c.id === item.conta.cartaoId)!
  const [total, setTotal] = useState(valorParaCampo(item.valor))
  const [entrada, setEntrada] = useState('')
  const [n, setN] = useState('6')
  const [juros, setJuros] = useState('')
  const [parcela, setParcela] = useState('')
  const [pelo, setPelo] = useState<'juros' | 'parcela'>('juros')
  const [erro, setErro] = useState('')
  const T = parseValor(total), E = parseValor(entrada) || 0, N = Math.max(0, Math.floor(Number(n) || 0))
  const financiado = r2(T - E)
  const calc = useMemo(() => {
    if (!(financiado > 0) || N < 1) return null
    if (pelo === 'juros') { const j = parseValor(juros) || 0; return { juros: j, parcela: parcelaComJuros(financiado, N, j) } }
    const p = parseValor(parcela)
    return p > 0 ? { juros: jurosDaParcelaInformada(financiado, N, p), parcela: p } : null
  }, [financiado, N, pelo, juros, parcela])
  const totalPago = calc ? r2(E + calc.parcela * N) : 0
  const jurosTotal = calc ? Math.max(0, r2(calc.parcela * N - financiado)) : 0
  function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!(T > 0)) { setErro('Digite o valor da fatura.'); return }
    if (E >= T) { setErro('A entrada cobre a fatura toda: use "Paguei o valor todo".'); return }
    if (N < 1 || N > 48) { setErro('Digite em quantas parcelas (1 a 48).'); return }
    if (!calc || !(calc.parcela > 0)) { setErro('Digite os juros ao mês ou o valor da parcela.'); return }
    if (calc.parcela * N < financiado - 0.05) { setErro('As parcelas somam menos do que o valor parcelado. Confira o valor da parcela.'); return }
    atualizar((s) => parcelarFatura(s, k.id, item.mesRef, { total: T, entrada: E, n: N, parcela: calc.parcela, juros: calc.juros }))
    toast(`Fatura parcelada em ${N}x de ${fmt(calc.parcela)} · as parcelas entram nas próximas faturas`)
    onFechar(true)
  }
  const prox = somaMes(item.mesRef, 1)
  return (
    <Janela titulo={`Parcelar a fatura de ${nomeMes(item.mesRef).toLowerCase()}`} onFechar={() => onFechar(false)} largura={620}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="sub" style={{ margin: 0 }}>Use os números que o banco mostrou no acordo. Informe os juros ao mês e o app calcula a parcela, ou informe a parcela e o app calcula os juros.</p>
        <div className="grid3">
          <div className="campo"><label className="label" htmlFor="pf-total">Valor da fatura (R$)</label><input id="pf-total" className="input" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="pf-entrada">Entrada paga agora (R$)</label><input id="pf-entrada" className="input" inputMode="decimal" placeholder="0,00" value={entrada} onChange={(e) => setEntrada(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="pf-n">Parcelas</label><input id="pf-n" className="input" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value.replace(/\D/g, '').slice(0, 2))} /></div>
        </div>
        <div className="pills" role="group" aria-label="Como informar">
          <button type="button" className={`pill${pelo === 'juros' ? ' on' : ''}`} aria-pressed={pelo === 'juros'} onClick={() => { setPelo('juros'); if (calc) setJuros(valorParaCampo(calc.juros)) }}>Sei os juros ao mês</button>
          <button type="button" className={`pill${pelo === 'parcela' ? ' on' : ''}`} aria-pressed={pelo === 'parcela'} onClick={() => { setPelo('parcela'); if (calc) setParcela(valorParaCampo(calc.parcela)) }}>Sei o valor da parcela</button>
        </div>
        <div className="grid2">
          {pelo === 'juros'
            ? <div className="campo"><label className="label" htmlFor="pf-juros">Juros ao mês (%)</label><input id="pf-juros" className="input grande" inputMode="decimal" placeholder="0,00" value={juros} onChange={(e) => setJuros(e.target.value)} /></div>
            : <div className="campo"><label className="label" htmlFor="pf-parcela">Valor de cada parcela (R$)</label><input id="pf-parcela" className="input grande" inputMode="decimal" placeholder="0,00" value={parcela} onChange={(e) => setParcela(e.target.value)} /></div>}
          <div className="parcelar-calc" aria-live="polite">
            {calc ? (pelo === 'juros' ? <><span className="sub">Parcela</span><strong>{N}x de {fmt(calc.parcela)}</strong></> : <><span className="sub">Juros</span><strong>{calc.juros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% ao mês</strong></>) : <span className="sub">Preencha os campos ao lado</span>}
          </div>
        </div>
        {calc && <>
          <div className="antecipar-resumo parcelar-totais">
            <div className="linha"><span>Parcelado</span><strong>{fmt(financiado)}</strong></div>
            <div className="linha"><span>Total que você vai pagar</span><strong>{fmt(totalPago)}</strong></div>
            <div className="linha"><span>Juros no total</span><strong className={jurosTotal > 0 ? 'amarelo' : ''}>{fmt(jurosTotal)}</strong></div>
            <LimiteDepois cartaoId={k.id} depois={(s) => parcelarFatura(s, k.id, item.mesRef, { total: T, entrada: E, n: N, parcela: calc.parcela, juros: calc.juros })} />
          </div>
          <div className="tabela-wrap"><table className="parcelar-tabela">
            <thead><tr><th>Parcela</th><th>Fatura</th><th className="direita">Valor</th><th className="direita">Juros</th></tr></thead>
            <tbody>
              {E > 0 && <tr><td>Entrada</td><td>agora</td><td className="direita">{fmt(E)}</td><td className="direita muted">—</td></tr>}
              {Array.from({ length: Math.min(N, 48) }, (_, i) => {
                const base = Math.floor((financiado / N) * 100) / 100
                const principal = i === N - 1 ? r2(financiado - base * (N - 1)) : base
                return <tr key={i}><td>{i + 1}/{N}</td><td>{nomeMes(somaMes(prox, i)).toLowerCase()}</td><td className="direita">{fmt(calc.parcela)}</td><td className="direita muted">{fmt(Math.max(0, r2(calc.parcela - principal)))}</td></tr>
              })}
            </tbody>
          </table></div>
          <p className="sub" style={{ margin: 0 }}>As parcelas entram nas faturas do {k.nome} a partir de {nomeMes(prox).toLowerCase()} e ocupam o limite como uma compra parcelada. Nos gastos, cada parcela conta só a parte de juros, na categoria "Juros e encargos do cartão".</p>
        </>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar parcelamento</button>
          <button type="button" className="btn" onClick={onVoltar}>Voltar</button>
        </div>
      </form>
    </Janela>
  )
}

/** Antecipar parcelas de uma compra parcelada: as últimas saem das faturas futuras e entram na fatura aberta. */
export function AnteciparParcelas({ lancId, onFechar }: { lancId: string; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const l = estado.lancamentos.find((x) => x.id === lancId)
  const info = l ? parcelasParaAntecipar(estado, l) : null
  const max = info?.futuras.length ?? 0
  const [qtd, setQtd] = useState(max)
  const ultimas = info ? info.futuras.slice(max - qtd) : []
  const cheio = r2(ultimas.reduce((t, c) => t + c.valor, 0))
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')
  if (!l || !info) return null
  const n = Math.max(1, l.parcelas ?? 1)
  const v = valor ? parseValor(valor) : cheio
  const desconto = r2(cheio - v)
  function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    if (!(qtd >= 1 && qtd <= max)) { setErro('Escolha quantas parcelas.'); return }
    if (!(v > 0)) { setErro('Digite o valor que você pagou.'); return }
    if (v > cheio + 0.005) { setErro(`Antecipar não sai mais caro: o valor fica até ${fmt(cheio)}.`); return }
    atualizar((s) => anteciparParcelas(s, l!.id, qtd, v))
    toast(`${qtd} ${qtd > 1 ? 'parcelas antecipadas' : 'parcela antecipada'} · ${fmt(v)} na fatura aberta${desconto > 0.004 ? `, com ${fmt(desconto)} de desconto` : ''}`)
    onFechar()
  }
  return (
    <Janela titulo={`Antecipar parcelas · ${l.descricao}`} onFechar={onFechar} largura={500}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {max === 0 ? <p className="sub" style={{ margin: 0 }}>Não há parcelas para antecipar: as que faltam já estão na fatura aberta ou em faturas fechadas.</p> : <>
          <p className="sub" style={{ margin: 0 }}>O banco cobra as parcelas antecipadas (as últimas) na fatura aberta, normalmente com desconto. Elas saem das faturas seguintes e o limite delas é liberado quando essa fatura for paga.</p>
          <div className="campo"><span className="label">Quantas parcelas (faltam {max} depois da fatura aberta)</span>
            <div className="pills" role="group" aria-label="Quantas parcelas">
              {Array.from({ length: max }, (_, i) => i + 1).map((q) => <button type="button" key={q} className={`pill${q === qtd ? ' on' : ''}`} aria-pressed={q === qtd} onClick={() => { setQtd(q); setValor('') }}>{q === max ? `Todas (${q})` : q}</button>)}
            </div></div>
          <div className="antecipar-resumo">
            <div className="linha"><span>Parcelas {n - qtd + 1} a {n}{qtd === 1 ? '' : ''} sem desconto</span><strong>{fmt(cheio)}</strong></div>
            {desconto > 0.004 && <div className="linha"><span>Desconto</span><strong className="verde">− {fmt(desconto)}</strong></div>}
          </div>
          <div className="campo"><label className="label" htmlFor="apc-valor">Valor com desconto (o que o banco cobrou)</label>
            <input id="apc-valor" className="input grande" inputMode="decimal" placeholder={valorParaCampo(cheio)} value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          <div className="sub">Entra na fatura aberta ({nomeMes(info.aberta).toLowerCase()}).</div>
        </>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        {(l.antecipadas?.length ?? 0) > 0 && <button type="button" className="link" style={{ alignSelf: 'flex-start' }} onClick={async () => {
          const a = l.antecipadas![l.antecipadas!.length - 1]
          if (!(await confirmar(`Desfazer a antecipação de ${a.qtd} ${a.qtd > 1 ? 'parcelas' : 'parcela'} (${fmt(a.valor)}, ${dataBR(a.data)})? Elas voltam para as faturas de antes.`))) return
          atualizar((s) => desfazerAntecipacaoParcelas(s, l.id)); toast('Antecipação desfeita'); onFechar()
        }}>Desfazer a última antecipação</button>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {max > 0 && <button type="submit" className="btn red">Antecipar</button>}
          <button type="button" className="btn" onClick={onFechar}>{max > 0 ? 'Cancelar' : 'Fechar'}</button>
        </div>
      </form>
    </Janela>
  )
}


/** Pedido vindo de outra aba (Cartões → "Antecipar parcelas"): abre a janela em A pagar. */
let parcelasPedidas = ''
export function pedirAnteciparParcelas(lancId: string) { parcelasPedidas = lancId }
export function pegarPedidoParcelas() { const x = parcelasPedidas; parcelasPedidas = ''; return x }

/**
 * Bloco "Faturas dos cartões" de A pagar (1.2): por cartão, as faturas fechadas sem pagar (Paguei), a fatura aberta
 * (Antecipar pagamento) e o que foi parcelado ou passou para a próxima fatura (Alterar juros, Desfazer). Discreto.
 */
export function FaturasDosCartoes({ pagar }: { pagar: (x: ItemConta) => void }) {
  const { estado, atualizar } = useStore()
  const [antecipar, setAntecipar] = useState('')
  const [juros, setJuros] = useState<{ lancId: string; valor: number } | null>(null)
  const hoje = hojeISO()
  const curta = (d?: string) => (d ? dataBR(d).slice(0, 5) : '—')
  const linhas = estado.cartoes.map((k) => {
    const st = situacaoCartao(estado, k.id)
    const conta = estado.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === k.id)
    // Parcelamentos e restos de fatura que ainda têm cobrança nas faturas abertas ou futuras
    const acordos = (conta?.acordos ?? []).filter((a) => {
      const l = estado.lancamentos.find((x) => x.id === a.lancamentoId)
      return !!l && a.mesRef >= somaMes(st.aberta.mesRef, -(a.n + 1))
    })
    return { k, st, acordos }
  }).filter((x) => x.st.fechadas.length || x.st.aberta.valor > 0 || x.acordos.length)
  if (!linhas.length) return null
  return (
    <section className="card faturas-cartoes">
      <div className="card-head"><h2>Faturas dos cartões</h2><span className="sub">Pagar a fatura não soma de novo nos gastos</span></div>
      {linhas.map(({ k, st, acordos }) => (
        <div key={k.id} className="fc-cartao">
          <div className="fc-nome"><span className="bola" style={{ background: k.cor }} />{k.nome}</div>
          {st.fechadas.map((f) => { const it = st.item(f); return (
            <div className="linha fc-linha" key={f.mesRef}>
              <div><div>Fatura de {nomeMes(f.mesRef).toLowerCase()}</div><div className={`sub${f.vence && f.vence < hoje ? ' amarelo' : ''}`}>{f.vence ? `${f.vence < hoje ? 'Venceu' : 'Vence'} ${curta(f.vence)}` : 'Sem vencimento'}{f.antecipado > 0 ? ` · ${fmt(f.antecipado)} já pago antes` : ''}</div></div>
              <span className="conta-dir"><span className="forte">{fmt(f.aPagar)}</span>{it && <button className="btn peq" onClick={() => pagar(it)}><Icone n="check" s={14} w={2.8} /> Paguei</button>}</span>
            </div>) })}
          {st.aberta.valor > 0 && <div className="linha fc-linha">
            <div><div>Fatura aberta</div><div className="sub">{st.aberta.fecha ? `Fecha ${curta(st.aberta.fecha)}` : 'Sem dia de fechamento'}{st.aberta.vence ? ` · vence ${curta(st.aberta.vence)}` : ''}{st.aberta.antecipado > 0 ? ` · ${fmt(st.aberta.antecipado)} já antecipado` : ''}</div></div>
            <span className="conta-dir"><span className="forte">{fmt(st.aberta.antecipado > 0 ? st.aberta.aPagar : st.aberta.valor)}</span><button className="link" onClick={() => setAntecipar(k.id)}>Antecipar pagamento</button></span>
          </div>}
          {acordos.map((a) => (
            <div className="linha fc-linha fc-acordo" key={a.id}>
              <div className="sub">{a.tipo === 'rotativo'
                ? <>Fatura de {nomeMes(a.mesRef).toLowerCase()}: pagou {fmt(a.entrada)}, {fmt(r2(a.total - a.entrada))} foi para a fatura seguinte{a.encargos ? ` com ${fmt(a.encargos)} de juros e impostos` : ' (juros a informar)'}</>
                : <>Fatura de {nomeMes(a.mesRef).toLowerCase()} parcelada: {a.entrada > 0 ? `entrada de ${fmt(a.entrada)} + ` : ''}{a.n}x de {fmt(a.parcela)}</>}</div>
              <span className="fc-links">
                {a.tipo === 'rotativo' && <button className="link" onClick={() => setJuros({ lancId: a.lancamentoId, valor: a.encargos ?? 0 })}>Alterar juros</button>}
                <button className="link" onClick={async () => { if (await confirmar(`Desfazer? A fatura de ${nomeMes(a.mesRef).toLowerCase()} volta a ficar a pagar e o que foi para as próximas faturas sai delas.`)) { atualizar((s) => desfazerParcelamento(s, a.lancamentoId)); toast('Desfeito') } }}>Desfazer</button>
              </span>
            </div>
          ))}
        </div>
      ))}
      {antecipar && <AnteciparPagamento cartaoInicial={antecipar} onFechar={() => setAntecipar('')} />}
      {juros && <AlterarJuros {...juros} onFechar={() => setJuros(null)} />}
    </section>
  )
}

function AlterarJuros({ lancId, valor, onFechar }: { lancId: string; valor: number; onFechar: () => void }) {
  const { atualizar } = useStore()
  const [v, setV] = useState(valor ? valorParaCampo(valor) : '')
  return (
    <Janela titulo="Juros e impostos do resto da fatura" onFechar={onFechar} largura={420}>
      <form onSubmit={(e) => { e.preventDefault(); const n = parseValor(v) || 0; atualizar((s) => mudarEncargos(s, lancId, n)); toast('Juros atualizados'); onFechar() }} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="sub" style={{ margin: 0 }}>Use o valor de juros e impostos (IOF) que aparece na fatura nova, junto do saldo da fatura anterior.</p>
        <div className="campo"><label className="label" htmlFor="aj-enc">Juros e impostos (R$)</label><input id="aj-enc" className="input grande" inputMode="decimal" placeholder="0,00" value={v} onChange={(e) => setV(e.target.value)} autoFocus /></div>
        <div style={{ display: 'flex', gap: 10 }}><button type="submit" className="btn red">Salvar</button><button type="button" className="btn" onClick={onFechar}>Cancelar</button></div>
      </form>
    </Janela>
  )
}
