import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// the library: dist/index.js + dist/style.css (compiled from src/vim.scss)
export default defineConfig({
  plugins: [react()],
  build: {
    lib: { entry: { index: 'src/index.ts', style: 'src/vim.scss' }, formats: ['es'] },
    rollupOptions: { external: ['react', 'react/jsx-runtime', 'react-dom'] },
    cssCodeSplit: true,
  },
})
