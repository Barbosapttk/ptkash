import { useState } from 'react'
import { useStore } from '../store'
import { Janela } from './ui'
import logo from '../assets/logo.webp'

/**
 * Notas de atualização ("Novidades"). A cada publicação, acrescente uma entrada no INÍCIO da lista
 * (id novo, data e o que mudou em cada aba). Quem já usava o app vê a janela uma vez por atualização;
 * quem acabou de criar a conta não vê (o primeiro acesso marca a última como vista).
 */
export interface Novidade {
  id: string; data: string; titulo: string; abas: { aba: string; texto?: string }[]
  /** Versão nova (ex.: "1.1"): a janela vira um quadro especial com as listas do que mudou. */
  versao?: string; chamada?: string
  listas?: { titulo: string; itens: string[] }[]
}
export const NOVIDADES: Novidade[] = [
  {
    id: '2026-12-16b', data: '16/12/2026', versao: '1.1', titulo: 'PTKash 1.1',
    chamada: 'Visual renovado em todas as telas e novas funções. Tudo mais organizado, do painel ao Resumo do ano.',
    abas: [],
    listas: [
      {
        titulo: 'Novo visual',
        itens: [
          'Painel com "De onde veio o dinheiro" e "Para onde foi o dinheiro" lado a lado, do mesmo tamanho, com a porcentagem ao passar o mouse.',
          'Lançamentos separados por dia, com o total que entrou e saiu em cada um, e o resumo do mês no topo: entradas, saídas e resultado.',
          'Cada lançamento com a cor do seu grupo e um ✓ verde ao lado do valor quando há comprovante anexado.',
          'A pagar com o aviso no topo, o gráfico de gastos por grupo e categoria ao lado das "Contas do mês" e o cadastro de conta embaixo.',
          'A receber com "De onde veio o dinheiro" logo abaixo dos números do ciclo e a tabela "Entradas do ciclo".',
          'Pendências com "Eu devo" e "Me devem" lado a lado, e um só botão "Registrar pendência" para os dois casos.',
          'Investimentos com o cadastro à esquerda e as aplicações à direita, no mesmo padrão de Cartões.',
          'Resumo do ano com "Para onde foi" e "De onde veio o dinheiro" no mesmo formato, os maiores gastos do ano e o gasto por categoria.',
          'Ajustes com as categorias recolhidas por grupo, com opção de expandir todos.',
          'Menu lateral mais largo, com o logo maior e os botões Gasto e Entrada em destaque.',
        ],
      },
      {
        titulo: 'Funções e correções',
        itens: [
          'Lançamentos do mesmo dia aparecem na ordem em que foram feitos.',
          'Nova entrada usa a data de hoje, e não mais o dia previsto do tipo de entrada.',
          '"Nota" agora se chama "comprovante".',
          'Google Agenda conecta no app instalado, sem pop-up bloqueado.',
          'Sobra prevista desconta a fatura paga no ciclo, mesmo quando ela venceu antes de você começar a usar o app.',
          'Aporte feito no mesmo dia do cadastro do investimento não aparece mais como perda no rendimento.',
        ],
      },
    ],
  },
  {
    id: '2026-12-16', data: '16/12/2026', titulo: 'Google Agenda no app instalado',
    abas: [
      { aba: 'Google Agenda', texto: 'no app instalado, a conexão abre a página do Google na própria janela e volta sozinha, sem pop-up bloqueado' },
    ],
  },
  {
    id: '2026-12-15d', data: '15/12/2026', titulo: 'Correção na Sobra prevista',
    abas: [
      { aba: 'Visão geral', texto: 'a Sobra prevista desconta a fatura paga no ciclo mesmo quando ela venceu antes de você começar a usar o app' },
    ],
  },
  {
    id: '2026-12-15c', data: '15/12/2026', titulo: 'Correção nos investimentos',
    abas: [
      { aba: 'Investimentos', texto: 'aporte feito no mesmo dia em que o investimento foi cadastrado não aparece mais como perda no rendimento' },
    ],
  },
  {
    id: '2026-12-15b', data: '15/12/2026', titulo: 'Painel novo, central de avisos e melhorias nas finanças',
    abas: [
      { aba: 'Visão geral', texto: 'painel novo: Saldo atual, Sobra prevista até o fim do ciclo (clique para ver a conta), gasto do mês, a pagar e "Hoje e amanhã"' },
      { aba: 'Avisos', texto: 'o sino no menu junta tudo o que pede atenção e pode avisar no computador' },
      { aba: 'Cartões', texto: 'no mês atual, a fatura aberta com as compras de hoje; a fechada fica numa linha; dá para ajustar o valor de uma parcela' },
      { aba: 'Assinaturas', texto: 'com o dia da cobrança: entram na fatura certa e só usam o limite depois de cobradas' },
      { aba: 'Lançamentos', texto: 'entradas e saídas juntas, em ordem de data' },
      { aba: 'A receber', texto: 'acertos de quem te devia aparecem como recebidos' },
      { aba: 'Investimentos', texto: 'CDI e IPCA vêm sozinhos do Banco Central; dá para começar um investimento do zero' },
      { aba: 'Planejamento do ciclo', texto: 'o que já entrou ou foi pago vem confirmado; os aportes planejados entram na previsão' },
      { aba: 'Ajustes', texto: 'entradas com valor previsto são de todo mês; sem valor, o valor muda; os atalhos abrem a aba certa' },
    ],
  },
  {
    id: '2026-12-15', data: '15/12/2026', titulo: 'Correções no Saldo atual e na virada do dia',
    abas: [{ aba: 'Visão geral', texto: 'o Saldo atual não depende mais do relógio do computador, e o app atualiza sozinho quando o dia vira com ele aberto' }],
  },
  {
    id: '2026-12-14c', data: '14/12/2026', titulo: 'Contas sem valor fixo',
    abas: [{ aba: 'Contas a pagar', texto: 'conta fixa pode ser cadastrada sem valor (luz, água); o valor de cada mês você informa depois' }, { aba: 'Conferência da semana' }, { aba: 'Planejamento do ciclo' }],
  },
  {
    id: '2026-12-14b', data: '14/12/2026', titulo: 'Correção no Saldo atual',
    abas: [{ aba: 'Visão geral', texto: 'o Saldo atual agora desconta na hora o que você paga, mesmo no dia em que informou o saldo' }],
  },
  {
    id: '2026-12-14', data: '14/12/2026', titulo: 'Melhorias em várias partes do app',
    abas: [{ aba: 'Visão geral' }, { aba: 'Cartões' }, { aba: 'A receber' }, { aba: 'Planejamento do ciclo' }, { aba: 'Resumo do ano' }],
  },
]

const CHAVE = 'ptkash:novidades'
const lerVista = () => { try { return localStorage.getItem(CHAVE) ?? '' } catch { return '' } }
/** Marca a atualização mais recente como vista (usado ao terminar o primeiro acesso). */
export function marcarNovidadesVistas() { try { localStorage.setItem(CHAVE, NOVIDADES[0]?.id ?? '') } catch { /* sem armazenamento */ } }

/** Janela "Novidades": aparece uma vez quando há uma atualização que esta pessoa ainda não viu. */
export function Novidades() {
  const { pronto } = useStore()
  const [vista, setVista] = useState(lerVista)
  const nova = NOVIDADES[0]
  if (!pronto || !nova || vista >= nova.id) return null
  // Mostra também as atualizações anteriores que a pessoa perdeu (no máximo 3)
  const lista = NOVIDADES.filter((n) => n.id > vista).slice(0, 3)
  function fechar() { marcarNovidadesVistas(); setVista(nova.id) }
  if (nova.versao) return <JanelaVersao n={nova} onFechar={fechar} />
  return (
    <Janela titulo="Novidades no PTKash" onFechar={fechar} largura={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {lista.map((n) => (
          <div key={n.id} className="novidade">
            <div className="sub">Atualização de {n.data}</div>
            <div className="forte" style={{ margin: '2px 0 8px' }}>{n.titulo}</div>
            <ul className="novidade-lista">
              {n.abas.map((a) => <li key={a.aba}><strong>{a.aba}</strong>{a.texto ? `: ${a.texto}` : ''}</li>)}
            </ul>
          </div>
        ))}
        <button className="btn red" style={{ alignSelf: 'flex-start' }} onClick={fechar}>Entendi</button>
      </div>
    </Janela>
  )
}

/** Quadro especial de versão nova (ex.: 1.1): logo, número da versão e as listas do que mudou. */
export function JanelaVersao({ n, onFechar }: { n: Novidade; onFechar: () => void }) {
  return (
    <Janela titulo={`Novidades: versão ${n.versao}`} onFechar={onFechar} largura={640}>
      <div className="versao">
        <div className="versao-topo">
          <img src={logo} alt="" className="versao-logo" />
          <div>
            <div className="versao-selo">Nova versão · {n.data}</div>
            <div className="versao-titulo">PTKash <span>{n.versao}</span></div>
            {n.chamada && <p className="versao-chamada">{n.chamada}</p>}
          </div>
        </div>
        {n.listas?.map((l) => (
          <div key={l.titulo} className="versao-lista">
            <div className="label">{l.titulo}</div>
            <ul>{l.itens.map((t) => <li key={t}>{t}</li>)}</ul>
          </div>
        ))}
        <button className="btn red" onClick={onFechar}>Explorar a versão {n.versao}</button>
      </div>
    </Janela>
  )
}
