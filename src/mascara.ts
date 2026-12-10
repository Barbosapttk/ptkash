// Campos de valor em reais com a vírgula automática, como em app de banco:
// os números entram da direita para a esquerda (1 → 0,01 · 123 → 1,23 · 123456 → 1.234,56).
// Vale para todo <input inputMode="decimal"> do app, sem precisar mudar cada formulário.
const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!

export function formatarCentavos(texto: string) {
  const digitos = texto.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13)
  if (!digitos) return ''
  const n = Number(digitos) / 100
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

const ehValor = (el: EventTarget | null): el is HTMLInputElement =>
  el instanceof HTMLInputElement && el.inputMode === 'decimal' && !el.dataset.semMascara

export function ativarMascaraDeValor() {
  // Fase de captura: corrige o texto antes do React ler o onChange
  document.addEventListener('input', (e) => {
    if (!ehValor(e.target)) return
    const el = e.target
    const novo = formatarCentavos(el.value)
    if (novo !== el.value) setter.call(el, novo) // setter do protótipo: o React percebe a mudança
    const fim = el.value.length
    el.setSelectionRange(fim, fim)
  }, true)
  // Ao entrar no campo, o cursor vai para o fim (onde os números entram)
  document.addEventListener('focusin', (e) => {
    if (!ehValor(e.target)) return
    const el = e.target
    requestAnimationFrame(() => { try { el.setSelectionRange(el.value.length, el.value.length) } catch { /* campo saiu */ } })
  })
}
