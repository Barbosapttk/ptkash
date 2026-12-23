import { cicloAtual, useStore, type Pagina } from '../store'
import { Icone } from './ui'
import { pedirPasseio } from './Passeio'

/**
 * Guia de primeiros passos (1.2, em teste), no topo do Início: uma lista que se marca sozinha conforme a pessoa usa o app.
 * Ordem combinada com o Patrick: primeiro as contas fixas, e só depois o orçamento. Some quando tudo estiver feito
 * ou quando a pessoa escolhe "Esconder o guia".
 */
export function PrimeirosPassos() {
  const { estado, irPara, abrirModal, atualizar } = useStore()
  if (estado.avisos?.guiaOculto) return null
  const ciclo = cicloAtual(estado)
  const fixas = estado.contas.some((c) => c.tipo === 'despesa')
  const gastos = estado.lancamentos.filter((l) => !l.anterior && !l.contaId).length
  const passos: { id: string; titulo: string; texto: string; feito: boolean; bloqueado?: string; acao: string; ir: () => void }[] = [
    { id: 'fixas', titulo: 'Cadastre seus cartões e contas fixas', texto: 'Aluguel, internet, plano de saúde… tudo o que você já sabe que vai pagar todo mês.', feito: fixas,
      acao: 'Cadastrar contas fixas', ir: () => irPara('contas') },
    { id: 'gastos', titulo: 'Lance os gastos da primeira semana', texto: 'Cada compra no cartão, Pix ou dinheiro. Dá para tirar foto do comprovante.', feito: gastos >= 5,
      acao: 'Lançar um gasto', ir: () => abrirModal('gasto') },
    { id: 'plano', titulo: 'Planeje o ciclo', texto: 'Quanto deve entrar, o que vai sair e quanto deve sobrar até o próximo salário.', feito: Object.values(estado.planejamentos).some((p) => p.revisadoEm),
      acao: 'Planejar o ciclo', ir: () => abrirModal(`planejar:${ciclo}`) },
    { id: 'orcamento', titulo: 'Monte o seu orçamento', texto: 'Liste o que pretende gastar com a sobra: o mercado, a vacina do pet, um presente.', feito: Object.values(estado.planejamentos).some((p) => (p.orcamento?.itens?.length ?? 0) > 0),
      bloqueado: fixas ? undefined : 'Depois das contas fixas', acao: 'Abrir o orçamento', ir: () => irPara('orcamentos') },
    { id: 'meta', titulo: 'Crie a sua primeira meta', texto: 'Uma viagem, a reserva de emergência, quitar uma dívida.', feito: estado.desejos.length > 0,
      acao: 'Criar meta', ir: () => irPara('metas' as Pagina) },
    { id: 'vida', titulo: 'Conheça o grupo Vida', texto: 'Tarefas, rotinas da casa e do carro, hábitos e documentos com validade.', feito: estado.planos.length > 0,
      acao: 'Criar uma tarefa', ir: () => irPara('tarefas' as Pagina) },
  ]
  const feitos = passos.filter((p) => p.feito).length
  if (feitos === passos.length) return null
  const proximo = passos.find((p) => !p.feito && !p.bloqueado)
  const esconder = () => atualizar((s) => ({ ...s, avisos: { ...s.avisos, guiaOculto: true } }))
  return (
    <section className="card guia">
      <div className="card-head">
        <div><h2>Primeiros passos</h2><span className="sub">{feitos} de {passos.length} feitos</span></div>
        <span className="guia-links"><button className="link" onClick={pedirPasseio}>Fazer o passeio pelo app</button><button className="link" onClick={esconder}>Esconder o guia</button></span>
      </div>
      <div className="barra"><div className="yel" style={{ width: `${(feitos / passos.length) * 100}%` }} /></div>
      <ol className="guia-lista">
        {passos.map((p, i) => (
          <li key={p.id} className={`${p.feito ? 'feito' : ''}${p === proximo ? ' proximo' : ''}${p.bloqueado ? ' bloqueado' : ''}`}>
            <span className="guia-num" aria-hidden="true">{p.feito ? <Icone n="check" s={14} w={3} /> : i + 1}</span>
            <span className="guia-txt"><span className="forte">{p.titulo}</span><span className="sub">{p.bloqueado ?? p.texto}</span></span>
            {!p.feito && !p.bloqueado && <button className={`btn peq${p === proximo ? ' red' : ''}`} onClick={p.ir}>{p.acao}</button>}
            {p.feito && <span className="sr">feito</span>}
          </li>
        ))}
      </ol>
    </section>
  )
}
