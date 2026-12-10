/** Cartão é forma de pagamento, não categoria: separar por tipo de gasto mostra para onde o dinheiro vai. */
export const pareceCartao = (nome: string) => /cart[aã]o|fatura|cr[eé]dito|d[eé]bito/i.test(nome)

export function NotaCartao({ nome }: { nome?: string }) {
  if (nome !== undefined && !pareceCartao(nome)) return null
  return (
    <p className="nota" role="note" style={{ margin: 0 }}>
      <strong>Dica:</strong> cartão de crédito não é categoria, é a forma de pagamento. Separe os gastos pelo que eles são
      (Supermercado, Combustível, Restaurante...) e, ao lançar, escolha o seu cartão em <em>Como pagou</em>. Quanto melhor você separar,
      mais o PTKash mostra para onde o seu dinheiro vai, e a fatura de cada cartão continua sendo somada sozinha.
    </p>
  )
}
