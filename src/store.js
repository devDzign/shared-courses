// Accès aux données.
// - Site autonome (Render) : Supabase, voir src/supabase.js et supabase/schema.sql.
// - Publiée en artefact Claude : base partagée (`claude.use("db")`), en direct
//   pour tous ceux qui ont accès à la page.
// - En local (`npm run dev`) sans variables Supabase : localStorage, synchronisé entre onglets.
// Les trois exposent la même interface.
//
// Documents :
//   lists/<liste>                    { name, createdAt, status, statusAt, by }
//   lists/<liste>/items/<produit>    { name, store, qty, addedAt, by, notes: { <id>: { text, by, at } } }
//   (`by` : dernier auteur, identifiant opaque ; `store` vide = n'importe quel magasin)
//   messages/<id>                    { text, by, at }   (les 60 derniers sont gardés)
//   config/lock                      { salt, hash, len } (écrit par le propriétaire seul)

const LISTS = 'lists'
const MESSAGES = 'messages'
const LOCK_PATH = 'config/lock'
export const MAX_MESSAGES = 60

export function slugify(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// Un même produit a toujours le même identifiant dans une liste : ajouter
// deux fois « Tomate » augmente la quantité au lieu de créer un doublon, même
// si les deux téléphones l'ajoutent. Son magasin se choisit ensuite.
export function itemId(name) {
  return slugify(name) || newId()
}

// Abonnement en direct à une collection. Si le flux tombe (`unavailable`), on
// le rouvre de nous-mêmes : chaque téléphone continue de voir les changements
// de l'autre sans qu'on ait à recharger la page.
function live(col, onDocs, onStatus = () => {}) {
  let stop = () => {}
  let slowTimer = 0
  let retryTimer = 0
  let closed = false
  let attempts = 0
  const start = () => {
    let confirmed = false
    clearTimeout(slowTimer)
    slowTimer = setTimeout(() => {
      if (!confirmed) onStatus('lent')
    }, 10000)
    stop = col.onSnapshot(
      (snap) => {
        onDocs(snap.docs.filter((d) => d.exists).map((d) => ({ ...d.data(), id: d.id })))
        if (!snap.metadata.fromCache) {
          confirmed = true
          attempts = 0
          clearTimeout(slowTimer)
          onStatus('ok')
        }
      },
      (err) => {
        clearTimeout(slowTimer)
        if (!closed && err?.code === 'unavailable' && attempts < 6) {
          attempts += 1
          onStatus('lent')
          retryTimer = setTimeout(start, 1500 * attempts)
        } else {
          onStatus('erreur')
        }
      },
    )
  }
  start()
  return () => {
    closed = true
    clearTimeout(slowTimer)
    clearTimeout(retryTimer)
    stop()
  }
}

function sharedStore(db) {
  const lists = db.collection(LISTS)
  const messages = db.collection(MESSAGES)
  const user = () => window.claude.use('user')
  const listApis = new Map()
  const store = {
    mode: 'shared',

    watchLists: (onLists, onStatus) => live(lists, onLists, onStatus),
    createList: (id, data) => lists.doc(id).set(data),
    updateList: (id, patch) => lists.doc(id).update(patch),
    removeList: (id) => lists.doc(id).delete(),

    // Les articles d'une liste.
    list(listId) {
      if (!listApis.has(listId)) {
        const items = db.collection(`${LISTS}/${listId}/items`)
        listApis.set(listId, {
          subscribe: (onItems, onStatus) => live(items, onItems, onStatus),
          set: (id, data) => items.doc(id).set(data),
          update: (id, patch) => items.doc(id).update(patch),
          remove: (id) => items.doc(id).delete(),
        })
      }
      return listApis.get(listId)
    },

    watchMessages: (onMessages) => live(messages, onMessages),
    addMessage: (id, data) => messages.doc(id).set(data),
    removeMessage: (id) => messages.doc(id).delete(),

    // Verrou : `config/lock`, que seul le propriétaire peut écrire (règle db).
    watchLock(onLock, onError) {
      return db.doc(LOCK_PATH).onSnapshot((snap) => {
        // Une absence vue seulement en cache ne prouve rien : on attend.
        if (!snap.exists && snap.metadata.fromCache) return
        onLock(snap.exists ? snap.data() : null)
      }, onError)
    },
    setLock: (data) => db.doc(LOCK_PATH).set(data),

    async isOwner() {
      const u = await user()
      return u ? ((await u.isOwner()) ?? null) : null
    },
    // Identifiant opaque de la personne connectée (jamais son nom).
    async me() {
      const u = await user()
      return u ? await u.id() : null
    },
    // Prénoms à l'affichage, résolus à chaque fois et jamais enregistrés.
    async names(ids) {
      const u = await user()
      if (!u || !ids.length) return {}
      const profiles = await u.profiles(ids)
      const out = {}
      for (const id of ids) out[id] = profiles?.[id]?.name || ''
      return out
    },
  }
  return store
}

const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v)
function merge(base, patch) {
  const out = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    out[k] = isPlainObject(v) && isPlainObject(base?.[k]) ? merge(base[k], v) : v
  }
  return out
}

function localStore() {
  const read = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key))
    } catch {
      return null
    }
  }
  const write = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* stockage refusé : rien n'est retenu */
    }
  }
  // Une « collection » locale : un objet { id: données } sous une clé.
  const collection = (key) => {
    const listeners = new Set()
    const all = () => read(key) || {}
    const emit = () => {
      const docs = Object.entries(all()).map(([id, d]) => ({ ...d, id }))
      listeners.forEach((fn) => fn(docs))
    }
    window.addEventListener('storage', (e) => e.key === key && emit())
    const save = (docs) => {
      write(key, docs)
      emit()
    }
    return {
      subscribe(fn, onStatus) {
        listeners.add(fn)
        onStatus?.('local')
        emit()
        return () => listeners.delete(fn)
      },
      async set(id, data) {
        save({ ...all(), [id]: data })
      },
      async update(id, patch) {
        const docs = all()
        if (!docs[id]) throw Object.assign(new Error('absent'), { code: 'invalid_argument' })
        save({ ...docs, [id]: merge(docs[id], patch) })
      },
      async remove(id) {
        const docs = all()
        delete docs[id]
        save(docs)
      },
    }
  }
  const lists = collection('liste-courses:lists')
  const messages = collection('liste-courses:messages')
  const listApis = new Map()
  const lockListeners = new Set()
  const LOCK_KEY = 'liste-courses:lock'
  window.addEventListener('storage', (e) => {
    if (e.key === LOCK_KEY) lockListeners.forEach((fn) => fn(read(LOCK_KEY)))
  })
  return {
    mode: 'local',
    watchLists: lists.subscribe,
    createList: lists.set,
    updateList: lists.update,
    removeList: lists.remove,
    list(listId) {
      if (!listApis.has(listId)) listApis.set(listId, collection(`liste-courses:items:${listId}`))
      return listApis.get(listId)
    },
    watchMessages: (fn) => messages.subscribe(fn),
    addMessage: messages.set,
    removeMessage: messages.remove,
    watchLock(onLock) {
      lockListeners.add(onLock)
      onLock(read(LOCK_KEY))
      return () => lockListeners.delete(onLock)
    },
    async setLock(data) {
      write(LOCK_KEY, data)
      lockListeners.forEach((fn) => fn(data))
    },
    isOwner: async () => true,
    // Un identifiant par onglet : deux onglets jouent les deux téléphones.
    async me() {
      try {
        let id = sessionStorage.getItem('liste-courses:moi')
        if (!id) {
          id = `onglet-${Math.random().toString(36).slice(2, 6)}`
          sessionStorage.setItem('liste-courses:moi', id)
        }
        return id
      } catch {
        return 'moi'
      }
    },
    names: async (ids) => Object.fromEntries(ids.map((id) => [id, `Onglet ${id.slice(-4)}`])),
  }
}

const isLocalDev =
  location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY)

// Renvoie le stockage à utiliser, ou null si la base partagée est
// inaccessible (pas de réseau, configuration absente…).
// 1. Supabase si l'app a été construite avec ses variables (site autonome).
// 2. Sinon, la base de l'artefact quand la page tourne dans claude.ai.
// 3. Sinon, localStorage sur un poste de dev.
export async function connect() {
  if (hasSupabase) {
    try {
      const { supabaseStore } = await import('./supabase.js')
      return await supabaseStore(SUPABASE_URL, SUPABASE_KEY)
    } catch {
      return null
    }
  }
  if (!window.claude?.use) {
    if (isLocalDev) return localStore()
    // Hors poste de dev, on n'invente jamais une liste locale : elle ne serait
    // pas partagée et l'autre ne verrait rien.
    for (let i = 0; i < 10 && !window.claude?.use; i++) await wait(200)
    if (!window.claude?.use) return null
  }
  const db = await window.claude.use('db')
  return db ? sharedStore(db) : null
}
