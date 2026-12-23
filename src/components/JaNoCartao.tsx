import { useEffect, useRef, useState } from 'react'
import { useStore, primeiraFaturaRecorrente, faturaDoMes, soma } from '../store'
import { GRUPOS, type Cartao, type Estado } from '../types'
import { dataNaFatura, fmt, hojeISO, mesFatura, vencimentoDaFatura, nomeMes, parseValor, somaMes, uid } from '../util'
import { Icone } from './ui'

export type Aba = 'mes' | 'fechada' | 'parcelas' | 'assinaturas'
const ABAS: [Aba, string][] = [['mes', 'Fatura atual'], ['fechada', 'Fatura fechada'], ['parcelas', 'Parcelamentos'], ['assinaturas', 'Assinaturas']]
/** Saldo que já estava no cartão antes do PTKash: mistura várias compras, então tem categoria própria (criada sozinha). */
export const CAT_SALDO_CARTAO = { id: 'saldo-cartao', nome: 'Saldo anterior do cartão', grupo: 'Obrigações' as const }
export const DESC_FATURA_ATUAL = 'Compras anteriores ao PTKash'
export const DESC_FATURA_FECHADA = 'Fatura fechada (antes do PTKash)'

// Valores digitados e ainda não adicionados, por cartão: o primeiro acesso confere antes de continuar
const pendentes = new Map<string, { nome: string; gravar: () => boolean }>()
export const cartoesComValorPendente = () => [...pendentes.values()]

/** "O que já está neste cartão?": total da fatura atual, fatura fechada a pagar, parcelamentos e assinaturas. */
export function JaNoCartao({ cartao, abaInicial }: { cartao: Cartao; abaInicial?: Aba }) {
  const { estado, atualizar } = useStore()
  const hoje = hojeISO()
  const aberta = mesFatura(hoje, cartao.diaFechamento) // fatura que ainda recebe compras
  const fechada = somaMes(aberta, -1)
  const contaFatura = estado.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === cartao.id)?.id
  const [aba, setAba] = useState<Aba>(abaInicial ?? 'mes')
  const [valor, setValor] = useState('')
  const [desc, setDesc] = useState('')
  const [atual, setAtual] = useState('')
  const [total, setTotal] = useState('')
  const [diaAss, setDiaAss] = useState('')
  // Categoria inicial: "Outros"/grupo Diversos, se existir (o total do mês mistura várias compras)
  const [cat, setCat] = useState((estado.categorias.find((c) => c.id === 'diversos') ?? estado.categorias.find((c) => c.grupo === 'Diversos') ?? estado.categorias[0])?.id ?? '')
  const [erro, setErro] = useState('')
  const id = cartao.id

  const doCartao = estado.lancamentos.filter((l) => l.cartaoId === id)
  const itensMes = doCartao.filter((l) => l.descricao === DESC_FATURA_ATUAL)
  const itensFechada = doCartao.filter((l) => l.descricao === DESC_FATURA_FECHADA)
  const parcs = doCartao.filter((l) => l.anterior && (l.parcelas ?? 1) > 1)
  const recs = estado.recorrentes.filter((r) => r.cartaoId === id)
  const catPadrao = cat || estado.categorias[0]?.id || 'diversos'

  function trocar(a: Aba) { setAba(a); setValor(''); setDesc(''); setAtual(''); setTotal(''); setErro('') }
  function adicionar(e: React.FormEvent) { e.preventDefault(); gravar() }
  /** Grava o que está digitado. Devolve false (e mostra o erro) se faltar algo. */
  function gravar(): boolean {
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite um valor maior que zero.'); return false }
    if (aba === 'mes') {
      // Entra na fatura aberta, como gasto real deste mês
      atualizar((s) => ({ ...comCategoriaSaldo(s), lancamentos: [...s.lancamentos, { id: uid(), data: hoje, valor: v, descricao: DESC_FATURA_ATUAL, categoriaId: CAT_SALDO_CARTAO.id, pagamento: 'cartao', cartaoId: id }] }))
    } else if (aba === 'fechada') {
      // Fatura do mês anterior, já fechada e ainda não paga: aparece em Contas a pagar
      atualizar((s) => ({ ...comCategoriaSaldo(s), lancamentos: [...s.lancamentos, { id: uid(), data: dataNaFatura(fechada, cartao.diaFechamento), valor: v, descricao: DESC_FATURA_FECHADA, categoriaId: CAT_SALDO_CARTAO.id, pagamento: 'cartao', cartaoId: id, anterior: true, contaId: contaFatura }] }))
    } else if (aba === 'parcelas') {
      const a = Number(atual), t = Number(total)
      if (!desc.trim() || !(t >= 2 && t <= 48) || !(a >= 1 && a <= t)) { setErro('Preencha a descrição e "parcela X de Y" (ex.: 3 de 10).'); return false }
      // A parcela desta fatura é a X: a 1ª caiu (X−1) faturas atrás
      const inicio = somaMes(aberta, -(a - 1))
      atualizar((s) => ({ ...s, lancamentos: [...s.lancamentos, { id: uid(), data: dataNaFatura(inicio, cartao.diaFechamento), valor: Math.round(v * t * 100) / 100, descricao: desc.trim(), categoriaId: catPadrao, pagamento: 'cartao', cartaoId: id, parcelas: t, anterior: true }] }))
    } else {
      if (!desc.trim()) { setErro('Dê um nome para a assinatura (ex.: streaming de filmes).'); return false }
      const d = diaAss.trim() ? Number(diaAss) : undefined
      if (d !== undefined && !(d >= 1 && d <= 31)) { setErro('O dia da cobrança vai de 1 a 31.'); return false }
      // Começa na fatura da próxima cobrança (a que já fechou foi paga com ela)
      atualizar((s) => ({ ...s, recorrentes: [...s.recorrentes, { id: uid(), cartaoId: id, descricao: desc.trim(), valor: v, categoriaId: catPadrao, inicio: primeiraFaturaRecorrente(s, id, d), dia: d }] }))
      setDiaAss('')
    }
    setValor(''); setDesc(''); setAtual(''); setTotal(''); setErro('')
    return true
  }
  const pendente = valor.trim() !== '' || desc.trim() !== ''
  const gravarRef = useRef(gravar)
  gravarRef.current = gravar
  useEffect(() => {
    if (!pendente) { pendentes.delete(id); return }
    pendentes.set(id, { nome: cartao.nome, gravar: () => gravarRef.current() })
    return () => { pendentes.delete(id) }
  }, [pendente, id, cartao.nome])
  const removerLanc = (lid: string) => atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((l) => l.id !== lid) }))
  const removerRec = (rid: string) => atualizar((s) => ({ ...s, recorrentes: s.recorrentes.filter((r) => r.id !== rid) }))

  const dm = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '')
  // A fatura X fecha no dia em que começa a fatura seguinte
  const fechaA = cartao.diaFechamento ? dm(dataNaFatura(somaMes(aberta, 1), cartao.diaFechamento)) : ''
  const fechaF = cartao.diaFechamento ? dm(dataNaFatura(aberta, cartao.diaFechamento)) : ''
  const vAberta = vencimentoDaFatura(aberta, cartao.diaFechamento, cartao.diaVencimento)
  const vFechada = vencimentoDaFatura(fechada, cartao.diaFechamento, cartao.diaVencimento)
  const venceA = dm(vAberta), venceF = dm(vFechada)
  const venceuF = vFechada ? vFechada < hoje : false
  const ajuda: Record<Aba, string> = {
    mes: `Fatura de ${nomeMes(aberta)}${fechaA ? `: fecha ${fechaA}` : ''}${venceA ? ` e vence ${venceA}` : ''}. Coloque o total que já está nela hoje, tirando as parcelas e assinaturas (essas você cadastra nas outras abas, senão contam duas vezes).`,
    fechada: `Fatura de ${nomeMes(fechada)}${fechaF ? `: fechou ${fechaF}` : ''}${venceF ? ` e ${venceuF ? 'venceu' : 'vence'} ${venceF}` : ''}. Só preencha se ela ainda não foi paga${venceuF ? ' (se você já pagou, deixe em branco)' : ''}. Coloque o total dela tirando as parcelas e assinaturas que você cadastrar nas outras abas: o app soma elas sozinho. Ela aparece em Contas a pagar.`,
    parcelas: `Compras parceladas que ainda estão sendo pagas. Em "Parcela atual", coloque o número da parcela que está na fatura de ${nomeMes(aberta).toLowerCase()} (a aberta${venceA ? `, vence ${venceA}` : ''}): por exemplo, 3 de 4. O app lança as que faltam nas próximas faturas. Se alguma parcela vier com centavos diferentes, ajuste depois na fatura, na aba Cartões.`,
    assinaturas: 'Cobranças que vêm todo mês neste cartão (streaming, música, plano de celular…). Com o dia da cobrança, o app sabe em que fatura cada uma entra e só conta no limite depois de cobrada.',
  }
  const lista = aba === 'mes' ? itensMes.map((l) => ({ id: l.id, txt: 'Total da fatura atual', v: fmt(l.valor), rm: () => removerLanc(l.id) }))
    : aba === 'fechada' ? itensFechada.map((l) => ({ id: l.id, txt: `Fatura de ${nomeMes(fechada)}`, v: fmt(l.valor), rm: () => removerLanc(l.id) }))
    : aba === 'parcelas' ? parcs.map((l) => ({ id: l.id, txt: l.descricao, v: `${l.parcelas}x de ${fmt(l.valor / l.parcelas!)}`, rm: () => removerLanc(l.id) }))
    : recs.map((r) => ({ id: r.id, txt: r.descricao, v: `${fmt(r.valor)}/mês${r.dia ? ` · dia ${r.dia}` : ''}`, rm: () => removerRec(r.id) }))
  // Total da fatura como o app calcula (com parcelas e assinaturas), para a pessoa conferir com o banco
  const totalApp = aba === 'mes' || aba === 'fechada' ? soma(faturaDoMes(estado, id, aba === 'mes' ? aberta : fechada)) : 0
  const contagem: Record<Aba, number> = { mes: itensMes.length, fechada: itensFechada.length, parcelas: parcs.length, assinaturas: recs.length }

  return (
    <div className="ja-cartao">
      <div className="pills" role="tablist" aria-label={`O que já está no ${cartao.nome}`}>
        {ABAS.map(([a, n]) => <button type="button" role="tab" aria-selected={aba === a} key={a} className={`pill${aba === a ? ' on' : ''}`} onClick={() => trocar(a)}>{n}{contagem[a] ? ` · ${contagem[a]}` : ''}</button>)}
      </div>
      <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>{ajuda[aba]}</p>
      {(aba === 'mes' || aba === 'fechada') && totalApp > 0 && (
        <p className="nota ja-total">Com o que você cadastrou, a fatura de {nomeMes(aba === 'mes' ? aberta : fechada).toLowerCase()} fica em <strong>{fmt(totalApp)}</strong> no app{aba === 'fechada' ? '. Confira se bate com o valor da fatura no banco.' : ' até agora. Confira com o app do banco.'}</p>
      )}
      <form className="ja-form" onSubmit={adicionar}>
        {(aba === 'parcelas' || aba === 'assinaturas') && (
          <div className="campo"><label className="label" htmlFor={`jd-${id}`}>Descrição</label>
            <input id={`jd-${id}`} className="input" placeholder={aba === 'parcelas' ? 'Ex.: Geladeira' : 'Ex.: Streaming de filmes'} value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        )}
        <div className="campo"><label className="label" htmlFor={`jv-${id}`}>{aba === 'parcelas' ? 'Valor da parcela' : aba === 'assinaturas' ? 'Valor por mês' : 'Valor total'}</label>
          <input id={`jv-${id}`} className="input" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
        {aba === 'parcelas' && <>
          <div className="campo"><label className="label" htmlFor={`ja-${id}`}>Parcela atual</label>
            <input id={`ja-${id}`} className="input" type="number" min={1} placeholder="3" value={atual} onChange={(e) => setAtual(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor={`jt-${id}`}>De quantas</label>
            <input id={`jt-${id}`} className="input" type="number" min={2} max={48} placeholder="10" value={total} onChange={(e) => setTotal(e.target.value)} /></div>
        </>}
        {aba === 'assinaturas' && <div className="campo"><label className="label" htmlFor={`jdia-${id}`}>Dia da cobrança</label>
          <input id={`jdia-${id}`} className="input" type="number" min={1} max={31} placeholder="Ex.: 20" value={diaAss} onChange={(e) => setDiaAss(e.target.value)} /></div>}
        {(aba === 'parcelas' || aba === 'assinaturas') && <div className="campo"><label className="label" htmlFor={`jc-${id}`}>Categoria</label>
          <select id={`jc-${id}`} className="input" value={catPadrao} onChange={(e) => setCat(e.target.value)}>
            {GRUPOS.map((g) => <optgroup key={g} label={g}>{estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
          </select></div>}
        <button className={`btn${pendente ? ' red' : ''}`} type="submit" style={{ alignSelf: 'end' }}>Adicionar</button>
      </form>
      {erro && <div className="erro" role="alert">{erro}</div>}
      {pendente && !erro && <p className="sub amarelo" style={{ margin: 0 }}>Clique em <strong>Adicionar</strong> para guardar este valor.</p>}
      {lista.map((x) => (
        <div className="linha" key={x.id}>
          <span className="forte">{x.txt}</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span className="forte">{x.v}</span>
            <button type="button" className="icone-btn mini" aria-label={`Remover ${x.txt}`} onClick={x.rm}><Icone n="lixo" s={14} /></button></span>
        </div>
      ))}
    </div>
  )
}

function comCategoriaSaldo(s: Estado): Estado {
  return s.categorias.some((c) => c.id === CAT_SALDO_CARTAO.id) ? s : { ...s, categorias: [...s.categorias, { ...CAT_SALDO_CARTAO }] }
}
