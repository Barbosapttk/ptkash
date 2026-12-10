import { useEffect, useState } from 'react'

// Seletor de visual (fase de testes): troca o estilo do app inteiro para comparar as três direções.
export type Visual = 'atual' | 'bento' | 'vidro' | 'editorial'
const OPCOES: [Visual, string][] = [['atual', 'Atual'], ['bento', 'Bento'], ['vidro', 'Vidro'], ['editorial', 'Editorial']]
const CHAVE = 'ptkash:visual'

function lerSalvo(): Visual {
  try { const v = localStorage.getItem(CHAVE) as Visual | null; return v && OPCOES.some(([id]) => id === v) ? v : 'atual' } catch { return 'atual' }
}

export function useVisual() {
  const [visual, setVisual] = useState<Visual>(lerSalvo)
  useEffect(() => {
    document.documentElement.dataset.visual = visual
    try { localStorage.setItem(CHAVE, visual) } catch { /* sem armazenamento */ }
  }, [visual])
  return [visual, setVisual] as const
}

export function SeletorVisual({ visual, onMudar }: { visual: Visual; onMudar: (v: Visual) => void }) {
  return (
    <div className="seletor-visual" role="group" aria-label="Visual do app (teste)">
      <span>Visual</span>
      {OPCOES.map(([id, nome]) => <button key={id} className={visual === id ? 'on' : ''} aria-pressed={visual === id} onClick={() => onMudar(id)}>{nome}</button>)}
    </div>
  )
}
