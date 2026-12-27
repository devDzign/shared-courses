// Démarrage : `npm start` (Render) ou `npm run server` (poste de dev).
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { openDb } from './db.js'
import { createPusher } from './push.js'

const db = openDb()
const distDir = fileURLToPath(new URL('../dist', import.meta.url))
const app = createApp({ db, distDir, secureCookie: process.env.NODE_ENV === 'production', push: createPusher(db) })
const port = Number(process.env.PORT) || 3000

const server = app.listen(port, () => console.log(`Nos courses : http://localhost:${port}`))

// Render arrête le service par SIGTERM : on ferme proprement la base.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    app.closeEvents()
    server.close(() => {
      db.close()
      process.exit(0)
    })
    setTimeout(() => process.exit(0), 5000).unref()
  })
}
