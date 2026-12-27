import { useState } from 'react'
import { Icon } from './icons.jsx'
import { loadPref, savePref } from './lists.js'
import { enablePush, PUSH_HIDE_KEY, pushState } from './push.js'

// Encart de l'accueil : « Activer les notifications » (messages, listes
// créées, validées ou faites). Masqué une fois choisi, ou après « Plus tard ».
export default function PushHint({ store }) {
  const [state, setState] = useState(() => pushState(store))
  const [hidden, setHidden] = useState(() => loadPref(PUSH_HIDE_KEY, '') !== '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (hidden || state !== 'default') return null

  const enable = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await enablePush(store)
      setState(res)
      if (res === 'granted') savePref(PUSH_HIDE_KEY, 'on')
    } catch {
      setError('Activation impossible pour l’instant : réessayez plus tard.')
    } finally {
      setBusy(false)
    }
  }
  const later = () => {
    savePref(PUSH_HIDE_KEY, 'later')
    setHidden(true)
  }

  return (
    <aside className="push-hint" aria-label="Notifications">
      <span className="push-ico">
        <Icon name="bell" size={22} stroke={2.2} />
      </span>
      <div>
        <strong>Soyez prévenu sur votre téléphone</strong>
        <p>Un message, une liste créée, validée ou faite : même l’app fermée.</p>
        {error && <p className="push-error">{error}</p>}
        <div className="push-actions">
          <button type="button" className="btn primary" onClick={enable} disabled={busy}>
            Activer
          </button>
          <button type="button" className="btn" onClick={later}>
            Plus tard
          </button>
        </div>
      </div>
    </aside>
  )
}
