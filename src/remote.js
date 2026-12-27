// Stockage du site autonome : l'API du serveur Node (server/app.js).
// Même interface que les stockages de store.js.
//
// - La session est un cookie posé par le serveur à la première visite.
// - Le temps réel passe par Server-Sent Events : le serveur annonce quelle
//   collection a changé, on la relit (les données sont petites).
// - Le code d'accès est vérifié par le serveur, qui ouvre l'accès aux données.

const fail = (code, message = code) => Object.assign(new Error(message), { code })

async function call(method, url, body) {
  let res
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json', 'X-Courses': '1' } : { 'X-Courses': '1' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw fail('unavailable')
  }
  // Codes attendus par les écrans : invalid_argument (refus, document
  // absent), quota_exceeded, too_many, unavailable.
  if (res.status === 404 || res.status === 403 || res.status === 400) throw fail('invalid_argument')
  if (res.status === 413) throw fail('quota_exceeded')
  if (res.status === 429) throw fail('too_many')
  if (!res.ok) throw fail('unavailable', `HTTP ${res.status}`)
  return res.json()
}

// Renvoie le stockage, ou null si cette page n'est pas servie par le serveur
// (pas d'API : poste de dev sans serveur, artefact…).
export async function remoteStore() {
  let session
  try {
    const res = await fetch('/api/session', { credentials: 'same-origin' })
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null
    session = await res.json()
  } catch {
    return null
  }
  const uid = session.uid

  // ------------------------------------------------------------ temps réel
  const watchers = new Map() // collection -> Set<refresh>
  const statusFns = new Set()
  const lockFns = new Set()
  let online = false
  const refreshAll = () => watchers.forEach((set) => set.forEach((fn) => fn()))

  const events = new EventSource('/api/events')
  events.addEventListener('open', () => {
    const wasDown = !online
    online = true
    // Des changements ont pu passer pendant la coupure : on relit tout.
    if (wasDown) refreshAll()
    statusFns.forEach((fn) => fn('ok'))
  })
  events.addEventListener('error', () => {
    online = false
    statusFns.forEach((fn) => fn('lent'))
  })
  events.addEventListener('change', (e) => {
    try {
      const { collection } = JSON.parse(e.data)
      watchers.get(collection)?.forEach((fn) => fn())
    } catch {
      /* message illisible : ignoré */
    }
  })
  events.addEventListener('lock', () => {
    reloadSession().catch(() => {})
  })

  function live(col, onDocs, onStatus = () => {}) {
    let closed = false
    let timer = 0
    let seq = 0
    const fetchNow = async () => {
      const mine = ++seq
      try {
        const docs = await call('GET', `/api/docs?collection=${encodeURIComponent(col)}`)
        if (closed || mine !== seq) return
        onDocs(docs)
        onStatus(online ? 'ok' : 'lent')
      } catch {
        if (!closed) onStatus('erreur')
      }
    }
    // Plusieurs changements rapprochés : une seule relecture.
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(fetchNow, 60)
    }
    if (!watchers.has(col)) watchers.set(col, new Set())
    watchers.get(col).add(refresh)
    const status = (s) => (s === 'ok' ? refresh() : onStatus(s))
    statusFns.add(status)
    fetchNow()
    return () => {
      closed = true
      clearTimeout(timer)
      watchers.get(col)?.delete(refresh)
      statusFns.delete(status)
    }
  }

  const collection = (col) => ({
    subscribe: (onDocs, onStatus) => live(col, onDocs, onStatus),
    set: (id, data) => call('PUT', '/api/docs', { path: `${col}/${id}`, data }),
    update: (id, patch) => call('PATCH', '/api/docs', { path: `${col}/${id}`, patch }),
    remove: (id) => call('DELETE', `/api/docs?path=${encodeURIComponent(`${col}/${id}`)}`),
  })

  // ------------------------------------------------------------ code d'accès
  // `hash` transmis aux écrans = version du code si cet appareil y a accès.
  // L'écran d'accueil la compare à celle retenue au déverrouillage.
  const lockView = () => {
    const l = session.lock
    return l ? { salt: l.salt, len: l.len, hash: session.member ? l.version : `!${l.version}` } : null
  }
  const emitLock = () => lockFns.forEach((fn) => fn(lockView()))
  async function reloadSession() {
    const res = await fetch('/api/session', { credentials: 'same-origin' })
    if (!res.ok) throw fail('unavailable')
    session = await res.json()
    emitLock()
  }

  const lists = collection('lists')
  const messages = collection('messages')
  const listApis = new Map()

  return {
    mode: 'remote',
    watchLists: lists.subscribe,
    createList: lists.set,
    updateList: lists.update,
    removeList: lists.remove,
    list(listId) {
      if (!listApis.has(listId)) listApis.set(listId, collection(`lists/${listId}/items`))
      return listApis.get(listId)
    },
    watchMessages: (fn) => messages.subscribe(fn),
    addMessage: messages.set,
    removeMessage: messages.remove,

    watchLock(onLock) {
      lockFns.add(onLock)
      onLock(lockView())
      return () => lockFns.delete(onLock)
    },
    // Choisir ou changer le code ; renvoie la version à retenir.
    async setLock({ salt, hash, len }) {
      const { version } = await call('POST', '/api/lock', { salt, hash, len })
      await reloadSession()
      refreshAll()
      return version
    },
    // Vérifier un code ; renvoie la version à retenir, ou null si le code est faux.
    async unlock(hash) {
      const { version } = await call('POST', '/api/unlock', { hash })
      if (!version) return null
      await reloadSession()
      refreshAll()
      return version
    },

    // Propriétaire : celui qui a choisi le code. Tant qu'il n'y en a pas,
    // n'importe quel appareil peut le choisir.
    isOwner: async () => (session.lock ? session.lock.owner === uid : true),
    me: async () => uid,
    names: async (ids) => (ids.length ? call('GET', `/api/names?ids=${encodeURIComponent(ids.join(','))}`) : {}),
    // Prénom de cet appareil, affiché aux autres dans les messages et les notifications.
    myName: async () => session.name ?? '',
    async setMyName(name) {
      await call('PUT', '/api/name', { name })
      session = { ...session, name }
    },

    // Notifications sur le téléphone (Web Push).
    pushKey: async () => (await call('GET', '/api/push/key')).key,
    pushSubscribe: (subscription) => call('POST', '/api/push', { subscription }),
    pushUnsubscribe: (endpoint) => call('DELETE', '/api/push', { endpoint }),
  }
}
