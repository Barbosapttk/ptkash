import { pedirAbaAjustes } from './Ajustes'
import { useNovaTarefa } from '../components/Tarefas'
import { EM_TESTE } from '../recursos'
import { useState } from 'react'
import { aPagarDaFatura, cicloDaData, contasDoMes, desfazerParcelamento, informarValorConta, pagarConta, saldoDaPendencia, semValorFixo, soma, useStore, valorContaNoCiclo } from '../store'
import { usePagarConta } from '../components/PagarConta'
import { AnteciparParcelas, FaturasDosCartoes, pegarPedidoParcelas } from '../components/CartaoPagamentos'
import { ParaOndeFoi } from '../components/BlocosMes'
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
    const valor = c.tipo === 'fatura' ? aPagarDaFatura(estado, c.cartaoId!, mes).aPagar : lanc?.valor ?? valorContaNoCiclo(estado, c.id, cicloDaData(estado, `${mes}-${String(Math.min(c.diaVencimento ?? 1, 28)).padStart(2, '0')}`))
    return { c, lanc, pago, valor, aInformar: !pago && semValorFixo(c) && !(valor > 0) }
  }).filter((x) => !(x.c.pendenciaId && !x.lanc && estado.pendencias.some((p) => p.id === x.c.pendenciaId) && saldoDaPendencia(estado, x.c.pendenciaId) <= 0))
    .sort((a, b) => ((a.c.tipo === 'fatura' ? cartoes[a.c.cartaoId!]?.diaVencimento : a.c.diaVencimento) ?? 99) - ((b.c.tipo === 'fatura' ? cartoes[b.c.cartaoId!]?.diaVencimento : b.c.diaVencimento) ?? 99))
  const previsto = soma(linhas.map((x) => ({ valor: x.valor })))
  const pagoTotal = soma(linhas.filter((x) => x.pago).map((x) => ({ valor: x.valor })))
  const aInformar = linhas.filter((x) => x.aInformar).length
  const { pagar, janela: janelaPagar } = usePagarConta()
  const venceNoMes = (c: Conta) => `${mes}-${String(Math.min(c.diaVencimento ?? 1, 28)).padStart(2, '0')}`

  async function alternar(c: Conta, pago: boolean, lancId?: string, valorMes = c.valor) {
    if (c.tipo === 'fatura') {
      // 1.2: "Paguei" da fatura pergunta se foi à vista ou parcelado; desmarcar uma fatura parcelada desfaz o parcelamento
      if (EM_TESTE && !pago) { const it = contasDoMes(estado, mes).find((x) => x.conta.id === c.id && x.mesRef === mes); if (it && it.valor > 0) { pagar(it); return } }
      const acordo = (c.acordos ?? []).find((a) => a.mesRef === mes && estado.lancamentos.some((l) => l.id === a.lancamentoId))
      if (pago && acordo) {
        if (!(await confirmar(`Esta fatura foi parcelada em ${acordo.n}x de ${fmt(acordo.parcela)}. Desmarcar desfaz o parcelamento (as parcelas saem das próximas faturas). Continuar?`))) return
        atualizar((s) => desfazerParcelamento(s, acordo.lancamentoId)); return
      }
      atualizar((s) => ({ ...s, contas: s.contas.map((x) => x.id === c.id ? { ...x, faturasPagas: pago ? x.faturasPagas.filter((m) => m !== mes) : [...x.faturasPagas, mes], pagasEm: pago ? Object.fromEntries(Object.entries(x.pagasEm ?? {}).filter(([m]) => m !== mes)) : { ...(x.pagasEm ?? {}), [mes]: new Date().toISOString() } } : x) }))
      return
    }
    if (pago) {
      if (!(await confirmar(`Desmarcar "${c.nome}"? O gasto lançado quando você marcou como paga também será apagado.`))) return
      atualizar((s) => ({ ...s, lancamentos: s.lancamentos.filter((l) => l.id !== lancId) }))
      return
    }
    if (!(valorMes > 0)) { pagar({ chave: c.id, conta: c, mesRef: mes, valor: 0, pago: false, vence: venceNoMes(c), aInformar: true }); return }
    const dia = c.diaVencimento ? String(Math.min(c.diaVencimento, 28)).padStart(2, '0') : null
    const data = mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-${dia ?? '01'}`
    atualizar((s) => ({ ...s, lancamentos: [...s.lancamentos, { id: uid(), data, valor: valorMes, descricao: c.nome, categoriaId: c.categoriaId ?? estado.categorias[0]?.id ?? 'diversos', pagamento: 'pix', contaId: c.id, ...(c.pendenciaId && s.pendencias.some((p) => p.id === c.pendenciaId) ? { pendenciaId: c.pendenciaId } : {}) }] }))
    toast(`${c.nome} paga · ${fmt(valorMes)} lançado nas despesas`)
  }
  function editar(id: string, campo: 'diaVencimento' | 'valor', texto: string) {
    let v: number | undefined
    if (campo === 'diaVencimento') {
      if (texto === '') v = undefined
      else { const n = Number(texto); if (!(n >= 1 && n <= 31)) return; v = Math.floor(n) }
    } else {
      const c0 = estado.contas.find((c) => c.id === id)
      // Conta sem valor fixo: o valor digitado é o deste mês (vazio apaga)
      if (c0 && semValorFixo(c0)) {
        const vm = texto.trim() === '' ? undefined : parseValor(texto)
        if (vm !== undefined && !(vm >= 0)) return
        atualizar((s) => informarValorConta(s, id, cicloDaData(s, venceNoMes(c0)), vm || undefined))
        return
      }
      // Conta fixa: apagar o valor a transforma em conta sem valor fixo
      v = texto.trim() === '' ? 0 : parseValor(texto); if (!(v! >= 0)) return
    }
    // Valor: vale para o ciclo deste mês e vira o novo valor padrão dos próximos
    const c0 = estado.contas.find((c) => c.id === id)
    const ciclo = cicloDaData(estado, `${mes}-${String(Math.min(c0?.diaVencimento ?? 1, 28)).padStart(2, '0')}`)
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
  const [nErro, setNErro] = useState('')
  function nova(e: React.FormEvent) {
    e.preventDefault()
    const v = nValor.trim() === '' ? 0 : parseValor(nValor), d = nDia === '' ? undefined : Number(nDia)
    if (!nNome.trim()) { setNErro('Preencha o nome da conta.'); return }
    if (!(v >= 0)) { setNErro('Valor inválido. Deixe em branco se o valor muda todo mês.'); return }
    if (d !== undefined && !(d >= 1 && d <= 31)) { setNErro('O dia de vencimento vai de 1 a 31.'); return }
    setNErro('')
    atualizar((s) => ({ ...s, contas: [...s.contas, { id: uid(), nome: nNome.trim(), valor: v, diaVencimento: d, tipo: 'despesa', categoriaId: nCat, faturasPagas: [] }] }))
    setNNome(''); setNValor(''); setNDia('')
    toast(v > 0 ? 'Conta fixa adicionada' : 'Conta adicionada · o valor você informa a cada mês')
  }

  const fechadas = contasDoMes(estado, mes).filter((x) => x.fechadaAnterior)
  // Cartões → "Antecipar parcelas" abre a janela aqui (pagar fica em A pagar)
  const [antParcelas, setAntParcelas] = useState(() => (EM_TESTE ? pegarPedidoParcelas() : ''))
  return (
    <>
      <Topo sub="Contas a pagar" />
      {janelaPagar}
      {antParcelas && <AnteciparParcelas lancId={antParcelas} onFechar={() => setAntParcelas('')} />}
      <div className="nota" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <Icone n="bell" cor="var(--yel)" />
        <span>Preencha o dia de vencimento de cada conta. Com o Google Agenda conectado (Ajustes → Google Agenda), elas viram lembretes automáticos.</span>
      </div>
      <div className="kpis">
        <Kpi label="Previsto no mês" valor={fmt(previsto)} nota={aInformar ? `${linhas.length} contas · ${aInformar} com valor a informar` : `${linhas.length} contas fixas`} />
        <Kpi label="Já pago" valor={fmt(pagoTotal)} cor="var(--txt)" nota={`${linhas.filter((x) => x.pago).length} de ${linhas.length} pagas`} />
        <Kpi label="Falta pagar" valor={fmt(Math.round((previsto - pagoTotal) * 100) / 100)} cor="var(--red-txt)" nota="Contas comuns entram nas despesas ao marcar como paga" />
      </div>

      <div className="cols alinhar">
      <div className="col-1 col-flex"><ParaOndeFoi mes={mes} detalhado empilhado /></div>
      <div className="col-2 col-flex">
      {EM_TESTE && mes === mesDe(hojeISO()) && <FaturasDosCartoes pagar={pagar} />}
      {!EM_TESTE && fechadas.length > 0 && (
        <section className="card">
          <h2>Faturas fechadas sem pagar</h2>
          {fechadas.map((x) => (
            <div className="linha conta-linha" key={x.chave}>
              <div><div className="forte">{x.conta.nome} de {nomeMes(x.mesRef)}</div><div className="sub amarelo">{x.vence ? `Vence dia ${Number(x.vence.slice(8))}` : 'Vencimento a definir'}</div></div>
              <span className="conta-dir"><span className="forte">{fmt(x.valor)}</span>
                <button className="btn peq" onClick={() => { if (EM_TESTE) pagar(x); else { atualizar((s) => pagarConta(s, x)); toast(`${x.conta.nome} de ${nomeMes(x.mesRef)} paga`) } }}><Icone n="check" s={14} w={2.8} /> Paguei</button></span>
            </div>
          ))}
        </section>
      )}
      <section className="card" style={{ padding: '18px 20px 12px' }}>
        <div className="card-head"><h2>Contas do mês</h2><span className="sub">Contas fixas e faturas dos cartões: valor, vencimento e pagamento</span></div>
        <div className="tabela-wrap">
          <table className="tab-contas" style={{ minWidth: 600 }}>
            <thead><tr><th>Conta</th><th>Categoria</th><th>Dia do vencimento</th><th className="direita">Valor</th><th className="direita">Status</th><th><span className="sr">Ações</span></th></tr></thead>
            <tbody>
              {linhas.map(({ c, lanc, pago, valor }) => (
                <tr key={c.id}>
                  <td className="forte">{c.nome}</td>
                  <td className="muted">{c.tipo === 'fatura' ? 'Soma das compras do cartão' : cats[c.categoriaId!]?.nome}</td>
                  <td>
                    {c.tipo === 'fatura' ? (
                      // Fatura: o vencimento é o do cartão (definido no cadastro do cartão)
                      cartoes[c.cartaoId!]?.diaVencimento
                        ? <span title="Vencimento do cartão. Para mudar: Ajustes → Cartões">Dia {cartoes[c.cartaoId!].diaVencimento}</span>
                        : <button className="link amarelo" onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}>Definir no cartão</button>
                    ) : <>
                      <label className="sr" htmlFor={`d-${c.id}`}>Dia de vencimento de {c.nome}</label>
                      <input id={`d-${c.id}`} type="number" min={1} max={31} className="input mini" style={{ textAlign: 'left', width: 90, borderColor: c.diaVencimento ? undefined : 'var(--yel)' }} placeholder="definir"
                        defaultValue={c.diaVencimento ?? ''} onBlur={(e) => editar(c.id, 'diaVencimento', e.target.value)} />
                    </>}
                  </td>
                  <td className="direita">
                    {c.tipo === 'fatura' || pago ? <span className="forte">{fmt(valor)}</span> : (
                      <><label className="sr" htmlFor={`v-${c.id}`}>Valor de {c.nome}</label>
                        <input id={`v-${c.id}`} key={`${c.id}-${valor}`} className="input mini" inputMode="decimal" placeholder={semValorFixo(c) ? 'a informar' : '0,00'} title={semValorFixo(c) ? 'Sem valor fixo: o valor digitado vale só para este mês' : 'Valor de todo mês'}
                          style={semValorFixo(c) && !(valor > 0) ? { borderColor: 'var(--yel)' } : undefined}
                          defaultValue={valor > 0 ? valorParaCampo(valor) : ''} onBlur={(e) => editar(c.id, 'valor', e.target.value)} /></>
                    )}
                  </td>
                  <td className="direita">
                    <button className={`btn peq${pago ? ' claro' : ''}`} onClick={() => alternar(c, pago, lanc?.id, valor)} aria-label={pago ? `Desmarcar ${c.nome}` : `Marcar ${c.nome} como paga`}>
                      <Icone n="check" s={14} w={2.6} /> {pago ? 'Paga' : 'Marcar como paga'}
                    </button>
                  </td>
                  <td className="direita" style={{ whiteSpace: 'nowrap' }}>
                    {EM_TESTE && <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Criar lembrete sobre ${c.nome}`} title="Criar lembrete (renegociar, cancelar, contestar)" onClick={() => novaTarefa({ origem: { tipo: 'conta', id: c.id }, area: 'financas', sugestoes: [`Renegociar ${c.nome}`, `Cancelar ${c.nome}`, `Contestar cobrança: ${c.nome}`] })}><Icone n="bell" s={16} /></button>}
                    {c.tipo === 'despesa' && <button className="icone-btn" style={{ width: 34, height: 34 }} aria-label={`Remover ${c.nome}`} onClick={() => apagar(c)}><Icone n="lixo" s={16} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      </div>
      </div>
      <form className="card" onSubmit={nova} aria-label="Nova conta fixa" style={{ maxWidth: 760 }}>
        <h2>Nova conta fixa</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
          <div className="campo"><label className="label" htmlFor="n-nome">Nome</label><input id="n-nome" className="input" placeholder="Ex.: Telefone" value={nNome} onChange={(e) => setNNome(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-valor">Valor (R$)</label><input id="n-valor" className="input" inputMode="decimal" placeholder="Muda todo mês" value={nValor} onChange={(e) => setNValor(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-dia">Dia do vencimento</label><input id="n-dia" type="number" min={1} max={31} className="input" placeholder="—" value={nDia} onChange={(e) => setNDia(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="n-cat">Categoria</label>
            <select id="n-cat" className="input" value={nCat} onChange={(e) => setNCat(e.target.value)}>
              {GRUPOS.map((g) => <optgroup key={g} label={g}>{estado.categorias.filter((c) => c.grupo === g).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
            </select></div>
        </div>
        <p className="sub" style={{ margin: 0 }}>Deixe o valor em branco se ele muda todo mês (luz, água). Aí você informa o valor de cada mês aqui, na conferência da semana ou ao marcar como paga.</p>
        {nErro && <div className="erro" role="alert">{nErro}</div>}
        <button className="btn claro" type="submit" style={{ alignSelf: 'flex-start' }}>Adicionar conta</button>
      </form>
    </>
  )
}
