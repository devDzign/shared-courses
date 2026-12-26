import { useEffect, useState } from 'react'
import Lock from './Lock.jsx'
import { Logo } from './icons.jsx'
import { forget, readLock, remember, remembered } from './lock.js'
import Shell from './Shell.jsx'
import { connect } from './store.js'

// Porte d'entrée : connexion à la base, puis code, puis la liste.
export default function Root({ initial }) {
  const [store, setStore] = useState(undefined) // undefined : connexion ; null : indisponible
  const [lock, setLock] = useState(undefined) // undefined : inconnu ; null : pas encore de code
  const [owner, setOwner] = useState(null)
  const [unlocked, setUnlocked] = useState(() => remembered())
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    let alive = true
    connect().then((s) => alive && setStore(s))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!store) return undefined
    const timer = setTimeout(() => setSlow(true), 10000)
    const stop = store.watchLock(
      (raw) => {
        clearTimeout(timer)
        setSlow(false)
        setLock(readLock(raw))
      },
      () => {
        clearTimeout(timer)
        setSlow(true)
      },
    )
    store.isOwner().then(setOwner, () => setOwner(null))
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [store])

  if (store === null) {
    return <Splash bad text="La liste n'est pas joignable ici. Ouvrez-la depuis claude.ai, en étant connecté·e." />
  }
  if (store === undefined || lock === undefined) {
    return <Splash text={slow ? 'La liste met du temps à répondre…' : 'Ouverture de la liste…'} />
  }

  const open = lock !== null && unlocked === lock.hash
  if (!open) {
    return (
      <Lock
        lock={lock}
        owner={owner}
        store={store}
        onUnlock={(hash) => {
          remember(hash)
          setUnlocked(hash)
        }}
      />
    )
  }
  return (
    <Shell
      store={store}
      initial={initial}
      onLock={() => {
        forget()
        setUnlocked(null)
      }}
    />
  )
}

function Splash({ text, bad }) {
  return (
    <div className="splash">
      <Logo size={72} animated />
      <p className={bad ? 'bad' : ''}>{text}</p>
    </div>
  )
}
