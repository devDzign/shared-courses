// Listes : statuts, dates, lien.

// Adresse de l'app : celle du site (Render, coursesadeux.fr), ou celle de
// l'artefact quand la page tourne dans claude.ai. `#l-<id>` ouvre une liste.
const ARTIFACT_LINK = 'https://claude.ai/artifact/ACW11G2wDQUXPDyntXbLf4'
export const APP_LINK = window.claude ? ARTIFACT_LINK : `${location.origin}${location.pathname}`
export const listLink = (id) => `${APP_LINK}#l-${id}`

export const STATUSES = [
  { id: 'a-valider', label: 'À valider', plural: 'À valider', tone: 'todo', hint: 'on la remplit' },
  { id: 'validee', label: 'Validée', plural: 'Validées', tone: 'ready', hint: 'prête pour les courses' },
  { id: 'faite', label: 'Courses faites', plural: 'Faites', tone: 'done', hint: 'tout est acheté' },
]
export const statusOf = (id) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]

// Les données partagées viennent d'autres appareils : on les borne.
export function toList(raw) {
  return {
    id: raw.id,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.slice(0, 50) : 'Liste sans nom',
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : 0,
    status: statusOf(raw.status).id,
    statusAt: Number.isFinite(raw.statusAt) ? raw.statusAt : 0,
    by: typeof raw.by === 'string' ? raw.by : '',
    // Total payé, en centimes (0 : pas encore saisi).
    paid: Number.isInteger(raw.paid) && raw.paid > 0 ? Math.min(raw.paid, 10_000_000) : 0,
    paidBy: typeof raw.paidBy === 'string' ? raw.paidBy : '',
    paidAt: Number.isFinite(raw.paidAt) ? raw.paidAt : 0,
  }
}

// Montants : centimes ↔ « 87,40 € ».
export const euros = (cents) =>
  (cents / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
// « 87,4 », « 87.40 », « 87 € » → 8740 ; null si ce n'est pas un montant.
export function parseEuros(text) {
  const t = String(text ?? '').replace(/[\s€]/g, '').replace(',', '.')
  if (!/^\d{1,6}(\.\d{0,2})?$/.test(t)) return null
  return Math.round(Number(t) * 100)
}

export const cleanTitle = (raw) => String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 50)

export const longDate = (ms) =>
  ms ? new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
// « à l'instant », « il y a 5 min », « il y a 3 h », « hier », « 12 déc. ».
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, (now - ms) / 1000)
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`
  const d = new Date(ms)
  const today = new Date(now)
  if (d.toDateString() === today.toDateString()) return `il y a ${Math.floor(s / 3600)} h`
  const yesterday = new Date(now)
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return 'hier'
  return `le ${shortDate(ms)}`
}
export const shortDate = (ms) =>
  ms ? new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : ''

export function parseHash() {
  const m = location.hash.match(/^#l-([A-Za-z0-9-]{1,40})$/)
  return m ? m[1] : null
}

export function loadPref(key, fallback) {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}
export function savePref(key, value) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    /* préférence non retenue : sans gravité */
  }
}

// Copie dans le presse-papiers ; renvoie false si le navigateur refuse.
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
