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

// `npm run build:single` gera um único index.html (para teste rápido);
// `npm run build` gera a versão normal (para o Vercel).
export default defineConfig(({ mode }) => ({
  define: { __VERSAO__: JSON.stringify(VERSAO) },
  plugins: mode === 'single' ? [react(), viteSingleFile()] : [react(), arquivoVersao()],
}))
