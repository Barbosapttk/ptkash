import { useState } from 'react'
import { useStore } from '../store'
import { NOME_AREA, type Area, type Desejo, type Plano } from '../types'
import { parseValor, valorParaCampo } from '../util'
import { Icone, confirmar, toast } from '../components/ui'
import { BotaoGoogle } from '../components/GoogleAgenda'
import { MinhaSemana } from '../components/MinhaSemana'
import { RotinasProntas } from '../components/Rotinas'
import { FormTarefa, HabitoItem, TarefaItem } from '../components/Tarefas'
import { DistribuirSobra, FormMeta, MetaCard, SugestoesMeta } from '../components/Metas'


export function Planos() {
  const { estado, atualizar, setRascunho, abrirModal } = useStore()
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

  // ---------- A fazer: tarefas, hábitos e compromissos ----------
  const remover = async (tipo: 'desejos' | 'planos', id: string, nome: string) => {
    if (await confirmar(`Remover "${nome}"?`)) atualizar((s) => ({ ...s, [tipo]: (s[tipo] as { id: string }[]).filter((x) => x.id !== id) }))
  }
  const [filtro, setFiltro] = useState<Area | ''>('')
  const [novaMeta, setNovaMeta] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false)
  const daArea = (p: Plano) => !filtro || p.area === filtro
  const habitos = estado.planos.filter((p) => p.habito && daArea(p))
  const pendentes = estado.planos.filter((p) => !p.feito && !p.habito && daArea(p))
  const grupos: [string, Plano[]][] = [
    ['Com data marcada', pendentes.filter((p) => p.prazo === 'data').sort((a, b) => `${a.data}${a.hora ?? ''}`.localeCompare(`${b.data}${b.hora ?? ''}`))],
    ['Esta semana', pendentes.filter((p) => p.prazo === 'semana')],
    ['Este mês', pendentes.filter((p) => p.prazo === 'mes')],
    ['Este ano', pendentes.filter((p) => p.prazo === 'ano')],
  ]
  const feitos = estado.planos.filter((p) => p.feito && !p.habito && daArea(p)).sort((a, b) => (b.data ?? b.criadoEm).localeCompare(a.data ?? a.criadoEm))
  const areasUsadas = (Object.keys(NOME_AREA) as Area[]).filter((a) => estado.planos.some((p) => p.area === a))

  return (
    <>
      <header className="topo"><div><div className="sub">Rotina, compromissos e metas</div><h1>Planos</h1></div><BotaoGoogle /></header>
      <MinhaSemana />
      <div className="cols">
        <section className="col-2">
          <div className="card-head" style={{ padding: 0 }}><h2>A fazer</h2><button className={`btn peq${novaAberta ? '' : ' red'}`} onClick={() => setNovaAberta(!novaAberta)}>{novaAberta ? 'Fechar' : <><Icone n="plus" s={14} /> Nova tarefa ou hábito</>}</button></div>
          {novaAberta && <FormTarefa onSalvo={() => setNovaAberta(false)} />}
          {areasUsadas.length > 0 && <div className="pills" role="group" aria-label="Filtrar por área">
            <button className={`pill${!filtro ? ' on' : ''}`} onClick={() => setFiltro('')}>Todas</button>
            {areasUsadas.map((a) => <button key={a} className={`pill${filtro === a ? ' on' : ''}`} onClick={() => setFiltro(filtro === a ? '' : a)}>{NOME_AREA[a]}</button>)}
          </div>}
          {habitos.length > 0 && <div className="grupo-tarefas"><div className="sub-titulo">Hábitos da semana</div>{habitos.map((p) => <HabitoItem key={p.id} p={p} />)}</div>}
          {pendentes.length === 0 && habitos.length === 0 && <p className="vazio">Nada pendente{filtro ? ` em ${NOME_AREA[filtro]}` : ''}.</p>}
          {grupos.filter(([, xs]) => xs.length).map(([titulo, xs]) => (
            <div key={titulo} className="grupo-tarefas">
              <div className="sub-titulo">{titulo}</div>
              {xs.map((p) => <TarefaItem key={p.id} p={p} />)}
            </div>
          ))}
          {feitos.length > 0 && (
            <details className="grupo-tarefas">
              <summary className="sub-titulo">Feitos ({feitos.length})</summary>
              {feitos.slice(0, 50).map((p) => <TarefaItem key={p.id} p={p} />)}
            </details>
          )}
          <RotinasProntas />
        </section>
        <section className="col-1">
          <div className="card-head" style={{ padding: 0 }}><h2>Metas</h2><button className={`btn peq${novaMeta ? '' : ' red'}`} onClick={() => setNovaMeta(!novaMeta)}>{novaMeta ? 'Fechar' : <><Icone n="plus" s={14} /> Nova meta</>}</button></div>
          <DistribuirSobra />
          <SugestoesMeta />
          {novaMeta ? <FormMeta onSalva={() => setNovaMeta(false)} /> : null}
          {desejos.length === 0 && <p className="vazio">Nenhuma meta ainda.</p>}
          {desejos.map((d) => <MetaCard key={d.id} d={d} onGuardado={(t) => guardado(d.id, t)} onComprei={() => comprei(d)} onRemover={() => remover('desejos', d.id, d.nome)} />)}
        </section>
      </div>
    </>
  )
}
