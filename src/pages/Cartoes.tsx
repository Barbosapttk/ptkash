import { pedirAbaAjustes } from './Ajustes'
import { useState } from 'react'
import { faturaDoCartao, faturaDoMes, limiteUsado, previsaoLimite, valorParcela, pagarConta, parcelamentosAtivos, porCategoria, soma, useStore, situacaoCartao } from '../store'
import { dataBR, fmt, hojeISO, mesDe, nomeMes, parseValor, valorParaCampo } from '../util'
import { Icone, Janela, confirmar, toast, Topo, VerFoto } from '../components/ui'
import { EM_TESTE } from '../recursos'
import { JaNoCartao } from '../components/JaNoCartao'
import { pedirAnteciparParcelas } from '../components/CartaoPagamentos'

const NOME_SITUACAO = { paga: 'paga ✓', 'a pagar': 'a pagar', atrasada: 'atrasada', aberta: 'aberta (recebendo compras)', prevista: 'prevista (parcelas e assinaturas)' } as const

export function Cartoes() {
  const { estado, mes, irPara, abrirModal, atualizar } = useStore()
  // Sem filtro, a lista mostra todos os cartões juntos; clicar num cartão filtra (clicar de novo volta para todos)
  const [sel, setSel] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const [antiga, setAntiga] = useState(false)

  const cartao = estado.cartoes.find((c) => c.id === sel)
  const visiveis = cartao ? [cartao] : estado.cartoes
  const varios = visiveis.length > 1
  const nomeCartao = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.nome]))
  const corCartao = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.cor]))
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const hoje = mesDe(hojeISO())
  // Situação de hoje de cada cartão (não depende do mês aberto): faturas fechadas a pagar e a fatura aberta
  const situacao = Object.fromEntries(estado.cartoes.map((c) => [c.id, situacaoCartao(estado, c.id)]))
  const doMes = (c: { id: string }, m: string) => faturaDoMes(estado, c.id, m).map((x) => ({ ...x, cartaoId: c.id }))
  // No mês atual, a lista mostra a fatura aberta (as compras de hoje entram nela); a do mês, se já fechou, fica numa linha recolhida
  const mesAtualTela = mes === hoje
  const fechadasDoMes = mesAtualTela ? visiveis.map((c) => ({ c, f: faturaDoCartao(estado, c.id, mes) })).filter(({ c, f }) => f.mesRef !== situacao[c.id].aberta.mesRef && f.valor > 0) : []
  const [abrirFechada, setAbrirFechada] = useState('')
  const itens = (mesAtualTela ? visiveis.flatMap((c) => doMes(c, situacao[c.id].aberta.mesRef)) : visiveis.flatMap((c) => doMes(c, mes))).sort((a, b) => b.data.localeCompare(a.data))
  const [ajuste, setAjuste] = useState<{ lancId: string; i: number; n: number; desc: string; valor: number } | null>(null)
  const cat = Object.entries(porCategoria(itens)).sort((a, b) => b[1] - a[1])
  const maior = Math.max(1, ...cat.map((x) => x[1]))
  const parcelamentos = visiveis.flatMap((c) => parcelamentosAtivos(estado, c.id, mes))
  const recorrentes = estado.recorrentes.filter((r) => visiveis.some((c) => c.id === r.cartaoId) && (!r.fim || r.fim >= mes))
  const titulo = cartao ? cartao.nome : 'Todos os cartões'
  const faturas = visiveis.flatMap((c) => situacao[c.id].fechadas.map((f) => situacao[c.id].item(f)!).filter(Boolean))
    .sort((a, b) => (a.vence ?? '9').localeCompare(b.vence ?? '9'))
  const abertas = visiveis.map((c) => ({ c, f: situacao[c.id].aberta }))
  const curta = (d?: string) => (d ? dataBR(d).slice(0, 5) : '—')

  return (
    <>
      <Topo sub="Cartões de crédito · fatura do mês">
        <button className="btn" onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}><Icone n="ajustes" s={18} /> Configurar cartões</button>
      </Topo>
      {EM_TESTE && estado.cartoes.length > 1 && (
        <div className="cartoes-abas" role="tablist" aria-label="Qual cartão ver">
          <button role="tab" aria-selected={!cartao} className={`cartoes-aba${!cartao ? ' on' : ''}`} onClick={() => setSel('')}>Todos os cartões</button>
          {estado.cartoes.map((c) => <button role="tab" key={c.id} aria-selected={sel === c.id} className={`cartoes-aba${sel === c.id ? ' on' : ''}`} onClick={() => setSel(c.id)}><span className="bola" style={{ background: c.cor }} />{c.nome}</button>)}
        </div>
      )}
      <div className={`tiles${EM_TESTE && cartao ? ' tem-escolhido' : ''}`}>
        {estado.cartoes.map((c) => {
          const st = situacao[c.id]
          // Mês atual: situação de hoje (fechada a pagar + aberta). Outro mês: a fatura daquele mês.
          const outroMes = mes !== mesDe(hojeISO())
          const fm = faturaDoCartao(estado, c.id, mes)
          const usado = limiteUsado(estado, c.id, hoje)
          const pct = c.limite ? Math.min(100, (usado / c.limite) * 100) : 0
          const prev = previsaoLimite(estado, c.id)
          const pctPrev = c.limite ? Math.min(100 - pct, (prev.recorrentes / c.limite) * 100) : 0
          return (
            <button key={c.id} className={`tile${sel === c.id ? ' on' : ''}${EM_TESTE && cartao && sel !== c.id ? ' apagado' : ''}`} style={{ background: c.cor }} onClick={() => setSel(sel === c.id ? '' : c.id)} aria-pressed={sel === c.id} title={sel === c.id ? 'Mostrar todos os cartões' : `Mostrar só ${c.nome}`}>
              <span className="linha" style={{ width: '100%' }}><span className="forte">{c.nome}</span><Icone n="card" s={22} /></span>
              <span>
                {outroMes ? <>
                  <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>Fatura de {nomeMes(mes).toLowerCase()} · {NOME_SITUACAO[fm.situacao]}</span>
                  <span className="v" style={{ display: 'block' }}>{fmt(fm.valor)}</span>
                  <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{fm.fecha ? `Fecha ${curta(fm.fecha)} · ` : ''}Vence {curta(fm.vence)}</span>
                </> : <>
                {st.fechadas.map((f) => <span key={f.mesRef} className="tile-fechada">Fechada · {f.vence && f.vence < hojeISO() ? 'venceu' : 'vence'} {curta(f.vence)}: <strong>{fmt(f.aPagar)}</strong>{f.antecipado > 0 ? ` (de ${fmt(f.valor)})` : ''}</span>)}
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{st.semFechamento ? `Fatura de ${nomeMes(st.aberta.mesRef).toLowerCase()}` : 'Fatura aberta'}</span>
                <span className="v" style={{ display: 'block' }}>{fmt(st.aberta.valor)}</span>
                {st.aberta.antecipado > 0 && <span className="tile-antecipado">Já pago antes: {fmt(st.aberta.antecipado)} · falta {fmt(st.aberta.aPagar)}</span>}
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{st.semFechamento ? `Vence ${curta(st.aberta.vence)} · sem dia de fechamento` : `Fecha ${curta(st.aberta.fecha)} · Vence ${curta(st.aberta.vence)}`}</span>
                </>}
              </span>
              {c.limite ? (
                <span className="limite">
                  <span className="linha limite-total"><span>Limite</span><span>{fmt(c.limite)}</span></span>
                  <span className="limite-barra duas"><span style={{ width: `${pct}%` }} />{pctPrev > 0 && <span className="prev" style={{ width: `${pctPrev}%` }} />}</span>
                  <span className="limite-grade">
                    <span><span><span className="bolinha usado" />Usado</span><strong>{fmt(usado)}</strong></span>
                    <span title={prev.itens.map((x) => `${x.descricao}: ${fmt(x.valor)}${x.data ? ` (${curta(x.data)})` : ''}`).join('\n') || 'Nenhuma assinatura a cobrar'}><span><span className="bolinha prev" />Previsto</span><strong>{fmt(prev.recorrentes)}</strong></span>
                    <span>Disponível hoje<strong>{fmt(Math.max(0, c.limite - usado))}</strong></span>
                    <span className="apos">Após a previsão<strong>{fmt(Math.max(0, c.limite - usado - prev.recorrentes))}</strong></span>
                  </span>
                  {prev.parcelasFuturas > 0 && <span className="limite-nota">O usado inclui {fmt(prev.parcelasFuturas)} de parcelas das próximas faturas</span>}
                </span>
              ) : <span style={{ fontSize: 12, opacity: 0.85 }}>Limite não cadastrado</span>}
            </button>
          )
        })}
      </div>
      {!EM_TESTE && estado.cartoes.length > 1 && (
        <div className="cartoes-filtro" role="group" aria-label="Filtrar por cartão">
          <span className="sub">Mostrando:</span>
          <button className={`pill${!cartao ? ' on' : ''}`} onClick={() => setSel('')} aria-pressed={!cartao}>Todos os cartões</button>
          {estado.cartoes.map((c) => <button key={c.id} className={`pill${sel === c.id ? ' on' : ''}`} onClick={() => setSel(sel === c.id ? '' : c.id)} aria-pressed={sel === c.id}><span className="bola" style={{ background: c.cor }} />{c.nome}</button>)}
        </div>
      )}
      {!EM_TESTE && (faturas.length > 0 || abertas.some((x) => x.f.valor > 0)) && (
        <section className="card">
          <div className="card-head"><h2>Faturas para pagar</h2><span className="sub">Já fecharam · pagar a fatura não soma de novo nas despesas</span></div>
          {faturas.map((x) => {
            const k = estado.cartoes.find((c) => c.id === x.conta.cartaoId)
            return (
              <div className="linha conta-linha" key={x.chave}>
                <div><div className="forte"><span className="cartao-nome"><span className="bola" style={{ background: k?.cor }} />{k?.nome}</span> · fatura de {nomeMes(x.mesRef).toLowerCase()}</div>
                  <div className={`sub${!x.pago && x.vence && x.vence < hojeISO() ? ' amarelo' : ''}`}>{x.vence ? `${!x.pago && x.vence < hojeISO() ? 'Venceu' : 'Vence'} ${dataBR(x.vence)}` : 'Sem vencimento: defina no cartão'}{(x.antecipado ?? 0) > 0 ? ` · total ${fmt(x.total ?? 0)}, ${fmt(x.antecipado!)} já pago antes` : ''}</div></div>
                <span className="conta-dir"><span className="forte">{fmt(x.valor)}</span>
                  {x.pago ? <span className="verde forte"><Icone n="check" s={14} w={2.8} /> Paga</span>
                    : <button className="btn peq" onClick={() => { atualizar((s) => pagarConta(s, x)); toast(`Fatura do ${k?.nome} paga`) }}><Icone n="check" s={14} w={2.8} /> Paguei</button>}</span>
              </div>
            )
          })}
          {EM_TESTE && estado.cartoes.map((k) => {
            // Mais de uma fatura sem pagar no mesmo cartão: pagar todas de uma vez (1.2, em teste)
            const doCartao = faturas.filter((x) => !x.pago && x.conta.cartaoId === k.id)
            if (doCartao.length < 2) return null
            const total = doCartao.reduce((t, x) => t + x.valor, 0)
            return (
              <div className="linha conta-linha pagar-todas" key={`todas-${k.id}`}>
                <div className="sub">{k.nome}: {doCartao.length} faturas sem pagar, {fmt(total)} no total</div>
                <button className="btn peq red" onClick={async () => {
                  if (!(await confirmar(`Marcar como pagas as ${doCartao.length} faturas do ${k.nome} (${fmt(total)})?`))) return
                  atualizar((s) => doCartao.reduce((acc, x) => pagarConta(acc, x), s)); toast(`${doCartao.length} faturas do ${k.nome} pagas`)
                }}><Icone n="check" s={14} w={2.8} /> Paguei {doCartao.length === 2 ? 'as duas' : `as ${doCartao.length}`}</button>
              </div>
            )
          })}
          {faturas.length === 0 && <p className="vazio" style={{ margin: 0 }}>Nenhuma fatura fechada para pagar.</p>}
          {abertas.filter((x) => x.f.valor > 0).map(({ c, f }) => (
            <div className="linha conta-linha fatura-aberta" key={`ab-${c.id}`}>
              <div><div className="forte"><span className="cartao-nome"><span className="bola" style={{ background: c.cor }} />{c.nome}</span> · fatura aberta</div>
                <div className="sub">{f.fecha ? `Recebendo as compras · fecha ${curta(f.fecha)}` : 'Fatura do mês · cadastre o dia de fechamento em Ajustes → Cartões para separar fechada e aberta'}{f.vence ? ` · vence ${curta(f.vence)}` : ''}</div></div>
              <span className="conta-dir"><span className="forte">{fmt(f.valor)}</span></span>
            </div>
          ))}
        </section>
      )}
      {estado.cartoes.length > 0 && (
        <div className="cols">
          <div className="col-1">
            <section className="card">
              <div className="card-head"><h2>Onde {varios ? 'os cartões foram usados' : 'o cartão foi usado'}</h2>{varios && <span className="sub">{titulo}</span>}</div>
              {cat.length === 0 && <p className="vazio">Nenhuma compra nesta fatura.</p>}
              {cat.map(([id, v], i) => (
                <div key={id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div className="linha"><span>{cats[id] ?? 'Sem categoria'}</span><span className="forte">{fmt(v)}</span></div>
                  <div className="barra"><div className={i === 0 ? 'red' : ''} style={{ width: `${(v / maior) * 100}%` }} /></div>
                </div>
              ))}
            </section>
            <section className="card">
              <div className="card-head"><h2>Parcelamentos ativos</h2>{EM_TESTE && <button className="btn peq" onClick={() => setAntiga(true)}><Icone n="plus" s={14} /> Compra parcelada antiga</button>}</div>
              {parcelamentos.length === 0 && <p className="vazio">Nenhuma compra parcelada em andamento.</p>}
              {parcelamentos.map((p) => (
                <div key={p.l.id} className="item-mini">
                  <div className="linha"><span className="forte">{p.l.descricao}{varios && <span className="sub"> · {nomeCartao[p.l.cartaoId ?? '']}</span>}</span><span className="tag">{Math.max(1, p.atual)}/{p.n}</span></div>
                  <div className="linha sub"><span>{p.n}x de {fmt(p.valorParcela)} · total {fmt(p.l.valor)}</span><span>até {nomeMes(p.ultimoMes)}</span></div>
                  <div className="barra"><div className="yel" style={{ width: `${(Math.max(0, p.atual - 1) / p.n) * 100}%` }} /></div>
                  {EM_TESTE && <div className="parc-acoes">
                    {p.l.acordo ? <span className="sub">Parcelamento da fatura · nos gastos entra só o juro</span> : <>
                      <span className="sub">{p.antecipadas > 0 ? `${p.antecipadas} ${p.antecipadas > 1 ? 'parcelas antecipadas' : 'parcela antecipada'} · falta ${fmt(p.restante)}` : ''}</span>
                      <button className="link" title="Abre em A pagar" onClick={() => { pedirAnteciparParcelas(p.l.id); irPara('contas') }}>Antecipar parcelas</button>
                    </>}
                  </div>}
                </div>
              ))}
            </section>
            <section className="card">
              <div className="card-head"><h2>Recorrentes no cartão</h2><button className="link" onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}>Gerenciar</button></div>
              {recorrentes.length === 0 && <p className="vazio">Nenhuma assinatura ou compra fixa cadastrada. Cadastre em Ajustes → Cartões.</p>}
              {recorrentes.map((r) => (
                <div className="linha" key={r.id}><div><div className="forte">{r.descricao}</div><div className="sub">{cats[r.categoriaId] ?? ''}{varios ? ` · ${nomeCartao[r.cartaoId ?? ''] ?? ''}` : ''} · {r.dia ? `cobra dia ${r.dia} · ` : ''}desde a fatura de {nomeMes(r.inicio).toLowerCase()}</div></div><span className="forte">{fmt(r.valor)}/mês</span></div>
              ))}
            </section>
          </div>
          <section className="card col-2">
            {mesAtualTela && fechadasDoMes.map(({ c, f }) => (
              <div className="fatura-fechada" key={`fm-${c.id}`}>
                <button className="fatura-fechada-linha" aria-expanded={abrirFechada === c.id} onClick={() => setAbrirFechada(abrirFechada === c.id ? '' : c.id)}>
                  <span className="forte"><span className="cartao-nome"><span className="bola" style={{ background: c.cor }} />{varios ? `${c.nome} · ` : ''}Fatura de {nomeMes(mes).split(' ')[0].toLowerCase()}</span></span>
                  <span className={`tag-fatura ${f.situacao.replace(' ', '-')}`}>{NOME_SITUACAO[f.situacao]}{f.vence && !f.paga ? ` · vence ${curta(f.vence)}` : ''}</span>
                  <span className="forte">{fmt(f.valor)}</span>
                  <Icone n={abrirFechada === c.id ? 'cima' : 'baixo'} s={14} />
                </button>
                {abrirFechada === c.id && <div className="fatura-fechada-itens">{doMes(c, mes).sort((a, b) => b.data.localeCompare(a.data)).map((x) => (
                  <div className="linha" key={x.chave}><span>{x.origem === 'recorrente' ? 'Assinatura' : dataBR(x.data).slice(0, 5)} · {x.descricao}{x.parcelas && x.parcelas > 1 ? ` (${x.parcela}/${x.parcelas})` : ''}</span><span>{fmt(x.valor)}</span></div>
                ))}</div>}
              </div>
            ))}
            <div className="card-head"><h2>{mesAtualTela ? `${varios ? 'Faturas abertas' : 'Fatura aberta'}${EM_TESTE ? ` · ${visiveis.map((c) => c.nome).join(' + ')}` : ''} · ${fmt(soma(itens))}` : `${varios ? 'Faturas' : 'Fatura'} de ${nomeMes(mes)}${EM_TESTE ? ` · ${visiveis.map((c) => c.nome).join(' + ')}` : ''} · ${fmt(soma(itens))}`}</h2><button className="link" onClick={() => abrirModal('gasto')}>+ Nova compra</button></div>
            {mesAtualTela
              ? <div className="situacao-faturas">{visiveis.map((c) => { const a = situacao[c.id].aberta; return <span key={c.id} className="tag-fatura aberta">{varios ? `${c.nome}: ` : ''}{a.fecha ? `fecha ${curta(a.fecha)}` : 'aberta'}{a.vence ? ` · vence ${curta(a.vence)}` : ''}</span> })}<span className="sub">Compras desde o último fechamento, inclusive as de hoje, com as parcelas e as assinaturas que caem nela.</span></div>
              : <div className="situacao-faturas">{visiveis.map((c) => { const f = faturaDoCartao(estado, c.id, mes); return f.valor > 0 ? <span key={c.id} className={`tag-fatura ${f.situacao.replace(' ', '-')}`}>{varios ? `${c.nome}: ` : ''}{NOME_SITUACAO[f.situacao]}{f.vence && !f.paga ? ` · vence ${curta(f.vence)}` : ''}</span> : null })}</div>}
            <div className="tabela-wrap">
              <table style={{ minWidth: varios ? 640 : 520 }}>
                <thead><tr><th>Data</th><th>Onde</th>{varios && <th>Cartão</th>}<th>Categoria</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
                <tbody>
                  {itens.length === 0 && <tr><td colSpan={varios ? 7 : 6} className="vazio">{mesAtualTela ? 'Nenhuma compra na fatura aberta ainda.' : 'Nenhuma compra nesta fatura ainda.'}</td></tr>}
                  {itens.map((x) => (
                    <tr key={x.chave}>
                      <td>{x.origem === 'recorrente' ? (estado.recorrentes.find((r) => r.id === x.recorrenteId)?.dia ? dataBR(x.data) : 'Todo mês') : dataBR(x.data)}</td>
                      <td className="forte">{x.descricao}{x.parcelas && x.parcelas > 1 && <span className="tag" style={{ marginLeft: 8 }}>{x.parcela}/{x.parcelas}</span>}{x.origem === 'recorrente' && <span className="tag" style={{ marginLeft: 8 }}>recorrente</span>}</td>
                      {varios && <td><span className="cartao-nome"><span className="bola" style={{ background: corCartao[x.cartaoId ?? ''] }} />{nomeCartao[x.cartaoId ?? '']}</span></td>}
                      <td className="muted">{cats[x.categoriaId]}</td>
                      <td>{x.fotoId ? <button className="icone-btn mini" aria-label="Ver foto da nota" onClick={() => setFoto(x.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                      <td className="direita forte">{fmt(x.valor)}</td>
                      <td className="direita" style={{ whiteSpace: 'nowrap' }}>{x.origem === 'parcela' && x.lancamentoId && <button className="icone-btn mini" title="Ajustar só esta parcela (quando o banco cobra centavos diferentes)" aria-label={`Ajustar a parcela ${x.parcela} de ${x.descricao}`} onClick={() => setAjuste({ lancId: x.lancamentoId!, i: x.parcela! - 1, n: x.parcelas!, desc: x.descricao, valor: x.valor })}><Icone n="moeda" s={16} /></button>}{x.lancamentoId ? <button className="icone-btn mini" aria-label={`Editar ${x.descricao}`} onClick={() => abrirModal(`gasto:${x.lancamentoId}`)}><Icone n="editar" s={16} /></button> : <button className="icone-btn mini" aria-label={`Editar recorrente ${x.descricao} em Ajustes`} onClick={() => { pedirAbaAjustes('cartoes'); irPara('ajustes') }}><Icone n="editar" s={16} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {antiga && <CompraParceladaAntiga cartaoInicial={sel} onFechar={() => setAntiga(false)} />}
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
      {ajuste && <AjustarParcela {...ajuste} onFechar={() => setAjuste(null)} />}
    </>
  )
}

/** Ajusta o valor de uma parcela só (o banco às vezes cobra centavos diferentes numa delas). */
function AjustarParcela({ lancId, i, n, desc, valor, onFechar }: { lancId: string; i: number; n: number; desc: string; valor: number; onFechar: () => void }) {
  const { estado, atualizar } = useStore()
  const l = estado.lancamentos.find((x) => x.id === lancId)
  const [v, setV] = useState(valorParaCampo(valor))
  const [erro, setErro] = useState('')
  if (!l) return null
  const padrao = valorParcela(l.valor, n, i)
  function salvar(ev: React.FormEvent) {
    ev.preventDefault()
    const nv = parseValor(v)
    if (!(nv > 0)) { setErro('Digite o valor desta parcela.'); return }
    atualizar((s) => ({ ...s, lancamentos: s.lancamentos.map((x) => {
      if (x.id !== lancId) return x
      const aj = { ...(x.ajustesParcela ?? {}) }
      if (Math.abs(nv - padrao) < 0.005) delete aj[i]; else aj[i] = nv
      return { ...x, ajustesParcela: Object.keys(aj).length ? aj : undefined }
    }) }))
    toast(`Parcela ${i + 1}/${n} ajustada para ${fmt(nv)}`)
    onFechar()
  }
  return (
    <Janela titulo={`Parcela ${i + 1}/${n} · ${desc}`} onFechar={onFechar} largura={440}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <p className="sub" style={{ margin: 0 }}>Use quando o banco cobra centavos diferentes nesta parcela. Muda só ela; as outras continuam como estão. Valor calculado: {fmt(padrao)}.</p>
        <div className="campo"><label className="label" htmlFor="aj-p">Valor desta parcela</label><input id="aj-p" className="input grande" inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} /></div>
        {erro && <div className="erro" role="alert">{erro}</div>}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="submit" className="btn red">Salvar</button>
          {l.ajustesParcela?.[i] !== undefined && <button type="button" className="btn" onClick={() => { setV(valorParaCampo(padrao)) }}>Voltar ao calculado</button>}
          <button type="button" className="btn" onClick={onFechar}>Cancelar</button>
        </div>
      </form>
    </Janela>
  )
}

/** "+ Compra parcelada antiga" (1.2, em teste): parcelamento que já estava em andamento antes do PTKash, sem ir até Ajustes. */
function CompraParceladaAntiga({ onFechar, cartaoInicial }: { onFechar: () => void; cartaoInicial?: string }) {
  const { estado } = useStore()
  const [id, setId] = useState(cartaoInicial || estado.cartoes[0]?.id)
  const cartao = estado.cartoes.find((c) => c.id === id)
  return (
    <Janela titulo="Compra parcelada de antes do PTKash" onFechar={onFechar} largura={640}>
      {estado.cartoes.length > 1 && <div className="pills" role="group" aria-label="Cartão">
        {estado.cartoes.map((c) => <button key={c.id} className={`pill${c.id === id ? ' on' : ''}`} onClick={() => setId(c.id)}><span className="bola" style={{ background: c.cor }} />{c.nome}</button>)}
      </div>}
      <p className="sub" style={{ margin: 0 }}>Se você já informou o total da fatura atual com esta parcela dentro, tire o valor dela de lá (aba "Fatura atual"), para não contar duas vezes.</p>
      {cartao && <JaNoCartao key={cartao.id} cartao={cartao} abaInicial="parcelas" />}
    </Janela>
  )
}
