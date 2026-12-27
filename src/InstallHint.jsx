import { useState } from 'react'
import { Icon, Logo } from './icons.jsx'
import { loadPref, savePref } from './lists.js'

// Sur iPhone, Safari n'affiche aucune proposition d'installation : on explique
// comment ajouter l'app à l'écran d'accueil (Partager → Sur l'écran d'accueil).
// Masqué une fois installée, dans claude.ai, ou après « Plus tard ».
const KEY = 'liste-courses:install-masque'

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) // iPad en mode bureau
const isInstalled = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

export default function InstallHint({ onShow }) {
  const [hidden, setHidden] = useState(() => loadPref(KEY, '') === '1')
  if (hidden || window.claude || !isIos() || isInstalled()) return null

  const dismiss = () => {
    savePref(KEY, '1')
    setHidden(true)
  }

  return (
    <aside className="install" aria-label="Installer l’app">
      <Logo size={40} />
      <p>
        <strong>Installez Nos courses</strong>
        <br />
        Touchez <ShareIcon /> <em>Partager</em>, puis <em>Sur l’écran d’accueil</em>.
        {onShow && (
          <>
            {' '}
            <button type="button" className="install-show" onClick={onShow}>
              Voir comment
            </button>
          </>
        )}
      </p>
      <button type="button" className="install-close" onClick={dismiss} aria-label="Plus tard">
        <Icon name="close" size={18} stroke={2.6} />
      </button>
    </aside>
  )
}

// Le pictogramme « Partager » de Safari (carré et flèche vers le haut).
function ShareIcon() {
  return (
    <svg className="install-share" width="16" height="18" viewBox="0 0 16 20" aria-hidden="true">
      <path d="M8 1v12M4 5l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5 8H2.5A1.5 1.5 0 0 0 1 9.5v8A1.5 1.5 0 0 0 2.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-8A1.5 1.5 0 0 0 13.5 8H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
