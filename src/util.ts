const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const fmt = (n: number) => brl.format(n)
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

/** Aceita "200", "200,50", "1.200,50", "1.000", "R$ 1.200,50" ou "1200.50". */
export function parseValor(s: string): number {
  let t = s.replace(/R\$|\s/g, '')
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '') // "1.000" = mil, como se escreve no Brasil
  if (t === '') return NaN
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN
}
/** Valor para preencher um campo: 1234.5 → "1.234,50" (mesmo formato da vírgula automática). */
export const valorParaCampo = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const mesDe = (data: string) => data.slice(0, 7)
const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export function nomeMes(mes: string) {
  const [a, m] = mes.split('-').map(Number)
  return `${NOMES[m - 1]} ${a}`
}
export function somaMes(mes: string, delta: number) {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(a, m - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function hojeISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dataBR = (iso: string) => iso.split('-').reverse().join('/')

/** Mês da fatura em que uma compra no cartão cai. Sem dia de fechamento, é o mês da compra. */
export function mesFatura(data: string, diaFechamento?: number) {
  const mes = mesDe(data)
  if (!diaFechamento) return mes
  return Number(data.slice(8, 10)) > diaFechamento ? somaMes(mes, 1) : mes
}

/** Reduz a foto da nota para no máximo 1280px em JPEG, para ocupar pouco espaço. */
export function comprimirFoto(file: File, max = 1280, qualidade = 0.7): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const escala = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * escala)
      c.height = Math.round(img.height * escala)
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao processar a foto'))), 'image/jpeg', qualidade)
    }
    img.onerror = () => reject(new Error('Não consegui abrir essa imagem'))
    img.src = URL.createObjectURL(file)
  })
}
