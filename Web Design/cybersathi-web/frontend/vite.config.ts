import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const localPath = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')

export default defineConfig({
  plugins: [react()],
  resolve: { alias: ['core', 'language-common', 'language-en'].map(name => ({ find: `@zxcvbn-ts/${name}`, replacement: localPath(`./node_modules/@zxcvbn-ts/${name}/dist/index.mjs`) })) },
  server: {
    fs: { allow: [localPath('../../../')] },
    proxy: {
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true },
    },
  },
})

