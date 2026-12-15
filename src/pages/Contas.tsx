import { useNovaTarefa } from '../components/Tarefas'
import { useState } from 'react'
import { cicloDaData, contaEstimada, contasDoMes, faturaDoMes, mediaPagaConta, pagarConta, soma, useStore, valorContaNoCiclo } from '../store'
import { usePagarConta } from '../components/PagarConta'
import { GRUPOS, type Conta } from '../types'
import { fmt, hojeISO, mesDe, nomeMes, parseValor, uid, valorParaCampo } from '../util'
import { Icone, Kpi, Topo, confirmar, toast } from '../components/ui'

export function Contas() {
  const { estado, mes, atualizar, irPara } = useStore()
  const novaTarefa = useNovaTarefa()
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c]))
  const cartoes = Object.fromEntries(estado.cartoes.map((k) => [k.id, k]))

  const linhas = estado.contas.map((c) => {
    const lanc = c.tipo === 'despesa' ? estado.lancamentos.find((l) => l.contaId === c.id && mesDe(l.data) === mes) : undefined
    const pago = c.tipo === 'fatura' ? c.faturasPagas.includes(mes) : !!lanc
    // Valor do boleto deste ciclo (definido no planejamento) ou o valor padrão da conta
    const ciclo = cicloDaData(estado, `${mes}-${String(Math.min(c.diaVencimento ?? 1, 28)).padStart(2, '0')}`)
    const valor = c.tipo === 'fatura' ? soma(faturaDoMes(estado, c.cartaoId!, mes)) : lanc?.valor ?? valorContaNoCiclo(estado, c.id, ciclo)
    const estimado = c.tipo === 'despesa' && !lanc && contaEstimada(estado, c, ciclo)
    return { c, lanc, pago, valor, estimado }
  }).sort((a, b) => ((a.c.tipo === 'fatura' ? cartoes[a.c.cartaoId!]?.diaVencimento : a.c.diaVencimento) ?? 99) - ((b.c.tipo === 'fatura' ? cartoes[b.c.cartaoId!]?.diaVencimento : b.c.diaVencimento) ?? 99))
  const previsto = soma(linhas.map((x) => ({ valor: x.valor })))
  const pagoTotal = soma(linhas.filter((x) => x.pago).map((x) => ({ valor: x.valor })))

  const { pagar, janela } = usePagarConta()
  async function alternar(c: Conta, pago: boolean, lancId?: string, valorMes = c.valor, estimado = false) {
    if (c.tipo === 'fatura') {
      atualizar((s) => ({ ...s, contas: s.contas.map((x) => x.id === c.id ? { ...x, faturasPagas: pago ? x.faturasPagas.filter((m) => m !== mes) : [...x.faturasPagas, mes] } : x) }))
      return
    }
    if (pago) {
      if (!(await confirmar(`Desmarcar "${c.nome}"? O gasto lançado quando você marcou como paga também será apagado.`))) return
      atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((l) => l.id !== lancId) }))
      return
    }
    // Conta que varia sem o valor do mês: pergunta quanto veio
    if (c.variavel && estimado) { pagar({ chave: c.id, conta: c, mesRef: mes, valor: valorMes, pago: false, estimado: true }); return }
    const dia = c.diaVencimento ? String(Math.min(c.diaVencimento, 28)).padStart(2, '0') : null
    const data = mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-${dia ?? '01'}`
    atualizar((s) => ({ ...s, lancamentos: [...s.lancamentos, { id: uid(), data, valor: valorMes, descricao: c.nome, categoriaId: c.categoriaId ?? estado.categorias[0]?.id ?? 'diversos', pagamento: 'pix', contaId: c.id }] }))
    toast(`${c.nome} paga · ${fmt(valorMes)} lançado nas despesas`)
  }
  function editar(id: string, campo: 'diaVencimento' | 'valor', texto: string) {
    let v: number | undefined
    if (campo === 'diaVencimento') {
      if (texto === '') v = undefined
      else { const n = Number(texto); if (!(n >= 1 && n <= 31)) return; v = Math.floor(n) }
    } else {
      v = parseValor(texto); if (!(v! >= 0)) return
    }
    // Valor: vale para o ciclo deste mês e vira o novo valor padrão dos próximos
    // (na conta que varia, vale só para este ciclo: o padrão continua sendo a média)
    const c0 = estado.contas.find((c) => c.id === id)
    const ciclo = cicloDaData(estado, `${mes}-${String(Math.min(c0?.diaVencimento ?? 1, 28)).padStart(2, '0')}`)
    if (campo === 'valor' && c0?.variavel) {
      atualizar((s) => {
        const p = s.planejamentos[ciclo] ?? { entradas: {}, contas: {}, pendencias: {} }
        return { ...s, planejamentos: { ...s.planejamentos, [ciclo]: { ...p, contas: { ...p.contas, [id]: v as number } } } }
      })
      return
    }
    atualizar((s) => ({
      ...s,
      contas: s.contas.map((c) => (c.id === id ? { ...c, [campo]: v } : c)),
      planejamentos: campo === 'valor' && s.planejamentos[ciclo] ? { ...s.planejamentos, [ciclo]: { ...s.planejamentos[ciclo], contas: { ...s.planejamentos[ciclo].contas, [id]: v as number } } } : s.planejamentos,
    }))
  }
  async function apagar(c: Conta) {
    if (!(await confirmar(`Remover a conta fixa "${c.nome}"? Os gastos já lançados continuam.`))) return
    atualizar((s) => ({ ...s, contas: s.contas.filter((x) => x.id !== c.id) }))
  }

  // Nova conta fixa
  const [nNome, setNNome] = useState('')
  const [nValor, setNValor] = useState('')
  const [nDia, setNDia] = useState('')
  const [nCat, setNCat] = useState(estado.categorias[0]?.id ?? '')
  const [nVaria, setNVaria] = useState(false)
  const [nErro, setNErro] = useState('')
  function nova(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(nValor), d = nDia === '' ? undefined : Number(nDia)
    if (!nNome.trim() || (!nVaria && !(v > 0))) { setNErro(nVaria ? 'Preencha o nome da conta.' : 'Preencha o nome e um valor maior que zero.'); return }
    if (d !== undefined && !(d >= 1 && d <= 31)) { setNErro('O dia de vencimento vai de 1 a 31.'); return }
    setNErro('')
    atualizar((s) => ({ ...s, contas: [...s.contas, { id: uid(), nome: nNome.trim(), valor: v > 0 ? v : 0, diaVencimento: d, tipo: 'despesa', categoriaId: nCat, faturasPagas: [], ...(nVaria ? { variavel: true } : {}) }] }))
    setNNome(''); setNValor(''); setNDia(''); setNVaria(false)
    toast('Conta fixa adicionada')
  }

  const fechadas = contasDoMes(estado, mes).filter((x) => x.fechadaAnterior)
  return (
    <>
      <Topo sub="Contas a pagar" />
      {janela}
      <div className="kpis">
        <Kpi label="Previsto no mês" valor={fmt(previsto)} nota={`${linhas.length} contas fixas`} />
        <Kpi label="Já pago" valor={fmt(pagoTotal)} cor="var(--txt)" nota={`${linhas.filter((x) => x.pago).length} de ${linhas.length} pagas`} />
        <Kpi label="Falta pagar" valor={fmt(Math.round((previsto - pagoTotal) * 100) / 100)} cor="var(--red-txt)" nota="Contas comuns entram nas despesas ao marcar como paga" />
      </div>
      <div className="nota" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Icone n="bell" cor="var(--yel)" />
        <span>Preencha o dia de vencimento de cada conta. Quando o Google Agenda for conectado (etapa 4), elas viram lembretes automáticos.</span>
      </div>
      {fechadas.length > 0 && (
        <section className="card">
          <h2>Faturas fechadas sem pagar</h2>
          {fechadas.map((x) => (
            <div className="linha conta-linha" key={x.chave}>
              <div><div className="forte">{x.conta.nome} de {nomeMes(x.mesRef)}</div><div className="sub amarelo">{x.vence ? `Vence dia ${Number(x.vence.slice(8))}` : 'Vencimento a definir'}</div></div>
              <span className="conta-dir"><span className="forte">{fmt(x.valor)}</span>
                <button className="btn peq" onClick={() => { atualizar((s) => pagarConta(s, x)); toast(`${x.conta.nome} de ${nomeMes(x.mesRef)} paga`) }}><Icone n="check" s={14} w={2.8} /> Paguei</button></span>
            </div>
          ))}
        </section>
      )}
      <section className="card" style={{ padding: '8px 20px 12px' }}>
        <div className="tabela-wrap">
          <table style={{ minWidth: 680 }}>
            <thead><tr><th>Conta</th><th>Categoria</th><th>Dia do vencimento</th><th className="direita">Valor</th><th className="direita">Status</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {linhas.map(({ c, lanc, pago, valor, estimado }) => (
                <tr key={c.id}>
                  <td className="forte">{c.nome}{c.tipo === 'despesa' && <label className="check-linha mini-check"><input type="checkbox" checked={!!c.variavel} onChange={(e) => atualizar((s) => ({ ...s, contas: s.contas.map((x) => (x.id === c.id ? { ...x, variavel: e.target.checked || undefined } : x)) }))} aria-label={`O valor de ${c.nome} varia todo mês`} /> varia todo mês</label>}</td>
                  <td className="muted">{c.tipo === 'fatura' ? 'Soma das compras do cartão' : cats[c.categoriaId!]?.nome}</td>
                  <td>
                    {c.tipo === 'fatura' ? (
                      // Fatura: o vencimento é o do cartão (definido no cadastro do cartão)
                      cartoes[c.cartaoId!]?.diaVencimento
                        ? <span title="Vencimento do cartão. Para mudar: Ajustes → Cartões">Dia {cartoes[c.cartaoId!].diaVencimento}</span>
                        : <button className="link amarelo" onClick={() => irPara('ajustes')}>Definir no cartão</button>
                    ) : <>
                      <label className="sr" htmlFor={`d-${c.id}`}>Dia de vencimento de {c.nome}</label>
                      <input id={`d-${c.id}`} type="number" min={1} max={31} className="input mini" style={{ textAlign: 'left', width: 90, borderColor: c.diaVencimento ? undefined : 'var(--yel)' }} placeholder="definir"
                        defaultValue={c.diaVencimento ?? ''} onBlur={(e) => editar(c.id, 'diaVencimento', e.target.value)} />
                    </>}
                  </td>
                  <td className="direita">
                    {c.tipo === 'fatura' || pago ? <span className="forte">{fmt(valor)}</span> : (
                      <><label className="sr" htmlFor={`v-${c.id}`}>Valor de {c.nome}</label>
                        <input id={`v-${c.id}`} key={`${c.id}-${valor}-${estimado}`} className="input mini" inputMode="decimal" defaultValue={estimado ? '' : valorParaCampo(valor)} placeholder={estimado && valor ? `≈ ${valorParaCampo(valor)}` : '0,00'} onBlur={(e) => e.target.value.trim() && editar(c.id, 'valor', e.target.value)} />
                        {estimado && <div className="sub">{mediaPagaConta(estado, c.id) ? 'média dos últimos meses' : valor ? 'valor aproximado' : 'informe quando chegar'}</div>}</>
                    )}
                  </td>
                  <td className="direita">
                    <button className={`btn peq${pago ? ' claro' : ''}`} onClick={() => alternar(c, pago, lanc?.id, valor, estimado)} aria-label={pago ? `Desmarcar ${c.nome}` : `Marcar ${c.nome} como paga`}>
                      <Icone n="check" s={14} w={2.6} /> {pago ? 'Paga' : 'Marcar como paga'}
                    </button>
                  </td>
                  <td className="direita" style={{ whiteSpace: 'nowrap' }}>
                    <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Criar lembrete sobre ${c.nome}`} title="Criar lembrete (renegociar, cancelar, contestar)" onClick={() => novaTarefa({ origem: { tipo: 'conta', id: c.id }, area: 'financas', sugestoes: [`Renegociar ${c.nome}`, `Cancelar ${c.nome}`, `Contestar cobrança: ${c.nome}`] })}><Icone n="bell" s={16} /></button>
                    {c.tipo === 'despesa' && <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Remover ${c.nome}`} onClick={() => apagar(c)}><Icone n="lixo" s={16} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <form className="card" onSubmit={nova} aria-label="Nova conta fixa" style={{ maxWidth: 760 }}>
        <h2>Nova conta fixa</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div className="campo"><label className="label" htmlFor="n-nome">Nome</label><input id="n-nome" className="input" placeholder="Ex.: Telefone" value={nNome} onChange={(e) => setNNome(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-valor">{nVaria ? 'Valor aproximado (opcional)' : 'Valor (R$)'}</label><input id="n-valor" className="input" inputMode="decimal" placeholder="0,00" value={nValor} onChange={(e) => setNValor(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-dia">Dia do vencimento</label><input id="n-dia" type="number" min={1} max={31} className="input" placeholder="—" value={nDia} onChange={(e) => setNDia(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-cat">Categoria</label>
            <select id="n-cat" className="input" value={nCat} onChange={(e) => setNCat(e.target.value)}>
              {GRUPOS.map((g) => <optgroup key={g} label={g}>{estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
            </select></div>
        </div>
        <label className="check-linha"><input type="checkbox" checked={nVaria} onChange={(e) => setNVaria(e.target.checked)} /> O valor varia todo mês (luz, água, gás…): a previsão usa a média e o app pergunta o valor ao pagar</label>
        {nErro && <div className="erro" role="alert">{nErro}</div>}
        <button className="btn claro" type="submit" style={{ alignSelf: 'flex-start' }}>Adicionar conta</button>
      </form>
    </>
  )
}
