import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import electron from 'vite-plugin-electron/simple'

const lib = (p: string) => fileURLToPath(new URL(`../../packages/react-vim-buffer/src/${p}`, import.meta.url))

export default defineConfig({
  // use the library's source directly: edit it and the app reloads
  resolve: {
    alias: [
      { find: 'react-vim-buffer/style.css', replacement: lib('vim.scss') },
      { find: /^react-vim-buffer$/, replacement: lib('index.ts') },
    ],
  },
  plugins: [
    react(),
    electron({
      main: { entry: 'electron/main.ts' },
      // CommonJS preload: works with sandbox: true
      preload: { input: 'electron/preload.ts', vite: { build: { rollupOptions: { output: { format: 'cjs', entryFileNames: '[name].cjs' } } } } },
    }),
  ],
})
