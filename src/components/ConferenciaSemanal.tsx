import { useState } from 'react'
import { aPagarDaFatura, cicloDaData, contasDoMes, estimativaInvestimento, faturaDoMes, informarValorConta, mesDaParcela, porMesMeta, resumoMeta, semValorFixo, soma, useStore, type ItemConta } from '../store'
import type { Estado } from '../types'
import { dataBR, fmt, hojeISO, mesDe, mesFatura, nomeMes, parseValor, somaMes, valorParaCampo, vencimentoDaFatura } from '../util'
import { Icone, Janela, toast } from './ui'
import { HabitoItem, TarefaItem, limiteTarefa } from './Tarefas'
import { usePagarConta } from './PagarConta'
import { EM_TESTE } from '../recursos'

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
// O 5º passo (rotina e metas) ainda está em teste: só na prévia
const PASSOS = ['Lançamentos', 'Cartões', 'Contas', 'Investimentos', ...(EM_TESTE ? ['Rotina e metas'] : [])]
/** Data local (AAAA-MM-DD) de um carimbo de data/hora. */
const diaLocal = (ts: string) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const somaDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

/** Último dia da conferência (o dia da semana escolhido) até hoje. */
function ultimoDiaDaConferencia(dia: number, hoje = hojeISO()) {
  const w = new Date(hoje + 'T12:00:00').getDay()
  return somaDias(hoje, -((w - dia + 7) % 7))
}
/** A conferência da semana está pendente? (o dia escolhido já chegou e ela não foi feita desde então) */
export function conferenciaPendente(e: Estado) {
  if (e.configurado === false) return false
  const c = e.conferencia
  return !c?.ultima || c.ultima < ultimoDiaDaConferencia(c?.dia ?? 0)
}
/** Desde quando olhar os lançamentos: a última conferência, ou 7 dias atrás. */
const desdeDe = (e: Estado) => e.conferencia?.ultima ?? somaDias(hojeISO(), -7)

/** Cartão no painel: chama para a conferência da semana. */
export function CartaoConferencia() {
  const { estado, abrirModal } = useStore()
  if (!conferenciaPendente(estado)) return null
  return (
    <section className="card planejar">
      <div className="planejar-txt">
        <Icone n="check" s={22} cor="var(--yel)" />
        <div>
          <div className="forte">Conferência da semana</div>
          <div className="sub">Uns 2 minutos: confira os lançamentos, as faturas, as contas e o saldo dos investimentos com o app do banco.</div>
        </div>
      </div>
      <div className="planejar-acoes"><button className="btn red" onClick={() => abrirModal('conferir')}>Conferir agora</button></div>
    </section>
  )
}

/** Passo a passo da conferência semanal. */
export function ConferenciaSemanal({ onFechar }: { onFechar: () => void }) {
  const { estado, atualizar, abrirModal } = useStore()
  const { pagar, janela } = usePagarConta()
  const [passo, setPasso] = useState(0)
  const [dia, setDia] = useState(estado.conferencia?.dia ?? 0)
  const hoje = hojeISO()
  const desde = desdeDe(estado)

  // 1. Lançamentos desde a última conferência: pela data OU por quando foram lançados
  //    (um saldo de cartão cadastrado hoje tem a data da fatura, que pode ser antiga)
  const novo = (x: { data: string; criadoEm?: string }) => (x.data > desde && x.data <= hoje) || (!!x.criadoEm && diaLocal(x.criadoEm) > desde && diaLocal(x.criadoEm) <= hoje)
  const gastos = estado.lancamentos.filter(novo).sort((a, b) => (b.criadoEm ?? b.data).localeCompare(a.criadoEm ?? a.data))
  const entradas = estado.rendas.filter(novo).sort((a, b) => (b.criadoEm ?? b.data).localeCompare(a.criadoEm ?? a.data))
  const nomeCartao = Object.fromEntries(estado.cartoes.map((k) => [k.id, k.nome]))
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const tipos = Object.fromEntries(estado.tiposEntrada.map((t) => [t.id, t.nome]))
  // Abrir outro formulário fecha a conferência; o cartão no painel continua lá para retomar
  const lancar = (m: string) => { onFechar(); abrirModal(m) }

  // 3. Contas vencidas ou que vencem nos próximos 7 dias; as sem valor fixo aparecem até 30 dias antes, para informar o valor do boleto
  const limite = somaDias(hoje, 7)
  const limiteSemValor = somaDias(hoje, 30)
  const contas = [mesDe(hoje), somaMes(mesDe(hoje), 1)].flatMap((m) => contasDoMes(estado, m))
    .filter((x) => !x.pago && x.vence && (semValorFixo(x.conta) ? x.vence <= limiteSemValor : x.vence <= limite && x.valor > 0))
    .filter((x, i, a) => a.findIndex((y) => y.chave === x.chave && y.mesRef === x.mesRef) === i)

  // 5. Rotina e metas
  const pendentes = estado.planos.filter((p) => !p.feito && !p.habito && !(p.pausadoAte && p.pausadoAte >= hoje))
    .filter((p) => { const l = limiteTarefa(p); return !!l && l <= limite }).sort((a, b) => (limiteTarefa(a) ?? '').localeCompare(limiteTarefa(b) ?? ''))
  const habitos = estado.planos.filter((p) => !!p.habito && !p.feito && !(p.habito.inicio && p.habito.inicio > hoje))
  const feitas = estado.planos.filter((p) => p.feito && !!p.feitoEm && p.feitoEm > desde).length
  const metas = estado.desejos.filter((d) => !d.comprado).map((d) => ({ d, r: resumoMeta(estado, d), pm: porMesMeta(estado, d) }))
  // Conta sem valor fixo: o valor do boleto vale só para este mês
  function informar(x: ItemConta, texto: string) {
    const v = texto.trim() === '' ? undefined : parseValor(texto)
    if (v !== undefined && !(v > 0)) return
    if (v === undefined && !(x.valor > 0)) return
    atualizar((s) => informarValorConta(s, x.conta.id, cicloDaData(s, x.vence ?? `${x.mesRef}-01`), v))
  }

  function concluir() {
    atualizar((s) => ({ ...s, conferencia: { dia, ultima: hoje } }))
    toast(`Conferência feita. A próxima é ${DIAS[dia] === 'sábado' || DIAS[dia] === 'domingo' ? 'no' : 'na'} ${DIAS[dia]}`)
    onFechar()
  }

  const seletorDia = (
    <div className="campo" style={{ maxWidth: 280 }}>
      <label className="label" htmlFor="conf-dia">Fazer a conferência toda</label>
      <select id="conf-dia" className="input" value={dia} onChange={(e) => setDia(Number(e.target.value))}>{DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
    </div>
  )

  return (
    <Janela titulo="Conferência da semana" onFechar={onFechar} largura={760}>
      {janela}
      <ol className="pa-passos plan-passos" aria-label="Etapas">
        {PASSOS.map((t, i) => <li key={t} className={i === passo ? 'on' : i < passo ? 'ok' : ''} aria-current={i === passo ? 'step' : undefined}><span>{i + 1}</span>{t}</li>)}
      </ol>

      {passo === 0 && (
        <div className="plan-passo">
          <p className="muted">O que entrou e saiu desde {dataBR(desde)}. Confira com o extrato e os apps dos bancos: faltou alguma coisa? Algum valor errado?</p>
          <h3 className="plan-sub">Gastos ({gastos.length}) · {fmt(soma(gastos))}</h3>
          {gastos.length === 0 && <p className="vazio">Nenhum gasto lançado no período.</p>}
          <div className="plan-tabela">
            {gastos.slice(0, 40).map((l) => (
              <div className="plan-linha conf-linha" key={l.id}>
                <div><div className="forte">{l.descricao || cats[l.categoriaId]}</div><div className="sub">{dataBR(l.data)} · {cats[l.categoriaId] ?? 'Sem categoria'}{l.pagamento === 'cartao' ? ` · ${nomeCartao[l.cartaoId ?? ''] ?? 'cartão'}, fatura de ${nomeMes(mesDaParcela(estado, l, 0)).toLowerCase()}` : ''}</div></div>
                <span className="conf-dir"><span className="forte">{fmt(l.valor)}</span><button className="icone-btn mini" aria-label={`Editar ${l.descricao}`} title="Editar" onClick={() => lancar(`gasto:${l.id}`)}><Icone n="editar" s={15} /></button></span>
              </div>
            ))}
          </div>
          <h3 className="plan-sub">Entradas ({entradas.length}) · {fmt(soma(entradas))}</h3>
          {entradas.length === 0 && <p className="vazio">Nenhuma entrada lançada no período.</p>}
          <div className="plan-tabela">
            {entradas.slice(0, 40).map((r) => (
              <div className="plan-linha conf-linha" key={r.id}>
                <div><div className="forte">{r.descricao || tipos[r.tipoId ?? '']}</div><div className="sub">{dataBR(r.data)}{r.tipoId ? ` · ${tipos[r.tipoId] ?? ''}` : ''}</div></div>
                <span className="conf-dir"><span className="forte verde">{fmt(r.valor)}</span><button className="icone-btn mini" aria-label={`Editar ${r.descricao}`} title="Editar" onClick={() => lancar(`editar-entrada:${r.id}`)}><Icone n="editar" s={15} /></button></span>
              </div>
            ))}
          </div>
          <div className="conf-acoes">
            <button className="btn peq" onClick={() => lancar('gasto')}><Icone n="plus" s={14} /> Faltou um gasto</button>
            <button className="btn peq" onClick={() => lancar('entrada')}><Icone n="plus" s={14} /> Faltou uma entrada</button>
          </div>
        </div>
      )}

      {passo === 1 && (
        <div className="plan-passo">
          <p className="muted">Compare cada fatura com o app do banco: a fechada que ainda não foi paga e a que está aberta. Se o banco mostra mais, faltou lançar alguma compra.</p>
          {estado.cartoes.length === 0 && <p className="vazio">Nenhum cartão cadastrado.</p>}
          <div className="plan-tabela">{estado.cartoes.map((k) => <ConferirCartao key={k.id} id={k.id} onLancar={() => lancar('gasto')} />)}</div>
        </div>
      )}

      {passo === 2 && (
        <div className="plan-passo">
          <p className="muted">Contas atrasadas ou que vencem até {dataBR(limite)}. Nas contas sem valor fixo, digite o valor quando o boleto chegar.</p>
          {contas.length === 0 && <p className="vazio">Nada vencendo nos próximos 7 dias. Tudo em dia.</p>}
          <div className="plan-tabela">
            {contas.map((x) => (
              <div className="plan-linha conf-linha" key={`${x.chave}-${x.mesRef}`}>
                <div><div className="forte">{x.conta.nome}</div><div className={`sub${x.vence! < hoje ? ' amarelo' : ''}`}>{x.vence! < hoje ? 'Venceu' : 'Vence'} {dataBR(x.vence!)}</div></div>
                <span className="conf-dir">
                  {semValorFixo(x.conta)
                    ? <input className="input mini" inputMode="decimal" placeholder="a informar" aria-label={`Valor de ${x.conta.nome} em ${nomeMes(x.mesRef)}`} key={`${x.chave}-${x.mesRef}-${x.valor}`}
                        defaultValue={x.valor > 0 ? valorParaCampo(x.valor) : ''} onBlur={(e) => informar(x, e.target.value)} />
                    : <span className="forte">{fmt(x.valor)}</span>}
                  <button className="btn peq" onClick={() => pagar(x)}><Icone n="check" s={14} w={2.8} /> Paguei</button></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {passo === 3 && (
        <div className="plan-passo">
          <p className="muted">O saldo abaixo é a estimativa bruta do app (antes do imposto). Confira com o banco ou a corretora: se bater, é só clicar em "Confere".</p>
          {!estado.taxas?.cdi && estado.investimentos.some((i) => i.rendimento && ['cdi', 'poupanca'].includes(i.rendimento.tipo)) && <p className="nota" style={{ margin: 0 }}>Informe o CDI em Investimentos → Taxas de referência para o app estimar o rendimento.</p>}
          {estado.investimentos.length === 0 && <p className="vazio">Nenhum investimento cadastrado.</p>}
          <div className="plan-tabela">{estado.investimentos.map((i) => <ConferirInvestimento key={i.id} id={i.id} />)}</div>
          {!EM_TESTE && seletorDia}
        </div>
      )}

      {EM_TESTE && passo === 4 && (
        <div className="plan-passo">
          <p className="muted">{feitas > 0 ? `${feitas} ${feitas === 1 ? 'tarefa feita' : 'tarefas feitas'} desde a última conferência. ` : ''}Veja o que ficou para trás e o que vem nos próximos 7 dias: marque, adie ou pause.</p>
          {pendentes.length === 0 && habitos.length === 0 && <p className="vazio">Nada atrasado nem para os próximos 7 dias.</p>}
          {pendentes.length > 0 && <div className="lista">{pendentes.map((p) => <TarefaItem key={p.id} p={p} />)}</div>}
          {habitos.length > 0 && <><div className="sub-titulo">Hábitos desta semana</div>{habitos.map((p) => <HabitoItem key={p.id} p={p} />)}</>}
          {metas.length > 0 && <>
            <div className="sub-titulo">Metas</div>
            <div className="plan-tabela">{metas.map(({ d, r, pm }) => (
              <div className="plan-linha" key={d.id}>
                <div className="plan-nome"><div className="forte">{d.nome}</div><div className="sub">{r.texto}{pm ? ` · guardar ${fmt(pm)}/mês` : ''}</div></div>
                <div className="barra" style={{ flex: 1, minWidth: 80 }}><div className={r.estourou ? 'red' : 'yel'} style={{ width: `${r.pct}%` }} /></div>
              </div>
            ))}</div>
          </>}
          {seletorDia}
        </div>
      )}

      <div className="pa-rodape plan-rodape">
        {passo > 0 ? <button className="btn" onClick={() => setPasso(passo - 1)}>Voltar</button> : <span />}
        {passo < PASSOS.length - 1 ? <button className="btn red" onClick={() => setPasso(passo + 1)}>Continuar</button> : <button className="btn red" onClick={concluir}>Concluir conferência</button>}
      </div>
    </Janela>
  )
}

/** Por cartão: a fatura fechada ainda sem pagar (se houver) e a fatura aberta. */
function ConferirCartao({ id, onLancar }: { id: string; onLancar: () => void }) {
  const { estado } = useStore()
  const k = estado.cartoes.find((x) => x.id === id)!
  const aberta = mesFatura(hojeISO(), k.diaFechamento)
  const fechada = somaMes(aberta, -1)
  const conta = estado.contas.find((c) => c.tipo === 'fatura' && c.cartaoId === id)
  const totalFechada = soma(faturaDoMes(estado, id, fechada))
  const fechadaPendente = totalFechada > 0 && !conta?.faturasPagas.includes(fechada) && aPagarDaFatura(estado, id, fechada).aPagar > 0
  return <>
    {fechadaPendente && <ConferirFatura id={id} mes={fechada} fechada onLancar={onLancar} />}
    <ConferirFatura id={id} mes={aberta} onLancar={onLancar} />
  </>
}

function ConferirFatura({ id, mes, fechada, onLancar }: { id: string; mes: string; fechada?: boolean; onLancar: () => void }) {
  const { estado } = useStore()
  const k = estado.cartoes.find((x) => x.id === id)!
  const itens = faturaDoMes(estado, id, mes)
  // Com pagamento antecipado, o banco mostra o que falta pagar: compara com isso
  const f = aPagarDaFatura(estado, id, mes)
  const jaPago = Math.round((f.antecipado + f.credito + f.financiado) * 100) / 100
  const total = jaPago > 0 ? f.aPagar : soma(itens)
  const vence = vencimentoDaFatura(mes, k.diaFechamento, k.diaVencimento)
  const [banco, setBanco] = useState('')
  const [ok, setOk] = useState(false)
  const dif = banco.trim() ? Math.round((parseValor(banco) - total) * 100) / 100 : 0
  return (
    <div className="plan-linha conf-linha conf-cartao">
      <div><div className="forte">{k.nome} · fatura de {nomeMes(mes).toLowerCase()}</div>
        <div className="sub">{fechada ? `Fechada, a pagar${vence ? ` até ${dataBR(vence)}` : ''}` : `Aberta${vence ? `, vence ${dataBR(vence)}` : ''}`} · no app: <strong>{fmt(total)}</strong>{jaPago > 0 ? ` (compras ${fmt(f.total)}, já pago antes ${fmt(jaPago)})` : ''}</div>
        {itens.length > 0 && <details className="conf-itens"><summary>{itens.length} {itens.length === 1 ? 'compra' : 'compras'}</summary>
          <ul>{itens.map((x) => <li key={x.chave}><span>{x.descricao}{x.parcelas && x.parcelas > 1 ? ` (${x.parcela}/${x.parcelas})` : ''}</span><span className="forte">{fmt(x.valor)}</span></li>)}</ul></details>}
        {dif > 0 && <div className="sub amarelo">Faltam {fmt(dif)} em compras. <button className="link" onClick={onLancar}>Lançar agora</button></div>}
        {dif < 0 && <div className="sub amarelo">O app tem {fmt(-dif)} a mais que o banco: veja se algo foi lançado duas vezes.</div>}
        {banco.trim() && dif === 0 && <div className="sub verde">Bate com o banco ✓</div>}
      </div>
      <span className="conf-dir">
        {ok ? <span className="verde forte"><Icone n="check" s={14} w={2.8} /> Confere</span> : <>
          <input className="input mini" inputMode="decimal" placeholder={jaPago > 0 ? 'Falta no banco' : 'Valor no banco'} aria-label={`Fatura de ${nomeMes(mes).toLowerCase()} de ${k.nome} no app do banco`} value={banco} onChange={(e) => setBanco(e.target.value)} style={{ width: 140 }} />
          <button className="btn peq" onClick={() => setOk(true)}>Confere</button></>}
      </span>
    </div>
  )
}

function ConferirInvestimento({ id }: { id: string }) {
  const { estado, atualizar } = useStore()
  const inv = estado.investimentos.find((i) => i.id === id)!
  const est = estimativaInvestimento(estado, id)
  const atual = est.estimado ?? est.conferido
  const [valor, setValor] = useState(valorParaCampo(atual))
  const [feito, setFeito] = useState(false)
  function conferir() {
    const v = parseValor(valor)
    if (!(v >= 0)) return
    // Guarda o saldo do banco; a diferença para o calculado vira o rendimento do período
    const dif = Math.round((v - est.conferido) * 100) / 100
    atualizar((s) => ({ ...s, investimentos: s.investimentos.map((x) => (x.id === id ? { ...x, saldos: [...x.saldos, { data: hojeISO(), valor: v, ajuste: dif }] } : x)) }))
    setFeito(true)
    toast(`${inv.nome}: saldo conferido${dif ? ` (${dif > 0 ? 'rendeu' : 'caiu'} ${fmt(Math.abs(dif))})` : ''}`)
  }
  return (
    <div className="plan-linha conf-linha">
      <div><div className="forte">{inv.nome}</div>
        <div className="sub">{est.estimado !== null ? `Estimado ${fmt(est.estimado)} · conferido ${fmt(est.conferido)} em ${dataBR(est.desde!)}` : `Último saldo ${fmt(est.conferido)}${est.desde ? ` em ${dataBR(est.desde)}` : ''}`}</div></div>
      <span className="conf-dir">
        {feito ? <span className="verde forte"><Icone n="check" s={14} w={2.8} /> Conferido</span> : <>
          <input className="input mini" inputMode="decimal" aria-label={`Saldo de ${inv.nome} no banco`} value={valor} onChange={(e) => setValor(e.target.value)} style={{ width: 140 }} />
          <button className="btn peq" onClick={conferir}>Confere</button></>}
      </span>
    </div>
  )
}
