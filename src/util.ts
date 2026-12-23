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
/** Fatura em que cai uma compra. Como nos bancos, a fatura fecha NO dia de fechamento:
 *  compra feita nesse dia (o "melhor dia de compra") já vai para a fatura seguinte. */
export function mesFatura(data: string, diaFechamento?: number) {
  const mes = mesDe(data)
  if (!diaFechamento) return mes
  const dia = Number(data.slice(8, 10))
  const fecha = Math.min(diaFechamento, ultimoDia(mes)) // fechamento dia 31 em mês de 30 dias fecha no dia 30
  return dia >= fecha ? somaMes(mes, 1) : mes
}
const ultimoDia = (mes: string) => new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate()
/** Dia em que vence a fatura `mesRef`: no próprio mês, ou no seguinte quando o vencimento é antes do fechamento (ex.: fecha 28, vence 5). */
export function vencimentoDaFatura(mesRef: string, diaFechamento?: number, diaVencimento?: number) {
  if (!diaVencimento) return undefined
  const mes = diaFechamento && diaVencimento <= diaFechamento ? somaMes(mesRef, 1) : mesRef
  return `${mes}-${String(Math.min(diaVencimento, ultimoDia(mes))).padStart(2, '0')}`
}
/** Uma data qualquer que cai dentro da fatura `mesRef` (usada para lançar saldos e parcelas antigas). */
export function dataNaFatura(mesRef: string, diaFechamento?: number) {
  if (!diaFechamento) return `${mesRef}-01`
  const ant = somaMes(mesRef, -1)
  // Primeiro dia da fatura: o dia de fechamento do mês anterior (se existir nele); senão, dia 1 do próprio mês
  return diaFechamento <= ultimoDia(ant) ? `${ant}-${String(diaFechamento).padStart(2, '0')}` : `${mesRef}-01`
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

/** Dias corridos de a até b (datas AAAA-MM-DD). */
export const diasEntre = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 864e5)
