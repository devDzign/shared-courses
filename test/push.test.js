// Notifications sur le téléphone : abonnement, événements qui notifient,
// auteur exclu, abonnement périmé supprimé.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../server/app.js'
import { openDb } from '../server/db.js'

let server
let base
const sent = [] // { endpoint, payload }
const gone = new Set() // endpoints qui répondent 410

before(async () => {
  const push = {
    publicKey: 'BPUBLIC',
    send: async (sub, payload) => {
      if (gone.has(sub.endpoint)) throw Object.assign(new Error('gone'), { statusCode: 410 })
      sent.push({ endpoint: sub.endpoint, payload })
    },
  }
  const app = createApp({ db: openDb(':memory:'), push })
  server = app.listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}`
  server.on('close', () => app.closeEvents())
})
after(() => {
  server.closeAllConnections?.()
  server.close()
})

function device() {
  let cookie = ''
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        'x-courses': '1',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null
    return { status: res.status, json }
  }
}

const sub = (n) => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: 'p'.repeat(40), auth: 'a'.repeat(16) } })
const settle = () => new Promise((r) => setTimeout(r, 30))
const take = () => sent.splice(0, sent.length)

test('notifications : abonnement, événements, auteur exclu, nettoyage', async () => {
  const a = device()
  const b = device()
  const outsider = device()
  await a('GET', '/api/session')
  await b('GET', '/api/session')
  await outsider('GET', '/api/session')

  assert.equal((await a('GET', '/api/push/key')).json.key, 'BPUBLIC')

  const H = 'c'.repeat(64)
  await a('POST', '/api/lock', { salt: '0123456789abcdef', hash: H, len: 4 })
  await b('POST', '/api/unlock', { hash: H })
  await a('PUT', '/api/name', { name: 'Léa' })
  await b('PUT', '/api/name', { name: 'Sam' })

  // Hors membre : refusé. Abonnement invalide : refusé.
  assert.equal((await outsider('POST', '/api/push', { subscription: sub('x') })).status, 403)
  assert.equal((await a('POST', '/api/push', { subscription: { endpoint: 'http://non-https' } })).status, 400)
  assert.equal((await a('POST', '/api/push', { subscription: sub('a') })).status, 200)
  assert.equal((await b('POST', '/api/push', { subscription: sub('b') })).status, 200)

  // Nouvelle liste créée par Léa : seul Sam est prévenu.
  await a('PUT', '/api/docs', { path: 'lists/l1', data: { name: 'Courses', status: 'a-valider' } })
  await settle()
  let got = take()
  assert.equal(got.length, 1)
  assert.equal(got[0].endpoint, 'https://push.example/b')
  assert.equal(got[0].payload.body, 'Léa a créé « Courses »')
  assert.equal(got[0].payload.url, './#l-l1')

  // Renommer, ajouter un produit : rien.
  await a('PATCH', '/api/docs', { path: 'lists/l1', patch: { name: 'Courses du week-end' } })
  await a('PUT', '/api/docs', { path: 'lists/l1/items/tomate', data: { name: 'Tomate', qty: 1 } })
  await settle()
  assert.equal(take().length, 0)

  // Validée par Sam : Léa est prévenue.
  await b('PATCH', '/api/docs', { path: 'lists/l1', patch: { status: 'validee' } })
  await settle()
  got = take()
  assert.deepEqual(got.map((g) => g.endpoint), ['https://push.example/a'])
  assert.equal(got[0].payload.body, 'Sam a validé « Courses du week-end »')

  // Faite avec le total : le montant figure dans la notification.
  await b('PATCH', '/api/docs', { path: 'lists/l1', patch: { status: 'faite', paid: 8740 } })
  await settle()
  got = take()
  assert.equal(got.length, 1)
  assert.match(got[0].payload.body, /^Sam a fini « Courses du week-end » · 87,40/)

  // Message de Sam : Léa est prévenue.
  await b('PUT', '/api/docs', { path: 'messages/m1', data: { text: 'Je passe chez Picard', at: 1 } })
  await settle()
  got = take()
  assert.equal(got.length, 1)
  assert.equal(got[0].payload.title, 'Message de Sam')
  assert.equal(got[0].payload.body, 'Je passe chez Picard')

  // Abonnement périmé (410) : supprimé, plus jamais sollicité.
  gone.add('https://push.example/a')
  await b('PUT', '/api/docs', { path: 'messages/m2', data: { text: 'Encore', at: 2 } })
  await settle()
  gone.clear()
  await b('PUT', '/api/docs', { path: 'messages/m3', data: { text: 'Et encore', at: 3 } })
  await settle()
  assert.equal(take().length, 0)

  // Désabonnement.
  await a('POST', '/api/push', { subscription: sub('a') })
  assert.equal((await a('DELETE', '/api/push', { endpoint: sub('a').endpoint })).status, 200)
  await b('PUT', '/api/docs', { path: 'messages/m4', data: { text: 'Plus rien', at: 4 } })
  await settle()
  assert.equal(take().length, 0)
})

test('notifications désactivées sans clés', async () => {
  const app = createApp({ db: openDb(':memory:') })
  const s = app.listen(0)
  await new Promise((r) => s.once('listening', r))
  const res = await fetch(`http://127.0.0.1:${s.address().port}/api/session`)
  const cookie = res.headers.get('set-cookie').split(';')[0]
  const key = await fetch(`http://127.0.0.1:${s.address().port}/api/push/key`, { headers: { cookie } })
  assert.deepEqual(await key.json(), { key: null })
  s.closeAllConnections?.()
  s.close()
  app.closeEvents()
})
