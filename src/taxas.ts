/**
 * CDI e IPCA automáticos, da API pública do Banco Central (SGS, sem chave e sem dado pessoal: só lê duas séries).
 * - 4389: CDI anualizado (base 252), % ao ano
 * - 13522: IPCA acumulado em 12 meses, %
 * Origem externa: está na CSP do vercel.json (connect-src https://api.bcb.gov.br).
 */
const SERIE = (codigo: number) => `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados/ultimos/1?formato=json`

async function ultimo(codigo: number, sinal: AbortSignal): Promise<number | undefined> {
  const r = await fetch(SERIE(codigo), { signal: sinal, cache: 'no-store' })
  if (!r.ok) return undefined
  const dados = (await r.json()) as { data: string; valor: string }[]
  const v = Number(String(dados?.[0]?.valor ?? '').replace(',', '.'))
  return Number.isFinite(v) && v > 0 && v < 100 ? Math.round(v * 100) / 100 : undefined
}

/** Busca o CDI e o IPCA de hoje. Devolve null se não conseguir (sem internet, site fora do ar…). */
export async function buscarTaxasBC(): Promise<{ cdi?: number; ipca?: number } | null> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), 8000)
  try {
    const [cdi, ipca] = await Promise.all([ultimo(4389, ctrl.signal), ultimo(13522, ctrl.signal)])
    return cdi || ipca ? { cdi, ipca } : null
  } catch {
    return null
  } finally {
    clearTimeout(t)
  }
}
