import { useState } from 'react'
import { useStore } from '../store'
import { NOME_AREA, type Area, type Desejo, type Plano } from '../types'
import { dataBR, diasEntre, hojeISO, parseValor, valorParaCampo } from '../util'
import { Icone, confirmar, toast } from '../components/ui'
import { BotaoGoogle } from '../components/GoogleAgenda'
import { MinhaSemana } from '../components/MinhaSemana'
import { PACOTES, RotinasProntas } from '../components/Rotinas'
import { FormTarefa, HabitoItem, TarefaItem, limiteTarefa } from '../components/Tarefas'
import { DistribuirSobra, FormMeta, MetaCard, SugestoesMeta } from '../components/Metas'

/** Abas do grupo Vida (1.2, em teste). Cada parte de Planos tem a sua tela. */
export type AbaVida = 'semana' | 'tarefas' | 'rotinas' | 'habitos' | 'metas' | 'documentos'
const TITULOS: Record<AbaVida, [string, string]> = {
  semana: ['Minha semana', 'Tudo o que vence, entra e precisa ser feito nos próximos 7 dias'],
  tarefas: ['Tarefas', 'O que você precisa fazer, com data ou para este período'],
  rotinas: ['Rotinas', 'Cuidados que se repetem sozinhos: carro, casa, saúde, finanças e pet'],
  habitos: ['Hábitos', 'O que você quer fazer algumas vezes por semana'],
  metas: ['Metas', 'Onde você quer chegar e quanto falta'],
  documentos: ['Documentos', 'Validades com aviso 60, 30 e 7 dias antes'],
}
export const ehDocumento = (p: Plano) => p.area === 'documentos' || !!p.avisoDias?.includes(60)

export function Planos({ aba }: { aba: AbaVida }) {
  const [titulo, sub] = TITULOS[aba]
  return (
    <>
      <header className="topo"><div><div className="sub">Vida · {sub}</div><h1>{titulo}</h1></div><BotaoGoogle /></header>
      {aba === 'semana' && <MinhaSemana />}
      {aba === 'tarefas' && <AbaTarefas />}
      {aba === 'rotinas' && <AbaRotinas />}
      {aba === 'habitos' && <AbaHabitos />}
      {aba === 'metas' && <AbaMetas />}
      {aba === 'documentos' && <AbaDocumentos />}
    </>
  )
}

function BotaoNovo({ aberto, onClick, texto }: { aberto: boolean; onClick: () => void; texto: string }) {
  return <button className={`btn peq${aberto ? '' : ' red'}`} onClick={onClick}>{aberto ? 'Fechar' : <><Icone n="plus" s={14} /> {texto}</>}</button>
}

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const somaDias = (iso: string, n: number) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }

/** Separa as tarefas pendentes por quando vencem: atrasadas, hoje, amanhã, esta semana (até domingo),
 *  próxima semana, o resto do mês, cada mês seguinte e, por fim, "este ano" sem data. */
export function gruposPorData(pendentes: Plano[], hoje: string): [string, Plano[]][] {
  const amanha = somaDias(hoje, 1)
  const dow = new Date(hoje + 'T12:00:00').getDay()
  const fimSemana = somaDias(hoje, (7 - dow) % 7)
  const fimProx = somaDias(fimSemana, 7)
  const fimMes = new Date(+hoje.slice(0, 4), +hoje.slice(5, 7), 0, 12).toISOString().slice(0, 10)
  const diaBR = (iso: string) => `${SEMANA[new Date(iso + 'T12:00:00').getDay()]}, ${dataBR(iso).slice(0, 5)}`
  const ordem = (a: Plano, b: Plano) => `${a.prazo === 'data' ? a.data : '9'}${a.hora ?? ''}`.localeCompare(`${b.prazo === 'data' ? b.data : '9'}${b.hora ?? ''}`)
  const m = new Map<string, Plano[]>()
  const por = (t: string, p: Plano) => { if (!m.has(t)) m.set(t, []); m.get(t)!.push(p) }
  const fixos = ['Atrasadas', `Hoje · ${diaBR(hoje)}`, `Amanhã · ${diaBR(amanha)}`, 'Esta semana', 'Próxima semana', 'Ainda este mês']
  fixos.forEach((t) => m.set(t, []))
  for (const p of pendentes) {
    if (p.prazo !== 'data' || !p.data) {
      const lim = limiteTarefa(p)
      if (lim && lim < hoje) por('Atrasadas', p)
      else if (p.prazo === 'semana') por('Esta semana', p)
      else if (p.prazo === 'mes') por('Ainda este mês', p)
      else por('Este ano, sem data', p)
      continue
    }
    const d = p.data
    if (d < hoje) por('Atrasadas', p)
    else if (d === hoje) por(fixos[1], p)
    else if (d === amanha) por(fixos[2], p)
    else if (d <= fimSemana) por('Esta semana', p)
    else if (d <= fimProx) por('Próxima semana', p)
    else if (d <= fimMes) por('Ainda este mês', p)
    else por(`${MESES[+d.slice(5, 7) - 1]}${d.slice(0, 4) === hoje.slice(0, 4) ? '' : ` de ${d.slice(0, 4)}`}`, p)
  }
  const fim = m.get('Este ano, sem data'); m.delete('Este ano, sem data'); if (fim) m.set('Este ano, sem data', fim)
  return [...m.entries()].map(([t, xs]) => [t, xs.sort(ordem)] as [string, Plano[]])
}

function AbaTarefas() {
  const { estado } = useStore()
  const [filtro, setFiltro] = useState<Area | ''>('')
  const [quem, setQuem] = useState('')
  const [nova, setNova] = useState(false)
  const daArea = (p: Plano) => (!filtro || p.area === filtro) && (!quem || p.pessoa === quem)
  const pessoas = [...new Set(estado.planos.filter((p) => !p.habito).map((p) => p.pessoa).filter((x): x is string => !!x))].sort()
  const pendentes = estado.planos.filter((p) => !p.feito && !p.habito && daArea(p))
  const grupos = gruposPorData(pendentes, hojeISO())
  const feitos = estado.planos.filter((p) => p.feito && !p.habito && daArea(p)).sort((a, b) => (b.data ?? b.criadoEm).localeCompare(a.data ?? a.criadoEm))
  const areasUsadas = (Object.keys(NOME_AREA) as Area[]).filter((a) => estado.planos.some((p) => p.area === a))
  return (
    <section className="card">
      <div className="card-head"><h2>A fazer</h2><BotaoNovo aberto={nova} onClick={() => setNova(!nova)} texto="Nova tarefa" /></div>
      {nova && <FormTarefa onSalvo={() => setNova(false)} />}
      {areasUsadas.length > 0 && <div className="pills" role="group" aria-label="Filtrar por área">
        <button className={`pill${!filtro ? ' on' : ''}`} onClick={() => setFiltro('')}>Todas</button>
        {areasUsadas.map((a) => <button key={a} className={`pill${filtro === a ? ' on' : ''}`} onClick={() => setFiltro(filtro === a ? '' : a)}>{NOME_AREA[a]}</button>)}
      </div>}
      {pessoas.length > 0 && <div className="pills" role="group" aria-label="Filtrar por pessoa">
        <span className="sub" style={{ alignSelf: 'center' }}>Para quem:</span>
        <button className={`pill${!quem ? ' on' : ''}`} onClick={() => setQuem('')}>Todos</button>
        {pessoas.map((x) => <button key={x} className={`pill${quem === x ? ' on' : ''}`} onClick={() => setQuem(quem === x ? '' : x)}>{x}</button>)}
      </div>}
      {pendentes.length === 0 && <p className="vazio">Nada pendente{filtro ? ` em ${NOME_AREA[filtro]}` : ''}{quem ? ` para ${quem}` : ''}.</p>}
      {grupos.filter(([, xs]) => xs.length).map(([t, xs]) => (
        <div key={t} className={`grupo-tarefas${t === 'Atrasadas' ? ' atrasadas' : ''}`}><div className="sub-titulo">{t} <span className="qtd">{xs.length}</span></div>{xs.map((p) => <TarefaItem key={p.id} p={p} />)}</div>
      ))}
      {feitos.length > 0 && (
        <details className="grupo-tarefas">
          <summary className="sub-titulo">Feitas ({feitos.length})</summary>
          {feitos.slice(0, 50).map((p) => <TarefaItem key={p.id} p={p} />)}
        </details>
      )}
    </section>
  )
}

function AbaRotinas() {
  const { estado } = useStore()
  const ativas = PACOTES.map((pk) => [pk, estado.planos.filter((p) => p.pacote === pk.id && !p.feito).sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''))] as const).filter(([, xs]) => xs.length)
  const repetem = estado.planos.filter((p) => !p.feito && !p.pacote && p.repete && !p.habito).sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''))
  return (
    <div className="cols">
      <section className="col-2">
        {ativas.length === 0 && repetem.length === 0 && <section className="card"><p className="vazio">Nenhuma rotina ativa. Ative uma rotina pronta ou crie uma tarefa que se repete.</p></section>}
        {ativas.map(([pk, xs]) => (
          <section key={pk.id} className="card">
            <div className="card-head"><h2>{pk.nome}</h2><span className="sub">{xs.length} {xs.length === 1 ? 'cuidado' : 'cuidados'}</span></div>
            {xs.map((p) => <TarefaItem key={p.id} p={p} />)}
          </section>
        ))}
        {repetem.length > 0 && (
          <section className="card">
            <div className="card-head"><h2>Suas tarefas que se repetem</h2></div>
            {repetem.map((p) => <TarefaItem key={p.id} p={p} />)}
          </section>
        )}
      </section>
      <section className="col-1"><RotinasProntas /></section>
    </div>
  )
}

function AbaHabitos() {
  const { estado } = useStore()
  const [novo, setNovo] = useState(false)
  const habitos = estado.planos.filter((p) => p.habito)
  return (
    <section className="card">
      <div className="card-head"><h2>Hábitos da semana</h2><BotaoNovo aberto={novo} onClick={() => setNovo(!novo)} texto="Novo hábito" /></div>
      {novo && <FormTarefa key="habito" inicial={{ habito: { vezes: 3, registros: [] } }} sugestoes={['Academia', 'Caminhar', 'Ler', 'Beber água', 'Estudar']} onSalvo={() => setNovo(false)} />}
      {habitos.length === 0 && <p className="vazio">Nenhum hábito ainda. Ex.: academia 3 vezes por semana.</p>}
      {habitos.map((p) => <HabitoItem key={p.id} p={p} />)}
    </section>
  )
}

function AbaDocumentos() {
  const { estado } = useStore()
  const [novo, setNovo] = useState(false)
  const hoje = hojeISO()
  const docs = estado.planos.filter((p) => ehDocumento(p) && !p.feito).sort((a, b) => (a.data ?? '9').localeCompare(b.data ?? '9'))
  const vencidos = docs.filter((p) => p.data && p.data < hoje).length
  const em60 = docs.filter((p) => p.data && p.data >= hoje && diasEntre(hoje, p.data) <= 60).length
  return (
    <section className="card">
      <div className="card-head"><h2>Validades</h2><BotaoNovo aberto={novo} onClick={() => setNovo(!novo)} texto="Novo documento" /></div>
      {(vencidos > 0 || em60 > 0) && <p className="sub">{[vencidos ? `${vencidos} vencido${vencidos > 1 ? 's' : ''}` : '', em60 ? `${em60} vence${em60 > 1 ? 'm' : ''} nos próximos 60 dias` : ''].filter(Boolean).join(' · ')}</p>}
      {novo && <FormTarefa key="doc" inicial={{ prazo: 'data', area: 'documentos', avisoDias: [60, 30, 7] }} sugestoes={['Renovar a CNH', 'Passaporte', 'Seguro do carro', 'Garantia', 'RG']} onSalvo={() => setNovo(false)} />}
      {docs.length === 0 && <p className="vazio">Nenhum documento. Cadastre a validade da CNH, do passaporte, de seguros e garantias.</p>}
      {docs.map((p) => <TarefaItem key={p.id} p={p} />)}
      {docs.some((p) => p.data) && <p className="sub" style={{ marginTop: 8 }}>Próximo vencimento: {dataBR(docs.find((p) => p.data && p.data >= hoje)?.data ?? docs[0].data!)}</p>}
    </section>
  )
}

function AbaMetas() {
  const { estado, atualizar, setRascunho, abrirModal } = useStore()
  const [nova, setNova] = useState(false)
  const desejos = [...estado.desejos].sort((a, b) => Number(a.comprado) - Number(b.comprado) || 'amb'.indexOf(a.prioridade[0]) - 'amb'.indexOf(b.prioridade[0]))
  function guardado(id: string, texto: string) {
    const v = texto.trim() === '' ? 0 : parseValor(texto)
    if (!(v >= 0)) return
    atualizar((s) => ({ ...s, desejos: s.desejos.map((d) => (d.id === id ? { ...d, guardado: v } : d)) }))
  }
  function comprei(d: Desejo) {
    // Só fica como comprado quando o gasto for salvo
    setRascunho({ valor: valorParaCampo(d.preco), descricao: d.nome, desejoId: d.id })
    abrirModal('gasto')
    toast('Confira o valor e a forma de pagamento e salve o gasto')
  }
  const remover = async (id: string, nome: string) => {
    if (await confirmar(`Remover "${nome}"?`)) atualizar((s) => ({ ...s, desejos: s.desejos.filter((x) => x.id !== id) }))
  }
  return (
    <div className="cols">
      <section className="col-2">
        <div className="card-head" style={{ padding: 0 }}><h2>Suas metas</h2><BotaoNovo aberto={nova} onClick={() => setNova(!nova)} texto="Nova meta" /></div>
        {nova && <FormMeta onSalva={() => setNova(false)} />}
        {desejos.length === 0 && <p className="vazio">Nenhuma meta ainda.</p>}
        <div className="metas-grade">{desejos.map((d) => <MetaCard key={d.id} d={d} onGuardado={(t) => guardado(d.id, t)} onComprei={() => comprei(d)} onRemover={() => remover(d.id, d.nome)} />)}</div>
      </section>
      <section className="col-1">
        <DistribuirSobra />
        <SugestoesMeta />
      </section>
    </div>
  )
}
