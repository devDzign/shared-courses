import { useEffect, useState } from 'react'

// Qui est connecté (identifiant opaque), pour reconnaître ses propres messages.
export function useMe(store) {
  const [me, setMe] = useState(null)
  useEffect(() => {
    let alive = true
    store.me().then(
      (id) => alive && setMe(id),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [store])
  return me
}

// Prénoms des auteurs, résolus à l'affichage et jamais enregistrés.
export function useNames(store, ids, me) {
  const key = [...new Set(ids)].filter((id) => id && id !== me).sort().join(',')
  const [names, setNames] = useState({})
  useEffect(() => {
    if (!key) return undefined
    let alive = true
    store.names(key.split(',')).then(
      (n) => alive && setNames(n),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [store, key])
  return names
}

// Prénom de la personne connectée, pour « Bonjour <prénom> » ('' si inconnu).
export function useMyName(store) {
  const me = useMe(store)
  const [name, setName] = useState('')
  useEffect(() => {
    let alive = true
    const ask = store.myName ? store.myName() : me ? store.names([me]).then((n) => n?.[me] ?? '') : null
    ask?.then(
      (n) => alive && setName(String(n ?? '').trim().split(/\s+/)[0] ?? ''),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [store, me])
  return name
}
