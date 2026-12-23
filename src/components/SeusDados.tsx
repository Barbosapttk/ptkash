import { Janela } from './ui'

/*
 * "Seus dados e privacidade" (1.2, em teste): explica, sem exagero, onde os dados ficam e quem pode ver.
 * Tem que dizer a verdade: dados na nuvem (Supabase, São Paulo), cada conta separada (RLS), o responsável pelo sistema
 * tem acesso técnico mas não usa nem compartilha. Se um dia houver criptografia de ponta a ponta, mudar o texto.
 */

/** Resumo curto (tela de criar conta e Ajustes → Conta). */
export function ResumoDados({ onSaberMais }: { onSaberMais: () => void }) {
  return (
    <p className="sub resumo-dados">
      Seus dados ficam na sua conta, guardados na nuvem em servidores no Brasil. Só você vê o que cadastra, e o PTKash não se conecta ao seu banco nem mexe no seu dinheiro.{' '}
      <button type="button" className="link" onClick={onSaberMais}>Como seus dados são guardados</button>
    </p>
  )
}

const BLOCOS: { titulo: string; itens: string[] }[] = [
  { titulo: 'Onde ficam', itens: [
    'Tudo o que você cadastra (lançamentos, cartões, contas, metas, tarefas e as fotos dos comprovantes) fica guardado na sua conta, num banco de dados na nuvem (Supabase), em servidores no Brasil.',
    'Por isso você entra em outro computador ou no celular e encontra tudo. Trocar ou formatar o computador não apaga nada.',
  ] },
  { titulo: 'Quem vê', itens: [
    'Só você. Cada conta é separada: outras pessoas que usam o PTKash não enxergam nada seu, e quem não entrou na conta não acessa nada.',
    'A conexão entre o app e o banco de dados é protegida (HTTPS).',
    'Por cuidar do sistema, o responsável pelo PTKash tem acesso técnico ao banco de dados, como em qualquer serviço online. Ele não olha, não usa e não compartilha seus dados com ninguém, e o app não tem propaganda.',
  ] },
  { titulo: 'O que o PTKash não faz', itens: [
    'Não se conecta ao seu banco, não movimenta dinheiro e nunca pede senha de banco ou número de cartão. Tudo o que aparece aqui é você quem informa.',
    'A leitura da foto do comprovante é feita no seu próprio computador; a foto fica guardada na sua conta.',
    'O Google Agenda só recebe lembretes se você conectar, e só numa agenda própria do PTKash.',
  ] },
  { titulo: 'Para não perder seus dados', itens: [
    'Guarde bem a sua senha. Se esquecer, fale com o responsável pelo app para criar uma nova: seus dados continuam lá.',
    'No computador, ligue o backup automático em Ajustes → Dados: o PTKash guarda uma cópia por dia numa pasta que você escolher. No celular, baixe um backup de vez em quando. É uma cópia extra só sua (as fotos dos comprovantes não vão nela).',
    'Para apagar tudo, use "Começar do zero" em Ajustes → Dados. Para apagar a conta inteira, peça ao responsável pelo app.',
  ] },
]

export function SeusDados({ onFechar }: { onFechar: () => void }) {
  return (
    <Janela titulo="Seus dados e privacidade" onFechar={onFechar} largura={560}>
      <div className="seus-dados">
        {BLOCOS.map((b) => (
          <section key={b.titulo}>
            <h3>{b.titulo}</h3>
            <ul>{b.itens.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        ))}
        <button className="btn" style={{ alignSelf: 'flex-start' }} onClick={onFechar}>Entendi</button>
      </div>
    </Janela>
  )
}
