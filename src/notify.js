import { useSyncExternalStore } from 'react'
import { storeOf } from './catalog.js'
import { vegFor } from './icons.jsx'
import { loadPref, savePref, statusOf } from './lists.js'

// --- Notifications dans l'app : ce que l'autre vient de changer ---

let queue = []
const listeners = new Set()
const emit = () => listeners.forEach((fn) => fn())
const MAX = 3

export function notify({ text, title, veg }) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  queue = [...queue, { id, text, title, veg }].slice(-MAX)
  emit()
  setTimeout(() => dismiss(id), 6500)
}
export function dismiss(id) {
  const next = queue.filter((n) => n.id !== id)
  if (next.length !== queue.length) {
    queue = next
    emit()
  }
}
export function useNotifications() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => queue,
  )
}

// Un document supprimé ne dit pas qui l'a supprimé : on retient nos propres
// suppressions quelques secondes pour ne pas se notifier soi-même.
const mine = new Map()
export function markMine(key) {
  mine.set(key, Date.now())
}
export function isMine(key) {
  const at = mine.get(key)
  return at !== undefined && Date.now() - at < 20000
}

// Prénom de l'auteur d'un changement, ou « Quelqu'un ».
export async function who(store, id) {
  if (!id) return 'Quelqu’un'
  try {
    const names = await store.names([id])
    return names[id] || 'Quelqu’un'
  } catch {
    return 'Quelqu’un'
  }
}

// Affiche un changement : « Prénom » en titre, ou le nom de la liste si
// l'auteur est inconnu (un produit acheté, une liste supprimée).
export async function announce(store, line, context) {
  const title = line.by ? await who(store, line.by) : context
  // Depuis l'accueil, on précise de quelle liste il s'agit.
  const text = context && line.by ? `${line.text} · ${context}` : line.text
  notify({ title, text, veg: line.item ? vegFor(line.item.name) : null })
}

// --- « Nouveau » : ce qui a changé depuis la dernière visite d'une liste ---

export const seenKey = (listId) => `liste-courses:vu:${listId}`
export const seenAt = (listId) => Number(loadPref(seenKey(listId), 0)) || 0
export const markSeen = (listId) => savePref(seenKey(listId), Date.now())

export const isNewItem = (it, me, seen) => Boolean(me && it.by && it.by !== me && it.addedAt > seen)
export const newNotes = (it, me, seen) => (me ? it.notes.filter((n) => n.by && n.by !== me && n.at > seen) : [])

// Compare deux états d'une liste et décrit les changements faits par l'autre.
// `onLine` reçoit { by, text, veg } ; `by` vide si l'auteur est inconnu.
export function diffItems(prev, next, me, listId, onLine) {
  const before = new Map(prev.map((i) => [i.id, i]))
  const after = new Map(next.map((i) => [i.id, i]))
  const lines = []
  for (const it of next) {
    const old = before.get(it.id)
    if (!old) {
      if (it.by !== me) lines.push({ by: it.by, text: `a ajouté ${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''}`, item: it })
      continue
    }
    // Mis dans le caddie par l'autre : l'article reste, avec `boughtAt`.
    if (!old.boughtAt && it.boughtAt) {
      if (it.boughtBy && it.boughtBy !== me) lines.push({ by: it.boughtBy, text: `a mis ${it.name} dans le caddie`, item: it })
      continue
    }
    if (it.boughtAt) continue
    if (it.by !== me && it.qty !== old.qty) lines.push({ by: it.by, text: `${it.name} : ×${it.qty}`, item: it })
    if (it.by !== me && it.store !== old.store) {
      lines.push({
        by: it.by,
        text: it.store ? `${it.name} : à prendre chez ${storeOf(it.store).label}` : `${it.name} : n’importe quel magasin`,
        item: it,
      })
    }
    const known = new Set(old.notes.map((n) => n.id))
    for (const n of it.notes) {
      if (!known.has(n.id) && n.by !== me) lines.push({ by: n.by, text: `a commenté ${it.name} : « ${n.text} »`, item: it })
    }
  }
  for (const old of prev) {
    if (!after.has(old.id) && !isMine(`${listId}/${old.id}`)) {
      lines.push({ by: '', text: `${old.name} a été retiré de la liste`, item: old })
    }
  }
  lines.forEach(onLine)
}

// Une liste : création, statut ou nom changés par l'autre.
export function diffLists(prev, next, me, onLine) {
  const before = new Map(prev.map((l) => [l.id, l]))
  for (const l of next) {
    const old = before.get(l.id)
    if (l.by === me || !l.by) continue
    if (!old) onLine({ by: l.by, text: `a créé la liste « ${l.name} »` })
    else if (old.status !== l.status) onLine({ by: l.by, text: `« ${l.name} » : ${statusOf(l.status).label}` })
    else if (old.name !== l.name) onLine({ by: l.by, text: `a renommé la liste « ${l.name} »` })
  }
  const after = new Set(next.map((l) => l.id))
  for (const old of prev) {
    if (!after.has(old.id) && !isMine(`list/${old.id}`)) onLine({ by: '', text: `La liste « ${old.name} » a été supprimée` })
  }
}
