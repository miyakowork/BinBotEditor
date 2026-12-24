import { configDefaults, defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/BinBotEditor/',
  // Keep the website independent from the editor's Tailwind/PostCSS pipeline.
  css: { postcss: { plugins: [] } },
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.ts',
    css: true,
    exclude: [...configDefaults.exclude, '**/.worktrees/**'],
  },
})
