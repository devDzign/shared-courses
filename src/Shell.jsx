import { useEffect, useRef, useState } from 'react'
import App from './App.jsx'
import Lists from './Lists.jsx'
import { Icon, Logo } from './icons.jsx'
import InstallHint from './InstallHint.jsx'
import { parseHash, toList } from './lists.js'
import Notifications from './Notifications.jsx'
import { announce, diffLists } from './notify.js'
import { useMe } from './people.js'
import { refreshPush } from './push.js'

// Une fois déverrouillé : l'accueil des listes, ou une liste (`#l-<id>`).
export default function Shell({ store, initial, onLock, onHelp }) {
  const [lists, setLists] = useState(null) // null : pas encore reçues
  const [status, setStatus] = useState('connexion')
  const [route, setRoute] = useState(parseHash)
  const me = useMe(store)
  const meRef = useRef(me)
  meRef.current = me
  const last = useRef(null)

  useEffect(
    () =>
      store.watchLists((docs) => {
        const clean = docs.map(toList).sort((a, b) => b.createdAt - a.createdAt)
        // Une liste créée, validée ou renommée par l'autre s'annonce.
        if (last.current && meRef.current) diffLists(last.current, clean, meRef.current, (line) => announce(store, line))
        last.current = clean
        setLists(clean)
      }, setStatus),
    [store],
  )
  // Notifications déjà autorisées : on renvoie l'abonnement au serveur.
  useEffect(() => refreshPush(store), [store])

  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const open = (id) => {
    location.hash = `l-${id}`
    setRoute(id)
    window.scrollTo(0, 0)
  }
  const back = () => {
    location.hash = ''
    setRoute(null)
    window.scrollTo(0, 0)
  }

  if (route) {
    // undefined : listes pas encore reçues ; null : cette liste n'existe plus.
    const list = lists === null ? undefined : (lists.find((l) => l.id === route) ?? null)
    // Seulement d'après une réponse du serveur : un cache peut être en retard.
    if (list === null && (status === 'ok' || status === 'local')) return <Gone onBack={back} />
    return (
      <>
        <App key={route} store={store} list={list ?? undefined} listId={route} initial={initial} onBack={back} onLock={onLock} />
        <Notifications />
      </>
    )
  }
  return (
    <>
      <Lists store={store} lists={lists} status={status} onOpen={open} onLock={onLock} onHelp={onHelp} />
      <Notifications />
      <InstallHint onShow={() => onHelp?.('install')} />
    </>
  )
}

// Lien vers une liste supprimée entre-temps (ou mal copiée).
function Gone({ onBack }) {
  return (
    <div className="splash">
      <Logo size={72} />
      <p>Cette liste n’existe plus : elle a peut-être été supprimée.</p>
      <button type="button" className="btn primary" onClick={onBack}>
        <Icon name="left" size={20} stroke={2.6} />
        Voir toutes les listes
      </button>
    </div>
  )
}
