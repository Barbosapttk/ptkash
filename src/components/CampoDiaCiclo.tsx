import { nomeCiclo, cicloAtual, useStore } from '../store'

/** Dia em que começa o ciclo financeiro (normalmente o dia do salário). */
export function CampoDiaCiclo() {
  const { estado, atualizar } = useStore()
  return (
    <div className="campo" style={{ gap: 8 }}>
      <h2 style={{ margin: 0 }}>Ciclo financeiro</h2>
      <label className="label" htmlFor="dia-ciclo">Começa no dia</label>
      <select id="dia-ciclo" className="input" style={{ maxWidth: 220 }} value={estado.diaCiclo ?? ''} onChange={(e) => atualizar((s) => ({ ...s, diaCiclo: e.target.value ? Number(e.target.value) : undefined }))}>
        <option value="">1 (mês do calendário)</option>
        {Array.from({ length: 30 }, (_, i) => i + 2).map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      <p className="sub" style={{ margin: 0, lineHeight: 1.45 }}>
        Use o dia em que você recebe o salário: é quando dá para planejar o mês. O planejamento e as entradas previstas seguem esse ciclo; os gráficos continuam no mês do calendário.
        {estado.diaCiclo ? <> Ciclo atual: <strong>{nomeCiclo(estado, cicloAtual(estado))}</strong>.</> : null}
      </p>
    </div>
  )
}
