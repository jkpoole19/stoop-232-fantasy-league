import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves from /<repo>/; Vercel serves from the root.
  base: process.env.VERCEL ? '/' : '/stoop-232-fantasy-league/',
})
