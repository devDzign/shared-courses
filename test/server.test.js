// Tests de l'API : sessions, code d'accès, droits, documents, temps réel.
import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from '../server/app.js'
import { openDb } from '../server/db.js'

let server
let base

before(async () => {
  const app = createApp({ db: openDb(':memory:') })
  server = app.listen(0)
  await new Promise((r) => server.once('listening', r))
  base = `http://127.0.0.1:${server.address().port}`
  server.on('close', () => app.closeEvents())
})
after(() => {
  server.closeAllConnections?.()
  server.close()
})

// Un « appareil » : garde son cookie comme un navigateur.
function device() {
  let cookie = ''
  return async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(cookie ? { cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        'x-courses': '1',
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    const json = res.headers.get('content-type')?.includes('json') ? await res.json() : null
    return { status: res.status, json }
  }
}

const H1 = 'a'.repeat(64)
const H2 = 'b'.repeat(64)
const SALT = '0123456789abcdef'

test('scénario complet : code, droits, documents, prénoms', async () => {
  const a = device()
  const b = device()

  const sa = await a('GET', '/api/session')
  assert.equal(sa.status, 200)
  assert.equal(sa.json.lock, null)
  assert.equal(sa.json.member, false)
  const sb = await b('GET', '/api/session')
  assert.notEqual(sa.json.uid, sb.json.uid)

  // Sans code : aucune donnée.
  assert.equal((await a('GET', '/api/docs?collection=lists')).status, 403)

  // A choisit le code et devient propriétaire.
  const set = await a('POST', '/api/lock', { salt: SALT, hash: H1, len: 4 })
  assert.equal(set.status, 200)
  const v1 = set.json.version
  const s2 = await a('GET', '/api/session')
  assert.equal(s2.json.member, true)
  assert.equal(s2.json.lock.owner, sa.json.uid)
  assert.equal(s2.json.lock.hash, undefined, "l'empreinte n'est jamais renvoyée")

  // Documents et fusion profonde.
  assert.equal((await a('PUT', '/api/docs', { path: 'lists/l1', data: { name: 'Courses', notes: { n1: { t: 'a' } } } })).status, 200)
  assert.equal((await a('PATCH', '/api/docs', { path: 'lists/l1', patch: { notes: { n2: { t: 'b' } }, qty: 2 } })).status, 200)
  const docs = await a('GET', '/api/docs?collection=lists')
  assert.deepEqual(docs.json, [{ name: 'Courses', notes: { n1: { t: 'a' }, n2: { t: 'b' } }, qty: 2, id: 'l1' }])
  assert.equal((await a('PATCH', '/api/docs', { path: 'lists/absent', patch: {} })).status, 404)
  assert.equal((await a('PUT', '/api/docs', { path: '../etc', data: {} })).status, 400)
  assert.equal((await a('PUT', '/api/docs', { path: 'lists/big', data: { x: 'y'.repeat(25000) } })).status, 413)

  // B : verrouillé, mauvais code, puis bon code.
  assert.equal((await b('GET', '/api/docs?collection=lists')).status, 403)
  assert.equal((await b('POST', '/api/unlock', { hash: H2 })).json.version, null)
  assert.equal((await b('POST', '/api/unlock', { hash: H1 })).json.version, v1)
  assert.equal((await b('GET', '/api/docs?collection=lists')).json.length, 1)

  // B ne peut pas changer le code.
  assert.equal((await b('POST', '/api/lock', { salt: SALT, hash: H2, len: 4 })).status, 403)

  // Prénoms.
  await a('PUT', '/api/name', { name: '  Mourad  ' })
  const names = await b('GET', `/api/names?ids=${sa.json.uid},inconnu`)
  assert.deepEqual(names.json, { [sa.json.uid]: 'Mourad', inconnu: '' })

  // A change le code : B perd l'accès.
  const v2 = (await a('POST', '/api/lock', { salt: SALT, hash: H2, len: 5 })).json.version
  assert.notEqual(v2, v1)
  assert.equal((await b('GET', '/api/docs?collection=lists')).status, 403)
  assert.equal((await a('GET', '/api/docs?collection=lists')).status, 200)
})

test('écriture refusée sans en-tête X-Courses ni session', async () => {
  const c = device()
  await c('GET', '/api/session')
  assert.equal((await c('POST', '/api/unlock', { hash: H1 }, { 'x-courses': '' })).status, 403)
  const anonymous = await fetch(`${base}/api/docs?collection=lists`)
  assert.equal(anonymous.status, 401)
})

test('limite d’essais : 10 échecs par appareil', async () => {
  const d = device()
  await d('GET', '/api/session')
  for (let i = 0; i < 10; i++) assert.equal((await d('POST', '/api/unlock', { hash: 'f'.repeat(64) })).json.version, null)
  assert.equal((await d('POST', '/api/unlock', { hash: H2 })).status, 429)
})

test('temps réel : un changement est annoncé aux membres', async () => {
  const a = device()
  await a('GET', '/api/session')
  // Le code courant est H2 (test précédent) : A le tape.
  assert.ok((await a('POST', '/api/unlock', { hash: H2 })).json.version)
  const cookie = await (async () => {
    // Récupère le cookie de A via une requête brute.
    const res = await fetch(`${base}/api/session`)
    return res.headers.get('set-cookie').split(';')[0]
  })()
  // Nouvel appareil membre pour écouter.
  const listener = await fetch(`${base}/api/unlock`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json', 'x-courses': '1' },
    body: JSON.stringify({ hash: H2 }),
  })
  assert.equal(listener.status, 200)
  const ctrl = new AbortController()
  const res = await fetch(`${base}/api/events`, { headers: { cookie }, signal: ctrl.signal })
  const reader = res.body.getReader()
  const got = (async () => {
    let text = ''
    while (!text.includes('event: change')) {
      const { value, done } = await reader.read()
      if (done) break
      text += new TextDecoder().decode(value)
    }
    return text
  })()
  await new Promise((r) => setTimeout(r, 50))
  await a('PUT', '/api/docs', { path: 'messages/m1', data: { text: 'salut' } })
  const text = await got
  ctrl.abort()
  assert.match(text, /event: change\ndata: \{"collection":"messages"\}/)
})
