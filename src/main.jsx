import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import Root from './Root.jsx'
import './styles.css'
import './pwa.css'

const root = createRoot(document.getElementById('root'))
const start = (data) =>
  root.render(
    <StrictMode>
      <Root initial={data ?? {}} />
    </StrictMode>,
  )

// Une nouvelle version publiée recharge la page : `claude.hot` rend l'onglet,
// le magasin et le texte en cours de saisie tels qu'ils étaient.
const hot = window.claude?.hot
if (hot?.ready) hot.ready(start)
else start(hot?.data ?? {})
