import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './icons.jsx'

// Panneau du bas : fiche produit, messages, menus, création d'une liste.
// Échap ou un tap à côté le ferment ; la page derrière ne défile plus.
// Rendu dans <body> : ouvert depuis la barre du haut (translucide, donc
// conteneur des éléments fixes), il resterait sinon coincé dans la barre.
export default function Sheet({ title, subtitle, icon, onClose, children, labelId = 'sheet-title' }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  return createPortal(
    <div className="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby={labelId}>
        <header className="sheet-head">
          {icon}
          <div className="sheet-titles">
            <h2 id={labelId}>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="x" onClick={onClose} aria-label="Fermer">
            <Icon name="close" size={18} stroke={2.6} />
          </button>
        </header>
        {children}
      </section>
    </div>,
    document.body,
  )
}
