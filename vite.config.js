import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' : l'artefact Claude sert les fichiers à côté de index.html,
// les chemins doivent donc rester relatifs.
// En dev, /api est relayé vers le serveur Node (`npm run server`, port 3000) ;
// s'il ne tourne pas, l'app se rabat sur localStorage.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    proxy: { '/api': { target: 'http://localhost:3000', changeOrigin: false } },
  },
})
