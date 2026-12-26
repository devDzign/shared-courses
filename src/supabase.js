// Stockage Supabase : même interface que les stockages de store.js.
// Schéma et règles d'accès : supabase/schema.sql.
//
// - Chaque appareil ouvre une session anonyme : `me()` est son identifiant.
// - Les documents vivent dans la table `docs` (path = '<collection>/<id>').
// - Le temps réel passe par un seul canal sur `docs` : à chaque changement,
//   la collection concernée est relue (les données sont petites).
// - Le code d'accès est vérifié par le serveur (`unlock`), qui ouvre l'accès
//   aux données ; l'empreinte n'est jamais lisible depuis l'appareil.
import { createClient } from '@supabase/supabase-js'

const colOf = (path) => path.slice(0, path.lastIndexOf('/'))
const idOf = (path) => path.slice(path.lastIndexOf('/') + 1)

// Les erreurs Supabase prennent les codes attendus par les écrans.
function wrap(error) {
  if (!error) return
  const code =
    error.code === '42501' || error.code === 'P0002' || error.code === '22023' || error.code === 'PGRST116'
      ? 'invalid_argument'
      : error.code === '23514'
        ? 'quota_exceeded'
        : error.code === 'P0429'
          ? 'too_many'
          : 'unavailable'
  throw Object.assign(new Error(error.message), { code })
}

export async function supabaseStore(url, key) {
  const sb = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'liste-courses:session' },
  })
  let { data } = await sb.auth.getSession()
  if (!data.session) {
    const res = await sb.auth.signInAnonymously()
    if (res.error) return null
    data = res.data
  }
  const uid = data.session?.user?.id ?? data.user?.id
  if (!uid) return null

  // ------------------------------------------------------------ temps réel
  const watchers = new Map() // collection -> Set<refresh>
  const statusFns = new Set()
  let channelOk = false
  const refreshAll = () => watchers.forEach((set) => set.forEach((fn) => fn()))
  const setStatus = (s) => statusFns.forEach((fn) => fn(s))

  sb.channel('docs')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, (payload) => {
      const col = payload.new?.collection ?? (payload.old?.path ? colOf(payload.old.path) : null)
      if (col) watchers.get(col)?.forEach((fn) => fn())
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        const wasDown = !channelOk
        channelOk = true
        // Des changements ont pu passer pendant la coupure : on relit tout.
        if (wasDown) refreshAll()
        setStatus('ok')
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelOk = false
        setStatus('lent')
      }
    })

  function live(col, onDocs, onStatus = () => {}) {
    let closed = false
    let timer = 0
    let seq = 0
    const fetchNow = async () => {
      const mine = ++seq
      const { data: rows, error } = await sb.from('docs').select('path,data').eq('collection', col)
      if (closed || mine !== seq) return
      if (error) {
        onStatus('erreur')
        return
      }
      onDocs(rows.map((r) => ({ ...r.data, id: idOf(r.path) })))
      onStatus(channelOk ? 'ok' : 'lent')
    }
    // Plusieurs changements rapprochés : une seule relecture.
    const refresh = () => {
      clearTimeout(timer)
      timer = setTimeout(fetchNow, 80)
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
    async set(id, data) {
      const { error } = await sb.from('docs').upsert({ path: `${col}/${id}`, collection: col, data })
      wrap(error)
    },
    async update(id, patch) {
      const { error } = await sb.rpc('doc_merge', { p_path: `${col}/${id}`, p_patch: patch })
      wrap(error)
    },
    async remove(id) {
      const { error } = await sb.from('docs').delete().eq('path', `${col}/${id}`)
      wrap(error)
    },
  })

  // ------------------------------------------------------------ code d'accès
  // `hash` transmis aux écrans = version du code si cet appareil y a accès.
  // L'écran d'accueil compare cette valeur à celle retenue au déverrouillage.
  let lockRow
  let member = false
  const lockFns = new Set()
  const lockView = () =>
    lockRow ? { salt: lockRow.salt, len: lockRow.len, hash: member ? lockRow.version : `!${lockRow.version}` } : null
  const emitLock = () => lockFns.forEach((fn) => fn(lockView()))
  async function loadLock() {
    const { data: row, error } = await sb.from('lock_public').select('salt,len,version,owner').maybeSingle()
    if (error) throw error
    lockRow = row ?? null
    if (lockRow) {
      const res = await sb.rpc('is_member')
      member = res.data === true
    } else member = false
    emitLock()
  }
  sb.channel('lock')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lock_public' }, () => {
      loadLock().catch(() => {})
    })
    .subscribe()

  const lists = collection('lists')
  const messages = collection('messages')
  const listApis = new Map()

  return {
    mode: 'supabase',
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

    watchLock(onLock, onError) {
      lockFns.add(onLock)
      if (lockRow !== undefined) onLock(lockView())
      else loadLock().catch((e) => onError?.(e))
      return () => lockFns.delete(onLock)
    },
    // Choisir ou changer le code ; renvoie la version à retenir.
    async setLock({ salt, hash, len }) {
      const { data: version, error } = await sb.rpc('set_lock', { p_salt: salt, p_hash: hash, p_len: len })
      wrap(error)
      member = true
      await loadLock()
      return version
    },
    // Vérifier un code ; renvoie la version à retenir, ou null si le code est faux.
    async unlock(hash) {
      const { data: version, error } = await sb.rpc('unlock', { p_hash: hash })
      wrap(error)
      if (!version) return null
      member = true
      await loadLock()
      return version
    },

    // Propriétaire : celui qui a choisi le code. Tant qu'il n'y en a pas,
    // n'importe quel appareil peut le choisir.
    async isOwner() {
      if (lockRow === undefined) await loadLock()
      return lockRow ? lockRow.owner === uid : true
    },
    me: async () => uid,
    async names(ids) {
      if (!ids.length) return {}
      const { data: rows } = await sb.from('profiles').select('id,name').in('id', ids)
      const out = Object.fromEntries(ids.map((id) => [id, '']))
      for (const r of rows ?? []) out[r.id] = r.name
      return out
    },
    // Prénom de cet appareil, affiché aux autres dans les messages et les notifications.
    async myName() {
      const { data: row } = await sb.from('profiles').select('name').eq('id', uid).maybeSingle()
      return row?.name ?? ''
    },
    async setMyName(name) {
      const { error } = await sb.from('profiles').upsert({ id: uid, name, updated_at: new Date().toISOString() })
      wrap(error)
    },
  }
}
