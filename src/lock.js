// Code d'accès à la liste.
// Le code n'est jamais stocké en clair : la base garde un sel et une empreinte
// PBKDF2. Chaque appareil retient l'empreinte une fois le bon code tapé, et
// redemande le code si le propriétaire en choisit un nouveau.
//
// Sur le site autonome (serveur Node), le code est la vraie protection : le
// serveur compare l'empreinte et n'ouvre les données qu'aux appareils qui l'ont
// tapé. Dans l'artefact, c'est un verrou d'usage : l'accès aux données reste
// celui du partage claude.ai.

const enc = new TextEncoder()
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export function newSalt() {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return hex(bytes)
}

export async function hashCode(code, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 150000 },
    key,
    256,
  )
  return hex(bits)
}

// Un document de verrou mal formé compte comme absent.
export function readLock(raw) {
  if (!raw || typeof raw.salt !== 'string' || typeof raw.hash !== 'string') return null
  const len = Number.isInteger(raw.len) && raw.len >= 4 && raw.len <= 8 ? raw.len : 0
  return { salt: raw.salt, hash: raw.hash, len }
}

const UNLOCK_KEY = 'liste-courses:deverrouille'
let memory = null // si le navigateur refuse le stockage

export function remembered() {
  try {
    return localStorage.getItem(UNLOCK_KEY) ?? memory
  } catch {
    return memory
  }
}

export function remember(hash) {
  memory = hash
  try {
    localStorage.setItem(UNLOCK_KEY, hash)
  } catch {
    /* le code sera redemandé à la prochaine ouverture */
  }
}

export function forget() {
  memory = null
  try {
    localStorage.removeItem(UNLOCK_KEY)
  } catch {
    /* rien à effacer */
  }
}
