import { useState } from 'react'
import { faturaDoCartao, faturaDoMes, limiteUsado, pagarConta, parcelamentosAtivos, porCategoria, soma, useStore, situacaoCartao } from '../store'
import { dataBR, fmt, hojeISO, mesDe, nomeMes } from '../util'
import { Icone, toast, Topo, VerFoto } from '../components/ui'

const NOME_SITUACAO = { paga: 'paga ✓', 'a pagar': 'a pagar', atrasada: 'atrasada', aberta: 'aberta (recebendo compras)', prevista: 'prevista (parcelas e assinaturas)' } as const

export function Cartoes() {
  const { estado, mes, irPara, abrirModal, atualizar } = useStore()
  // Sem filtro, a lista mostra todos os cartões juntos; clicar num cartão filtra (clicar de novo volta para todos)
  const [sel, setSel] = useState('')
  const [foto, setFoto] = useState<string | null>(null)
  const cartao = estado.cartoes.find((c) => c.id === sel)
  const visiveis = cartao ? [cartao] : estado.cartoes
  const varios = visiveis.length > 1
  const nomeCartao = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.nome]))
  const corCartao = Object.fromEntries(estado.cartoes.map((c) => [c.id, c.cor]))
  const cats = Object.fromEntries(estado.categorias.map((c) => [c.id, c.nome]))
  const hoje = mesDe(hojeISO())
  const itens = visiveis.flatMap((c) => faturaDoMes(estado, c.id, mes).map((x) => ({ ...x, cartaoId: c.id }))).sort((a, b) => b.data.localeCompare(a.data))
  const cat = Object.entries(porCategoria(itens)).sort((a, b) => b[1] - a[1])
  const maior = Math.max(1, ...cat.map((x) => x[1]))
  const parcelamentos = visiveis.flatMap((c) => parcelamentosAtivos(estado, c.id, mes))
  const recorrentes = estado.recorrentes.filter((r) => visiveis.some((c) => c.id === r.cartaoId) && (!r.fim || r.fim >= mes))
  const titulo = cartao ? cartao.nome : 'Todos os cartões'
  // Situação de hoje de cada cartão (não depende do mês aberto): faturas fechadas a pagar e a fatura aberta
  const situacao = Object.fromEntries(estado.cartoes.map((c) => [c.id, situacaoCartao(estado, c.id)]))
  const faturas = visiveis.flatMap((c) => situacao[c.id].fechadas.map((f) => situacao[c.id].item(f)!).filter(Boolean))
    .sort((a, b) => (a.vence ?? '9').localeCompare(b.vence ?? '9'))
  const abertas = visiveis.map((c) => ({ c, f: situacao[c.id].aberta }))
  const curta = (d?: string) => (d ? dataBR(d).slice(0, 5) : '—')

  return (
    <>
      <Topo sub="Cartões de crédito · fatura do mês">
        <button className="btn" onClick={() => irPara('ajustes')}><Icone n="ajustes" s={18} /> Configurar cartões</button>
      </Topo>
      <div className="tiles">
        {estado.cartoes.map((c) => {
          const st = situacao[c.id]
          // Mês atual: situação de hoje (fechada a pagar + aberta). Outro mês: a fatura daquele mês.
          const outroMes = mes !== mesDe(hojeISO())
          const fm = faturaDoCartao(estado, c.id, mes)
          const usado = limiteUsado(estado, c.id, hoje)
          const pct = c.limite ? Math.min(100, (usado / c.limite) * 100) : 0
          return (
            <button key={c.id} className={`tile${sel === c.id ? ' on' : ''}`} style={{ background: c.cor }} onClick={() => setSel(sel === c.id ? '' : c.id)} aria-pressed={sel === c.id} title={sel === c.id ? 'Mostrar todos os cartões' : `Mostrar só ${c.nome}`}>
              <span className="linha" style={{ width: '100%' }}><span className="forte">{c.nome}</span><Icone n="card" s={22} /></span>
              <span>
                {outroMes ? <>
                  <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>Fatura de {nomeMes(mes).toLowerCase()} · {NOME_SITUACAO[fm.situacao]}</span>
                  <span className="v" style={{ display: 'block' }}>{fmt(fm.valor)}</span>
                  <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{fm.fecha ? `Fecha ${curta(fm.fecha)} · ` : ''}Vence {curta(fm.vence)}</span>
                </> : <>
                {st.fechadas.map((f) => <span key={f.mesRef} className="tile-fechada">Fechada · {f.vence && f.vence < hojeISO() ? 'venceu' : 'vence'} {curta(f.vence)}: <strong>{fmt(f.valor)}</strong></span>)}
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{st.semFechamento ? `Fatura de ${nomeMes(st.aberta.mesRef).toLowerCase()}` : 'Fatura aberta'}</span>
                <span className="v" style={{ display: 'block' }}>{fmt(st.aberta.valor)}</span>
                <span style={{ display: 'block', fontSize: 12, opacity: 0.85 }}>{st.semFechamento ? `Vence ${curta(st.aberta.vence)} · sem dia de fechamento` : `Fecha ${curta(st.aberta.fecha)} · Vence ${curta(st.aberta.vence)}`}</span>
                </>}
              </span>
              {c.limite ? (
                <span className="limite">
                  <span className="limite-barra"><span style={{ width: `${pct}%` }} /></span>
                  <span className="linha" style={{ fontSize: 12 }}><span>Usado {fmt(usado)}</span><span className="forte">Disponível {fmt(Math.max(0, c.limite - usado))}</span></span>
                </span>
              ) : <span style={{ fontSize: 12, opacity: 0.85 }}>Limite não cadastrado</span>}
            </button>
          )
        })}
      </div>
      {estado.cartoes.length > 1 && (
        <div className="cartoes-filtro" role="group" aria-label="Filtrar por cartão">
          <span className="sub">Mostrando:</span>
          <button className={`pill${!cartao ? ' on' : ''}`} onClick={() => setSel('')} aria-pressed={!cartao}>Todos os cartões</button>
          {estado.cartoes.map((c) => <button key={c.id} className={`pill${sel === c.id ? ' on' : ''}`} onClick={() => setSel(sel === c.id ? '' : c.id)} aria-pressed={sel === c.id}><span className="bola" style={{ background: c.cor }} />{c.nome}</button>)}
        </div>
      )}
      {(faturas.length > 0 || abertas.some((x) => x.f.valor > 0)) && (
        <section className="card">
          <div className="card-head"><h2>Faturas para pagar</h2><span className="sub">Já fecharam · pagar a fatura não soma de novo nas despesas</span></div>
          {faturas.map((x) => {
            const k = estado.cartoes.find((c) => c.id === x.conta.cartaoId)
            return (
              <div className="linha conta-linha" key={x.chave}>
                <div><div className="forte"><span className="cartao-nome"><span className="bola" style={{ background: k?.cor }} />{k?.nome}</span> · fatura de {nomeMes(x.mesRef).toLowerCase()}</div>
                  <div className={`sub${!x.pago && x.vence && x.vence < hojeISO() ? ' amarelo' : ''}`}>{x.vence ? `${!x.pago && x.vence < hojeISO() ? 'Venceu' : 'Vence'} ${dataBR(x.vence)}` : 'Sem vencimento: defina no cartão'}{''}</div></div>
                <span className="conta-dir"><span className="forte">{fmt(x.valor)}</span>
                  {x.pago ? <span className="verde forte"><Icone n="check" s={14} w={2.8} /> Paga</span>
                    : <button className="btn peq" onClick={() => { atualizar((s) => pagarConta(s, x)); toast(`Fatura do ${k?.nome} paga`) }}><Icone n="check" s={14} w={2.8} /> Paguei</button>}</span>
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
              <div className="card-head"><h2>Parcelamentos ativos</h2></div>
              {parcelamentos.length === 0 && <p className="vazio">Nenhuma compra parcelada em andamento.</p>}
              {parcelamentos.map((p) => (
                <div key={p.l.id} className="item-mini">
                  <div className="linha"><span className="forte">{p.l.descricao}{varios && <span className="sub"> · {nomeCartao[p.l.cartaoId ?? '']}</span>}</span><span className="tag">{Math.max(1, p.atual)}/{p.n}</span></div>
                  <div className="linha sub"><span>{p.n}x de {fmt(p.valorParcela)} · total {fmt(p.l.valor)}</span><span>até {nomeMes(p.ultimoMes)}</span></div>
                  <div className="barra"><div className="yel" style={{ width: `${(Math.max(0, p.atual - 1) / p.n) * 100}%` }} /></div>
                </div>
              ))}
            </section>
            <section className="card">
              <div className="card-head"><h2>Recorrentes no cartão</h2><button className="link" onClick={() => irPara('ajustes')}>Gerenciar</button></div>
              {recorrentes.length === 0 && <p className="vazio">Nenhuma assinatura ou compra fixa cadastrada. Cadastre em Ajustes → Cartões.</p>}
              {recorrentes.map((r) => (
                <div className="linha" key={r.id}><div><div className="forte">{r.descricao}</div><div className="sub">{cats[r.categoriaId] ?? ''}{varios ? ` · ${nomeCartao[r.cartaoId ?? ''] ?? ''}` : ''} · desde {nomeMes(r.inicio)}</div></div><span className="forte">{fmt(r.valor)}/mês</span></div>
              ))}
            </section>
          </div>
          <section className="card col-2">
            <div className="card-head"><h2>{varios ? 'Faturas' : 'Fatura'} de {nomeMes(mes)} · {fmt(soma(itens))}</h2><button className="link" onClick={() => abrirModal('gasto')}>+ Nova compra</button></div>
            <div className="situacao-faturas">{visiveis.map((c) => { const f = faturaDoCartao(estado, c.id, mes); return f.valor > 0 ? <span key={c.id} className={`tag-fatura ${f.situacao.replace(' ', '-')}`}>{varios ? `${c.nome}: ` : ''}{NOME_SITUACAO[f.situacao]}{f.vence && !f.paga ? ` · vence ${curta(f.vence)}` : ''}</span> : null })}</div>
            <div className="tabela-wrap">
              <table style={{ minWidth: varios ? 640 : 520 }}>
                <thead><tr><th>Data</th><th>Onde</th>{varios && <th>Cartão</th>}<th>Categoria</th><th>Nota</th><th className="direita">Valor</th><th><span className="sr">Ações</span></th></tr></thead>
                <tbody>
                  {itens.length === 0 && <tr><td colSpan={varios ? 7 : 6} className="vazio">Nenhuma compra nesta fatura ainda.</td></tr>}
                  {itens.map((x) => (
                    <tr key={x.chave}>
                      <td>{x.origem === 'recorrente' ? 'Todo mês' : dataBR(x.data)}</td>
                      <td className="forte">{x.descricao}{x.parcelas && x.parcelas > 1 && <span className="tag" style={{ marginLeft: 8 }}>{x.parcela}/{x.parcelas}</span>}{x.origem === 'recorrente' && <span className="tag" style={{ marginLeft: 8 }}>recorrente</span>}</td>
                      {varios && <td><span className="cartao-nome"><span className="bola" style={{ background: corCartao[x.cartaoId ?? ''] }} />{nomeCartao[x.cartaoId ?? '']}</span></td>}
                      <td className="muted">{cats[x.categoriaId]}</td>
                      <td>{x.fotoId ? <button className="icone-btn mini" aria-label="Ver foto da nota" onClick={() => setFoto(x.fotoId!)}><Icone n="receipt" s={18} cor="var(--yel)" /></button> : <span className="muted">—</span>}</td>
                      <td className="direita forte">{fmt(x.valor)}</td>
                      <td className="direita">{x.lancamentoId ? <button className="icone-btn mini" aria-label={`Editar ${x.descricao}`} onClick={() => abrirModal(`gasto:${x.lancamentoId}`)}><Icone n="editar" s={16} /></button> : <button className="icone-btn mini" aria-label={`Editar recorrente ${x.descricao} em Ajustes`} onClick={() => irPara('ajustes')}><Icone n="editar" s={16} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
      {foto && <VerFoto fotoId={foto} onFechar={() => setFoto(null)} />}
    </>
  )
}
