import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Identificador desta versão. O app compara com /versao.json para saber se há atualização.
const VERSAO = new Date().toISOString()

const arquivoVersao = (): Plugin => ({
  name: 'ptkash-versao',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'versao.json', source: JSON.stringify({ versao: VERSAO }) })
  },
})

// Leitura da nota pela foto (OCR): o motor e o idioma português ficam no próprio site,
// sem depender de outros servidores. Copiados de node_modules a cada build.
const OCR: [string, string][] = [
  ['ocr/worker.min.js', 'node_modules/tesseract.js/dist/worker.min.js'],
  ['ocr/core/tesseract-core-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['ocr/core/tesseract-core-simd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js'],
  ['ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js', 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['ocr/lang/por.traineddata.gz', 'node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz'],
]
const arquivosOcr = (): Plugin => ({
  name: 'ptkash-ocr',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const item = OCR.find(([destino]) => req.url === `/${destino}`)
      if (!item) return next()
      res.setHeader('Content-Type', item[0].endsWith('.gz') ? 'application/gzip' : 'text/javascript')
      res.end(readFileSync(item[1]))
    })
  },
  generateBundle() {
    for (const [destino, origem] of OCR) this.emitFile({ type: 'asset', fileName: destino, source: readFileSync(origem) })
  },
})

// `npm run build:single` gera um único index.html (para teste rápido);
// `npm run build` gera a versão normal (para o Vercel).
export default defineConfig(({ mode }) => ({
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react(), arquivoVersao(), arquivosOcr()],
}))
