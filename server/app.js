// Serveur de Nos courses : sert le site (dist/) et l'API des listes partagées.
//
// - Chaque appareil reçoit un cookie de session (HttpOnly, SameSite=Strict).
// - Le code d'accès est la protection : le serveur compare l'empreinte PBKDF2
//   calculée sur l'appareil et n'ouvre les données qu'aux appareils qui ont
//   tapé le bon code. Changer le code oblige les autres à le retaper.
// - Le temps réel passe par Server-Sent Events (/api/events) : le serveur
//   annonce quelle collection a changé, l'appareil la relit.
// - Notifications sur le téléphone (Web Push, `push`) pour l'important : un
//   message, une liste créée, une liste validée ou faite. Jamais à l'auteur.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import express from 'express'

const COOKIE = 'lc_session'
const COOKIE_MAX_AGE = 400 * 24 * 3600 // plafond des navigateurs
const MAX_DOC_BYTES = 20000
const FAIL_WINDOW = 10 * 60 * 1000
const FAIL_PER_DEVICE = 10
const FAIL_TOTAL = 50

// lists/<id>, lists/<id>/items/<id>, messages/<id>
const PATH_RE = /^(lists\/[A-Za-z0-9-]{1,60}(\/items\/[A-Za-z0-9-]{1,60})?|messages\/[A-Za-z0-9-]{1,60})$/
const COLLECTION_RE = /^(lists|lists\/[A-Za-z0-9-]{1,60}\/items|messages)$/

const sha256 = (s) => createHash('sha256').update(s).digest('hex')
const token = () => randomBytes(32).toString('base64url')
const colOf = (path) => path.slice(0, path.lastIndexOf('/'))
const idOf = (path) => path.slice(path.lastIndexOf('/') + 1)
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

function merge(base, patch) {
  const out = { ...base }
  for (const [k, v] of Object.entries(patch)) {
    out[k] = isObj(v) && isObj(base?.[k]) ? merge(base[k], v) : v
  }
  return out
}

function readCookie(req, name) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const i = part.indexOf('=')
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim())
  }
  return null
}

export function createApp({ db, distDir, secureCookie = false, now = () => Date.now(), push = null }) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', 1)

  const q = {
    device: db.prepare('select * from devices where token_hash = ?'),
    addDevice: db.prepare('insert into devices (token_hash, uid, created_at) values (?, ?, ?)'),
    setMember: db.prepare('update devices set member_version = ? where uid = ?'),
    setName: db.prepare('update devices set name = ? where uid = ?'),
    names: db.prepare('select uid, name from devices where uid in (select value from json_each(?))'),
    lock: db.prepare('select * from lock where id = 1'),
    putLock: db.prepare(`insert into lock (id, salt, hash, len, version, owner, updated_at)
      values (1, ?, ?, ?, ?, ?, ?)
      on conflict (id) do update set salt = excluded.salt, hash = excluded.hash, len = excluded.len,
        version = excluded.version, updated_at = excluded.updated_at`),
    failures: db.prepare('select count(*) n from unlock_failures where uid = ? and at > ?'),
    allFailures: db.prepare('select count(*) n from unlock_failures where at > ?'),
    addFailure: db.prepare('insert into unlock_failures (uid, at) values (?, ?)'),
    purgeFailures: db.prepare('delete from unlock_failures where at < ?'),
    docs: db.prepare('select path, data from docs where collection = ?'),
    doc: db.prepare('select data from docs where path = ?'),
    putDoc: db.prepare(`insert into docs (path, collection, data, updated_at) values (?, ?, ?, ?)
      on conflict (path) do update set data = excluded.data, updated_at = excluded.updated_at`),
    delDoc: db.prepare('delete from docs where path = ?'),
    putSub: db.prepare(`insert into push_subs (endpoint, uid, p256dh, auth, created_at) values (?, ?, ?, ?, ?)
      on conflict (endpoint) do update set uid = excluded.uid, p256dh = excluded.p256dh, auth = excluded.auth`),
    delSub: db.prepare('delete from push_subs where endpoint = ?'),
    delMySub: db.prepare('delete from push_subs where endpoint = ? and uid = ?'),
    subsExcept: db.prepare(`select s.endpoint, s.p256dh, s.auth from push_subs s
      join devices d on d.uid = s.uid
      where s.uid <> ? and d.member_version = (select version from lock where id = 1)`),
  }

  const lockRow = () => q.lock.get() ?? null
  const isMember = (device) => {
    const l = lockRow()
    return Boolean(l && device.member_version === l.version)
  }
  const publicLock = (l) => (l ? { salt: l.salt, len: l.len, version: l.version, owner: l.owner } : null)

  // ------------------------------------------------------------ temps réel
  const clients = new Set() // { res, tokenHash }
  function broadcast(event, data, membersOnly) {
    const line = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`
    for (const c of clients) {
      if (membersOnly) {
        const d = q.device.get(c.tokenHash)
        if (!d || !isMember(d)) continue
      }
      c.res.write(line)
    }
  }
  const heartbeat = setInterval(() => {
    for (const c of clients) c.res.write(': ping\n\n')
  }, 25000)
  heartbeat.unref?.()

  // ------------------------------------------------------------ notifications
  // Envoyées sans attendre : une notification perdue ne bloque pas l'écriture.
  function notifyOthers(author, payload) {
    if (!push) return
    for (const s of q.subsExcept.all(author.uid)) {
      const sub = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }
      Promise.resolve()
        .then(() => push.send(sub, payload))
        .catch((e) => {
          if (e?.statusCode === 404 || e?.statusCode === 410) q.delSub.run(s.endpoint)
          else console.error('push', e?.statusCode ?? e?.message)
        })
    }
  }
  const who = (device) => device.name || 'L’autre personne'
  const clip = (s, n) => (String(s ?? '').length > n ? `${String(s).slice(0, n - 1)}…` : String(s ?? ''))
  const euros = (c) => (c / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

  // Ce qui vaut une notification : message, liste créée, validée ou faite.
  function announceWrite(device, path, before, after) {
    if (path.startsWith('messages/') && !before && typeof after.text === 'string') {
      notifyOthers(device, { title: `Message de ${who(device)}`, body: clip(after.text, 180), url: './', tag: 'messages' })
      return
    }
    if (!/^lists\/[^/]+$/.test(path)) return
    const id = idOf(path)
    const name = clip(after.name || 'une liste', 60)
    const url = `./#l-${id}`
    if (!before) {
      notifyOthers(device, { title: 'Nouvelle liste', body: `${who(device)} a créé « ${name} »`, url, tag: `list-${id}` })
    } else if (before.status !== after.status && (after.status === 'validee' || after.status === 'faite')) {
      const body =
        after.status === 'validee'
          ? `${who(device)} a validé « ${name} »`
          : `${who(device)} a fini « ${name} »${Number.isInteger(after.paid) && after.paid > 0 ? ` · ${euros(after.paid)}` : ''}`
      notifyOthers(device, { title: after.status === 'validee' ? 'Liste validée' : 'Courses faites', body, url, tag: `list-${id}` })
    }
  }

  // ------------------------------------------------------------ API
  const api = express.Router()
  api.use(express.json({ limit: '32kb' }))

  api.get('/health', (req, res) => res.json({ ok: true }))

  // Session : crée l'appareil à la première visite.
  api.get('/session', (req, res) => {
    let raw = readCookie(req, COOKIE)
    let device = raw ? q.device.get(sha256(raw)) : null
    if (!device) {
      raw = token()
      const uid = randomBytes(9).toString('base64url')
      q.addDevice.run(sha256(raw), uid, now())
      device = q.device.get(sha256(raw))
      res.cookie(COOKIE, raw, {
        httpOnly: true,
        sameSite: 'strict',
        secure: secureCookie,
        maxAge: COOKIE_MAX_AGE * 1000,
        path: '/',
      })
    }
    res.set('Cache-Control', 'no-store')
    res.json({ uid: device.uid, name: device.name, member: isMember(device), lock: publicLock(lockRow()) })
  })

  // Toutes les autres routes demandent une session. Les écritures exigent en
  // plus l'en-tête X-Courses : un autre site ne peut pas l'envoyer sans CORS.
  api.use((req, res, next) => {
    const raw = readCookie(req, COOKIE)
    const device = raw ? q.device.get(sha256(raw)) : null
    if (!device) return res.status(401).json({ error: 'session' })
    if (req.method !== 'GET' && req.get('X-Courses') !== '1') return res.status(403).json({ error: 'csrf' })
    req.device = device
    req.tokenHash = sha256(raw)
    res.set('Cache-Control', 'no-store')
    next()
  })

  api.get('/events', (req, res) => {
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    res.flushHeaders()
    res.write('retry: 3000\n\n')
    const client = { res, tokenHash: req.tokenHash }
    clients.add(client)
    req.on('close', () => clients.delete(client))
  })

  // Choisir le code (premier appareil) ou le changer (propriétaire seul).
  api.post('/lock', (req, res) => {
    const { salt, hash, len } = req.body ?? {}
    if (
      typeof salt !== 'string' || salt.length < 16 || salt.length > 64 ||
      typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash) ||
      !Number.isInteger(len) || len < 4 || len > 8
    ) {
      return res.status(400).json({ error: 'invalid' })
    }
    const cur = lockRow()
    if (cur && cur.owner !== req.device.uid) return res.status(403).json({ error: 'owner' })
    const version = randomBytes(12).toString('base64url')
    db.exec('begin')
    try {
      q.putLock.run(salt, hash, len, version, cur ? cur.owner : req.device.uid, now())
      q.setMember.run(version, req.device.uid)
      db.exec('commit')
    } catch (e) {
      db.exec('rollback')
      throw e
    }
    broadcast('lock', publicLock(lockRow()), false)
    res.json({ version })
  })

  // Taper le code : renvoie la version si l'empreinte est la bonne.
  api.post('/unlock', (req, res) => {
    const { hash } = req.body ?? {}
    if (typeof hash !== 'string') return res.status(400).json({ error: 'invalid' })
    const t = now()
    q.purgeFailures.run(t - 24 * 3600 * 1000)
    if (
      q.failures.get(req.device.uid, t - FAIL_WINDOW).n >= FAIL_PER_DEVICE ||
      q.allFailures.get(t - FAIL_WINDOW).n >= FAIL_TOTAL
    ) {
      return res.status(429).json({ error: 'too_many' })
    }
    const l = lockRow()
    if (!l || l.hash !== hash) {
      q.addFailure.run(req.device.uid, t)
      return res.json({ version: null })
    }
    q.setMember.run(l.version, req.device.uid)
    res.json({ version: l.version })
  })

  // Clé publique VAPID (null : notifications désactivées sur ce serveur).
  api.get('/push/key', (req, res) => res.json({ key: push?.publicKey ?? null }))

  api.put('/name', (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.replace(/\s+/g, ' ').trim().slice(0, 30) : ''
    if (!name) return res.status(400).json({ error: 'invalid' })
    q.setName.run(name, req.device.uid)
    res.json({ ok: true })
  })

  // Au-delà : réservé aux appareils qui ont tapé le code courant.
  api.use((req, res, next) => (isMember(req.device) ? next() : res.status(403).json({ error: 'locked' })))

  // S'abonner aux notifications (ou rafraîchir l'abonnement de ce navigateur).
  api.post('/push', (req, res) => {
    if (!push) return res.status(404).json({ error: 'disabled' })
    const sub = req.body?.subscription
    const ok =
      isObj(sub) &&
      typeof sub.endpoint === 'string' && /^https:\/\/[^\s]{1,1000}$/.test(sub.endpoint) &&
      isObj(sub.keys) &&
      typeof sub.keys.p256dh === 'string' && sub.keys.p256dh.length <= 200 && sub.keys.p256dh.length > 10 &&
      typeof sub.keys.auth === 'string' && sub.keys.auth.length <= 100 && sub.keys.auth.length > 4
    if (!ok) return res.status(400).json({ error: 'invalid' })
    q.putSub.run(sub.endpoint, req.device.uid, sub.keys.p256dh, sub.keys.auth, now())
    res.json({ ok: true })
  })
  api.delete('/push', (req, res) => {
    const endpoint = req.body?.endpoint
    if (typeof endpoint !== 'string') return res.status(400).json({ error: 'invalid' })
    q.delMySub.run(endpoint, req.device.uid)
    res.json({ ok: true })
  })

  api.get('/names', (req, res) => {
    const ids = String(req.query.ids ?? '').split(',').filter(Boolean).slice(0, 50)
    const out = Object.fromEntries(ids.map((id) => [id, '']))
    for (const r of q.names.all(JSON.stringify(ids))) out[r.uid] = r.name
    res.json(out)
  })

  api.get('/docs', (req, res) => {
    const col = String(req.query.collection ?? '')
    if (!COLLECTION_RE.test(col)) return res.status(400).json({ error: 'invalid' })
    res.json(q.docs.all(col).map((r) => ({ ...JSON.parse(r.data), id: idOf(r.path) })))
  })

  const checkPath = (path) => typeof path === 'string' && PATH_RE.test(path)
  const tooBig = (data) => Buffer.byteLength(JSON.stringify(data)) > MAX_DOC_BYTES

  api.put('/docs', (req, res) => {
    const { path, data } = req.body ?? {}
    if (!checkPath(path) || !isObj(data)) return res.status(400).json({ error: 'invalid' })
    if (tooBig(data)) return res.status(413).json({ error: 'quota' })
    const prev = q.doc.get(path)
    q.putDoc.run(path, colOf(path), JSON.stringify(data), now())
    broadcast('change', { collection: colOf(path) }, true)
    announceWrite(req.device, path, prev ? JSON.parse(prev.data) : null, data)
    res.json({ ok: true })
  })

  api.patch('/docs', (req, res) => {
    const { path, patch } = req.body ?? {}
    if (!checkPath(path) || !isObj(patch)) return res.status(400).json({ error: 'invalid' })
    const row = q.doc.get(path)
    if (!row) return res.status(404).json({ error: 'absent' })
    const before = JSON.parse(row.data)
    const data = merge(before, patch)
    if (tooBig(data)) return res.status(413).json({ error: 'quota' })
    q.putDoc.run(path, colOf(path), JSON.stringify(data), now())
    broadcast('change', { collection: colOf(path) }, true)
    announceWrite(req.device, path, before, data)
    res.json({ ok: true })
  })

  api.delete('/docs', (req, res) => {
    const path = String(req.query.path ?? '')
    if (!checkPath(path)) return res.status(400).json({ error: 'invalid' })
    q.delDoc.run(path)
    broadcast('change', { collection: colOf(path) }, true)
    res.json({ ok: true })
  })

  app.use('/api', api)
  app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }))

  // ------------------------------------------------------------ site
  if (distDir && existsSync(distDir)) {
    app.use(
      '/assets',
      express.static(join(distDir, 'assets'), { immutable: true, maxAge: '365d', fallthrough: false }),
    )
    app.use(express.static(distDir, { index: false, maxAge: 0 }))
    app.get('*', (req, res) => {
      res.set('Cache-Control', 'no-cache')
      res.sendFile(join(distDir, 'index.html'))
    })
  }

  app.use((err, req, res, next) => {
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'quota' })
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid' })
    console.error(err)
    res.status(500).json({ error: 'server' })
  })

  app.closeEvents = () => {
    clearInterval(heartbeat)
    for (const c of clients) c.res.end()
    clients.clear()
  }
  return app
}
