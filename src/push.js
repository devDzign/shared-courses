// Notifications sur le téléphone (Web Push). Seulement sur le site servi par
// le serveur Node ; sur iPhone, l'app doit être installée (iOS 16.4+).
import { loadPref } from './lists.js'

export const PUSH_HIDE_KEY = 'liste-courses:notif-masque'

const isIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

// 'unsupported' | 'install' (iPhone : installer d'abord) | 'default' | 'granted' | 'denied'
export function pushState(store) {
  if (!store?.pushKey || window.claude) return 'unsupported'
  if (isIos() && !isInstalled()) return 'install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

function keyBytes(base64) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function subscribe(store) {
  const key = await store.pushKey()
  if (!key) throw Object.assign(new Error('push désactivé'), { code: 'unavailable' })
  const reg = await navigator.serviceWorker.register('./sw.js')
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })
  await store.pushSubscribe(sub.toJSON())
}

// Demande l'autorisation (doit partir d'un tap sur iPhone), puis s'abonne.
export async function enablePush(store) {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm
  await subscribe(store)
  return 'granted'
}

// À chaque ouverture, si c'est déjà autorisé : l'abonnement est renvoyé au
// serveur (il a pu repartir d'une base vide).
export function refreshPush(store) {
  if (pushState(store) !== 'granted' || loadPref(PUSH_HIDE_KEY, '') === 'off') return
  subscribe(store).catch(() => {})
}
