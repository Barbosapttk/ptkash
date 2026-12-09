// Leitura da nota fiscal pela foto, feita no próprio navegador (nada é enviado para fora).
// O motor de OCR (tesseract) e o idioma português são servidos pelo próprio site em /ocr/.

export interface LeituraNota {
  valor?: number
  data?: string // YYYY-MM-DD
  local?: string
  categoriaId?: string
  texto: string
}

const PALAVRAS_CATEGORIA: [RegExp, string][] = [
  [/supermerc|mercado|atacad|hortifruti|sacol[aã]o|assa[ií]|carrefour|p[aã]o de a[cç]ucar|extra |mercearia|a[cç]ougue|padaria/, 'supermercado'],
  [/posto|combust|gasolina|etanol|diesel|shell|ipiranga|petrobras|\bbr\b/, 'gasolina'],
  [/restaurante|lanchonete|pizzaria|hamburg|burger|ifood|bar e |churrascaria|sushi|cafeteria|caf[eé] |a[cç]a[ií]|sorvete/, 'comer-fora'],
  [/farm[aá]cia|drogaria|droga ?raia|drogasil|pague menos/, 'suprimentos'],
  [/pet ?shop|petz|cobasi|ra[cç][aã]o|veterin/, 'petshop'],
  [/academia|smart ?fit|bluefit|crossfit/, 'academia'],
  [/cinema|cinemark|ingresso/, 'cinema'],
  [/livraria/, 'livros'],
  [/sal[aã]o|barbearia|cabeleir|est[eé]tica/, 'salao'],
  [/renner|riachuelo|c ?& ?a\b|zara|hering|cal[cç]ados|roupas|moda/, 'roupas'],
  [/material de constru|leroy|telhanorte|ferragens|madeireira/, 'manutencao'],
]

const DINHEIRO = /(\d{1,3}(?:[.\s]\d{3})*,\d{2})/
const paraNumero = (s: string) => Number(s.replace(/[.\s]/g, '').replace(',', '.'))

function acharValor(linhas: string[]): number | undefined {
  const prioridade = [/valor\s*a\s*pagar/i, /valor\s*total/i, /total\s*a\s*pagar/i, /\btotal\b(?!.*(itens|tribut|desconto|qtd))/i]
  for (const re of prioridade) {
    for (let i = 0; i < linhas.length; i++) {
      if (!re.test(linhas[i]) || /itens|tribut|qtd|quantidade/i.test(linhas[i])) continue
      const m = linhas[i].match(DINHEIRO) ?? linhas[i + 1]?.match(DINHEIRO)
      if (m) return paraNumero(m[1])
    }
  }
  // Sem a palavra "total": o maior valor em reais da nota.
  const todos = linhas.flatMap((l) => [...l.matchAll(new RegExp(DINHEIRO, 'g'))].map((m) => paraNumero(m[1])))
  return todos.length ? Math.max(...todos) : undefined
}

function acharData(texto: string): string | undefined {
  const hoje = new Date()
  for (const m of texto.matchAll(/(\d{2})[/.-](\d{2})[/.-](\d{2,4})/g)) {
    const d = Number(m[1]), mes = Number(m[2])
    let a = Number(m[3]); if (a < 100) a += 2000
    if (d < 1 || d > 31 || mes < 1 || mes > 12 || a < 2000) continue
    const data = new Date(a, mes - 1, d)
    if (data > hoje) continue
    return `${a}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return undefined
}

function acharLocal(linhas: string[]): string | undefined {
  const ignorar = /cnpj|cpf|documento|nfc|nota fiscal|consumidor|eletr[oô]nica|cupom|^\W*$|^[\d\s./-]+$|rua |av\.?|avenida|cep|tel|ie:|inscri/i
  for (const l of linhas.slice(0, 8)) {
    const limpa = l.replace(/[^\p{L}\d&.\s-]/gu, ' ').replace(/\s+/g, ' ').trim()
    if (limpa.length < 4 || ignorar.test(limpa) || (limpa.match(/\p{L}/gu)?.length ?? 0) < 4) continue
    const sem = limpa.replace(/\s+(ltda|me|epp|eireli|s\/?a|s\.a\.?)\.?$/i, '').trim()
    return sem.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).slice(0, 60)
  }
  return undefined
}

/** Extrai valor, data, local e categoria do texto reconhecido. */
export function interpretarNota(texto: string): LeituraNota {
  const linhas = texto.split('\n').map((l) => l.trim()).filter(Boolean)
  const base = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const categoriaId = PALAVRAS_CATEGORIA.find(([re]) => re.test(base))?.[1]
  return { valor: acharValor(linhas), data: acharData(texto), local: acharLocal(linhas), categoriaId, texto }
}

/** Lê a foto da nota. `progresso` recebe de 0 a 1. */
export async function lerNota(imagem: Blob, progresso?: (p: number) => void): Promise<LeituraNota> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker('por', 1, {
    workerPath: '/ocr/worker.min.js',
    corePath: '/ocr/core',
    langPath: '/ocr/lang',
    gzip: true,
    cacheMethod: 'write',
    logger: (m: { status: string; progress: number }) => { if (m.status === 'recognizing text') progresso?.(m.progress) },
  })
  try {
    const { data } = await worker.recognize(imagem)
    return interpretarNota(data.text)
  } finally {
    await worker.terminate()
  }
}
