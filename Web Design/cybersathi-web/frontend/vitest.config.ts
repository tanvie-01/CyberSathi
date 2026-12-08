import { defineConfig } from 'vitest/config'

const localPath = (path: string) => decodeURIComponent(new URL(path, import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1')

export default defineConfig({
  resolve: { alias: ['core', 'language-common', 'language-en'].map(name => ({ find: `@zxcvbn-ts/${name}`, replacement: localPath(`./node_modules/@zxcvbn-ts/${name}/dist/index.mjs`) })) },
  server: { fs: { allow: [localPath('../../../')] } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
    pool: 'threads',
    maxWorkers: 1,
  },
})
