import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' : l'artefact Claude sert les fichiers à côté de index.html,
// les chemins doivent donc rester relatifs.
export default defineConfig({
  base: './',
  plugins: [react()],
})
