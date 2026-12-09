import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store'
import { fmt, hojeISO, mesDe, parseValor, uid, valorParaCampo } from '../util'
import { Janela, toast } from './ui'

const NOVO = '__novo__'

/** Janela "Nova entrada": dinheiro recebido, ligado a um tipo (Salário, Comissão...). */
export function NovaEntrada({ onFechar, tipoInicial, editarId }: { onFechar: () => void; tipoInicial?: string; editarId?: string }) {
  const { estado, atualizar, mes } = useStore()
  const orig = editarId ? estado.rendas.find((r) => r.id === editarId) : undefined
  const primeiraVez = useRef(true)
  const tipos = [...estado.tiposEntrada].sort((a, b) => Number(b.fixa) - Number(a.fixa))
  const [tipoId, setTipoId] = useState(orig?.tipoId ?? tipoInicial ?? tipos[0]?.id ?? NOVO)
  const [novoNome, setNovoNome] = useState('')
  const [valor, setValor] = useState(orig ? valorParaCampo(orig.valor) : '')
  const [data, setData] = useState(orig?.data ?? (mesDe(hojeISO()) === mes ? hojeISO() : `${mes}-01`))
  const [obs, setObs] = useState(orig && orig.descricao !== estado.tiposEntrada.find((t) => t.id === orig.tipoId)?.nome ? orig.descricao : '')
  const [erro, setErro] = useState('')
  const valorRef = useRef<HTMLInputElement>(null)
  const tipo = estado.tiposEntrada.find((t) => t.id === tipoId)

  // Valor previsto do tipo já vem preenchido.
  useEffect(() => {
    // Ao editar, mantém o que já estava preenchido na primeira abertura.
    if (orig && primeiraVez.current) { primeiraVez.current = false; valorRef.current?.focus(); return }
    setValor(tipo?.valorPrevisto ? valorParaCampo(tipo.valorPrevisto) : '')
    if (tipo?.dia && /^\d{4}-\d{2}/.test(data)) setData(`${data.slice(0, 7)}-${String(Math.min(tipo.dia, 28)).padStart(2, '0')}`)
    valorRef.current?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoId])

  function salvar(e: React.FormEvent) {
    e.preventDefault()
    const v = parseValor(valor)
    if (!(v > 0)) { setErro('Digite um valor maior que zero.'); valorRef.current?.focus(); return }
    if (tipoId === NOVO && !novoNome.trim()) { setErro('Dê um nome para o novo tipo de entrada.'); return }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setErro('Escolha a data.'); return }
    setErro('')
    const idTipo = tipoId === NOVO ? uid() : tipoId
    const nome = tipoId === NOVO ? novoNome.trim() : tipo!.nome
    atualizar((s) => ({
      ...s,
      tiposEntrada: tipoId === NOVO ? [...s.tiposEntrada, { id: idTipo, nome, fixa: false }] : s.tiposEntrada,
      rendas: orig
        ? s.rendas.map((r) => (r.id === orig.id ? { ...r, data, valor: v, descricao: obs.trim() || nome, tipoId: idTipo } : r))
        : [...s.rendas, { id: uid(), data, valor: v, descricao: obs.trim() || nome, tipoId: idTipo }],
    }))
    toast(orig ? 'Entrada atualizada' : `${nome}: ${fmt(v)} recebido`)
    onFechar()
  }

  return (
    <Janela titulo={orig ? 'Editar entrada' : 'Nova entrada'} onFechar={onFechar}>
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="campo">
          <span className="label">Tipo de entrada</span>
          <div className="pills" role="group" aria-label="Tipo de entrada">
            {tipos.map((t) => <button type="button" key={t.id} className={`pill${tipoId === t.id ? ' on' : ''}`} onClick={() => setTipoId(t.id)}>{t.nome}{t.fixa ? ' · fixa' : ''}</button>)}
            <button type="button" className={`pill${tipoId === NOVO ? ' on' : ''}`} onClick={() => setTipoId(NOVO)}>+ Novo tipo</button>
          </div>
          {tipoId === NOVO && <input className="input" aria-label="Nome do novo tipo" placeholder="Ex.: Freela" value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />}
        </div>
        <div className="grid2">
          <div className="campo"><label className="label" htmlFor="e-valor">Valor (R$)</label>
            <input id="e-valor" ref={valorRef} className="input grande" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          <div className="campo"><label className="label" htmlFor="e-data">Data</label>
            <input id="e-data" type="date" className="input" value={data} onChange={(e) => setData(e.target.value)} /></div>
        </div>
        <div className="campo"><label className="label" htmlFor="e-obs">Observação (opcional)</label>
          <input id="e-obs" className="input" placeholder="Ex.: salário de dezembro" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
        {tipo?.fixa && <div className="nota">{tipo.nome} é uma entrada fixa: todo mês ela aparece como prevista até você confirmar o recebimento.</div>}
        {erro && <div className="erro" role="alert">{erro}</div>}
        <button type="submit" className="btn red">{orig ? 'Salvar alterações' : 'Salvar entrada'}</button>
      </form>
    </Janela>
  )
}
