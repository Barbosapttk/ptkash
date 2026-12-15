import { useState } from 'react'
import { somaDiasISO, useStore } from '../store'
import type { Area, Plano, Repeticao } from '../types'
import { NOME_REPETICAO } from '../types'
import { hojeISO, parseValor, uid } from '../util'
import { Icone, confirmar, toast } from './ui'

/** Uma tarefa sugerida de um pacote: título, repetição, em quantos dias a primeira cai e avisos. */
interface Sugestao { titulo: string; repete: Repeticao; emDias: number; avisoDias?: number[]; checklist?: string[]; diaAno?: string } // diaAno 'MM-DD': próxima ocorrência dessa data
export interface Pacote { id: string; nome: string; area: Area; icone: 'card' | 'home' | 'alvo' | 'cresce' | 'flag'; texto: string; itens: Sugestao[] }

/** Rotinas prontas: ativadas com um clique, com datas e valores que a pessoa ajusta. */
export const PACOTES: Pacote[] = [
  { id: 'carro', nome: 'Carro', area: 'carro', icone: 'card', texto: 'Revisão, óleo, pneus, IPVA, licenciamento e seguro', itens: [
    { titulo: 'Revisão do carro', repete: 'semestral', emDias: 30, avisoDias: [7], checklist: ['Agendar na oficina', 'Separar o manual'] },
    { titulo: 'Trocar o óleo', repete: 'semestral', emDias: 45, avisoDias: [7] },
    { titulo: 'Calibrar os pneus', repete: 'quinzenal', emDias: 3 },
    { titulo: 'Pagar o IPVA', repete: 'anual', emDias: 0, diaAno: '01-20', avisoDias: [15] },
    { titulo: 'Licenciamento do carro', repete: 'anual', emDias: 0, diaAno: '03-31', avisoDias: [30] },
    { titulo: 'Renovar o seguro do carro', repete: 'anual', emDias: 180, avisoDias: [30, 7] },
  ] },
  { id: 'casa', nome: 'Casa', area: 'casa', icone: 'home', texto: 'Filtro, ar-condicionado, dedetização e caixa d’água', itens: [
    { titulo: 'Trocar o filtro de água', repete: 'semestral', emDias: 30 },
    { titulo: 'Limpar o ar-condicionado', repete: 'trimestral', emDias: 20 },
    { titulo: 'Dedetização', repete: 'semestral', emDias: 60 },
    { titulo: 'Limpar a caixa d’água', repete: 'semestral', emDias: 90 },
    { titulo: 'Conferir a validade do gás', repete: 'anual', emDias: 120 },
  ] },
  { id: 'saude', nome: 'Saúde', area: 'saude', icone: 'alvo', texto: 'Dentista, check-up, exames e receitas', itens: [
    { titulo: 'Dentista', repete: 'semestral', emDias: 30, avisoDias: [7] },
    { titulo: 'Check-up anual', repete: 'anual', emDias: 60, avisoDias: [15], checklist: ['Marcar consulta', 'Fazer os exames', 'Levar os resultados'] },
    { titulo: 'Renovar as receitas', repete: 'semestral', emDias: 90, avisoDias: [7] },
  ] },
  { id: 'financas', nome: 'Finanças', area: 'financas', icone: 'cresce', texto: 'Imposto de Renda, assinaturas, seguros e CPF', itens: [
    { titulo: 'Declarar o Imposto de Renda', repete: 'anual', emDias: 0, diaAno: '04-15', avisoDias: [30, 7], checklist: ['Informe de rendimentos do banco', 'Informe do empregador', 'Recibos de saúde e educação'] },
    { titulo: 'Revisar as assinaturas', repete: 'trimestral', emDias: 15 },
    { titulo: 'Revisar os seguros', repete: 'anual', emDias: 60 },
    { titulo: 'Consultar CPF e score', repete: 'semestral', emDias: 30 },
    { titulo: 'Rever planos de celular e internet', repete: 'anual', emDias: 90 },
  ] },
  { id: 'pet', nome: 'Pet', area: 'pet', icone: 'flag', texto: 'Vacinas, vermífugo, antipulgas e banho', itens: [
    { titulo: 'Vacina do pet', repete: 'anual', emDias: 60, avisoDias: [15] },
    { titulo: 'Vermífugo', repete: 'trimestral', emDias: 15 },
    { titulo: 'Antipulgas', repete: 'mensal', emDias: 7 },
    { titulo: 'Banho e tosa', repete: 'quinzenal', emDias: 5 },
  ] },
]

/** Data da primeira ocorrência de uma sugestão. */
function primeiraData(x: Sugestao, hoje: string) {
  if (!x.diaAno) return somaDiasISO(hoje, x.emDias)
  const ano = Number(hoje.slice(0, 4)), d = `${ano}-${x.diaAno}`
  return d >= hoje ? d : `${ano + 1}-${x.diaAno}`
}

/** Cartões das rotinas prontas, com "Ativar" (escolher itens, datas e valores) e "Desativar". */
export function RotinasProntas() {
  const { estado, atualizar } = useStore()
  const [aberto, setAberto] = useState<string | null>(null)
  const ativas = (id: string) => estado.planos.filter((p) => p.pacote === id && !p.feito)
  async function desativar(pk: Pacote) {
    const n = ativas(pk.id).length
    if (!(await confirmar(`Desativar a rotina ${pk.nome}? As ${n} tarefas pendentes dela saem da lista (as já feitas ficam no histórico).`))) return
    atualizar((s) => ({ ...s, planos: s.planos.filter((p) => !(p.pacote === pk.id && !p.feito)) }))
    toast(`Rotina ${pk.nome} desativada`)
  }
  return (
    <section className="card">
      <div className="card-head"><h2>Rotinas prontas</h2><span className="sub">Ative e ajuste as datas: as tarefas se repetem sozinhas</span></div>
      <div className="pacotes">
        {PACOTES.map((pk) => {
          const n = ativas(pk.id).length
          return (
            <div key={pk.id} className={`pacote${n ? ' ativo' : ''}`}>
              <div className="pacote-topo"><span className="agenda-ic"><Icone n={pk.icone} s={16} /></span><div style={{ minWidth: 0 }}><div className="forte">{pk.nome}</div><div className="sub">{n ? `Ativa · ${n} ${n === 1 ? 'tarefa' : 'tarefas'}` : pk.texto}</div></div></div>
              {n ? <button className="btn peq" onClick={() => desativar(pk)}>Desativar</button>
                : <button className="btn peq" onClick={() => setAberto(aberto === pk.id ? null : pk.id)} aria-expanded={aberto === pk.id}>{aberto === pk.id ? 'Fechar' : 'Ativar'}</button>}
            </div>
          )
        })}
      </div>
      {aberto && <AtivarPacote pk={PACOTES.find((x) => x.id === aberto)!} onFim={() => setAberto(null)} />}
    </section>
  )
}

function AtivarPacote({ pk, onFim }: { pk: Pacote; onFim: () => void }) {
  const { atualizar } = useStore()
  const hoje = hojeISO()
  const [linhas, setLinhas] = useState(pk.itens.map((x) => ({ x, on: true, data: primeiraData(x, hoje), valor: '' })))
  function ativar() {
    const novas: Plano[] = linhas.filter((l) => l.on).map((l) => {
      const v = l.valor.trim() ? parseValor(l.valor) : undefined
      return { id: uid(), titulo: l.x.titulo, prazo: 'data', data: l.data, criadoEm: hoje, feito: false, repete: l.x.repete, area: pk.area, pacote: pk.id,
        avisoDias: l.x.avisoDias, valor: v && v > 0 ? v : undefined, checklist: l.x.checklist?.map((texto) => ({ id: uid(), texto, feito: false })) }
    })
    if (!novas.length) return
    atualizar((s) => ({ ...s, planos: [...s.planos, ...novas] }))
    toast(`Rotina ${pk.nome} ativada: ${novas.length} tarefas`)
    onFim()
  }
  return (
    <div className="ativar-pacote">
      <div className="sub-titulo">Rotina {pk.nome}: escolha o que entra e a primeira data</div>
      {linhas.map((l, i) => (
        <div className="ativar-linha" key={l.x.titulo}>
          <label className="check-item"><input type="checkbox" checked={l.on} onChange={() => setLinhas(linhas.map((y, j) => (j === i ? { ...y, on: !y.on } : y)))} />
            <span><span className="forte">{l.x.titulo}</span><span className="sub" style={{ display: 'block' }}>{NOME_REPETICAO[l.x.repete]}{l.x.avisoDias ? ` · avisa ${l.x.avisoDias.join(' e ')} dias antes` : ''}</span></span><span /></label>
          <input type="date" className="input mini" aria-label={`Primeira data de ${l.x.titulo}`} value={l.data} onChange={(e) => setLinhas(linhas.map((y, j) => (j === i ? { ...y, data: e.target.value } : y)))} disabled={!l.on} />
          <input className="input mini" inputMode="decimal" placeholder="Valor (opcional)" aria-label={`Valor de ${l.x.titulo}`} value={l.valor} onChange={(e) => setLinhas(linhas.map((y, j) => (j === i ? { ...y, valor: e.target.value } : y)))} disabled={!l.on} />
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn red" onClick={ativar}>Ativar {linhas.filter((l) => l.on).length} tarefas</button>
        <button className="btn" onClick={onFim}>Cancelar</button>
      </div>
    </div>
  )
}
