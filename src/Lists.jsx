import { useEffect, useMemo, useRef, useState } from 'react'
import { toItem } from './catalog.js'
import { Icon, Logo, Veg } from './icons.jsx'
import { ago, cleanTitle, euros, loadPref, longDate, savePref, shortDate, STATUSES, statusOf } from './lists.js'
import Messages from './Messages.jsx'
import PushHint from './PushHint.jsx'
import { announce, diffItems, isNewItem, newNotes, seenAt } from './notify.js'
import { useMe, useMyName, useNames } from './people.js'
import Sheet from './Sheet.jsx'
import { newId } from './store.js'
import Sync from './Sync.jsx'

const FILTER_KEY = 'liste-courses:filtre'
const FILTERS = [{ id: 'toutes', plural: 'Toutes' }, ...STATUSES]

// Dernier événement connu d'une liste : un ajout, un achat, un commentaire, le
// total payé ou son statut.
function lastActivity(list, items) {
  let best =
    list.statusAt && list.statusAt > list.createdAt
      ? { at: list.statusAt, by: list.by, text: `a passé la liste en « ${statusOf(list.status).label} »` }
      : null
  if (list.paidAt && list.paid && (!best || list.paidAt > best.at)) {
    best = { at: list.paidAt, by: list.paidBy, text: `a noté le total : ${euros(list.paid)}` }
  }
  for (const it of items ?? []) {
    if (it.boughtAt && (!best || it.boughtAt > best.at)) {
      best = { at: it.boughtAt, by: it.boughtBy, text: `a mis ${it.name} dans le caddie` }
    }
    if (it.addedAt && (!best || it.addedAt > best.at)) best = { at: it.addedAt, by: it.by, text: `a ajouté ${it.name}` }
    for (const n of it.notes) {
      if (n.at && (!best || n.at > best.at)) best = { at: n.at, by: n.by, text: `a commenté ${it.name}` }
    }
  }
  return best
}

// Une ligne de l'accueil : produits restants, statut, nouveautés et dernière
// activité, en direct. Les changements faits par l'autre s'annoncent aussi d'ici.
function ListRow({ store, list, me, now, onOpen }) {
  const [items, setItems] = useState(null)
  const last = useRef(null)
  const meRef = useRef(me)
  meRef.current = me
  const nameRef = useRef(list.name)
  nameRef.current = list.name
  useEffect(
    () =>
      store.list(list.id).subscribe((docs) => {
        const clean = docs.map(toItem)
        if (last.current && meRef.current) {
          diffItems(last.current, clean, meRef.current, list.id, (line) => announce(store, line, nameRef.current))
        }
        last.current = clean
        setItems(clean)
      }),
    [store, list.id],
  )
  const seen = seenAt(list.id)
  const left = items ? items.filter((i) => !i.boughtAt) : null
  const n = left?.length ?? 0
  const done = items ? items.length - n : 0
  const fresh = me && left ? left.filter((i) => isNewItem(i, me, seen) || newNotes(i, me, seen).length).length : 0
  const statusNew = Boolean(me && list.by && list.by !== me && list.statusAt > seen)
  const act = items ? lastActivity(list, items) : null
  const names = useNames(store, act?.by ? [act.by] : [], me)
  const s = statusOf(list.status)

  let actText = `Créée le ${longDate(list.createdAt)}`
  if (act) {
    const who = act.by && act.by === me ? 'Vous' : names[act.by]
    // « Sam a ajouté… », « Vous avez ajouté… », ou « A ajouté… » sans prénom.
    const text = who === 'Vous' ? act.text.replace(/^a /, 'avez ') : act.text
    const what = who ? `${who} ${text}` : text.charAt(0).toUpperCase() + text.slice(1)
    actText = `${what} · ${ago(act.at, now)}`
  }
  const isFresh = fresh > 0 || statusNew

  return (
    <button type="button" className={`lrow ${s.tone}`} onClick={() => onOpen(list.id)}>
      <span className="lrow-ico" aria-hidden="true">
        <Logo size={34} />
        {isFresh && <i className="dot" />}
      </span>
      <span className="lrow-text">
        <strong>{list.name}</strong>
        <span className="lrow-meta">
          {items && (
            <span>
              {done > 0
                ? `${done}/${items.length} acheté${done > 1 ? 's' : ''}`
                : n === 0
                  ? 'Aucun produit'
                  : `${n} produit${n > 1 ? 's' : ''}`}
            </span>
          )}
          {list.paid > 0 && <span className="lrow-paid">{euros(list.paid)}</span>}
          <span className={`pill ${s.tone}`}>
            <i aria-hidden="true" />
            {s.label}
          </span>
          {fresh > 0 && (
            <span className="fresh-tag">
              {fresh} nouveau{fresh > 1 ? 'x' : ''}
            </span>
          )}
        </span>
        <span className={isFresh ? 'lrow-act fresh' : 'lrow-act'}>{actText}</span>
      </span>
      <Icon name="chev" size={20} />
    </button>
  )
}

// Accueil : les listes d'abord, filtrées par statut ; « + » en crée une.
export default function Lists({ store, lists, status, onOpen, onLock, onHelp }) {
  const [filter, setFilter] = useState(() => {
    const v = loadPref(FILTER_KEY, 'toutes')
    return FILTERS.some((f) => f.id === v) ? v : 'toutes'
  })
  const [creating, setCreating] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const me = useMe(store)
  const myName = useMyName(store)

  // « il y a 2 min » reste juste sans recharger la page.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(t)
  }, [])

  const all = useMemo(() => lists ?? [], [lists])
  const counts = useMemo(() => {
    const c = { toutes: all.length }
    for (const l of all) c[l.status] = (c[l.status] || 0) + 1
    return c
  }, [all])
  const shown = all.filter((l) => filter === 'toutes' || l.status === filter).slice(0, 40)

  const choose = (id) => {
    setFilter(id)
    savePref(FILTER_KEY, id)
  }

  return (
    <div className="app page-home">
      <claude-header className="bar">
        <span className="spacer" />
        <Sync status={status} />
        <Messages store={store} variant="icon" />
        <button type="button" className="ibtn" onClick={onHelp} aria-label="Revoir la présentation">
          <Icon name="help" size={23} stroke={2} />
        </button>
        <button type="button" className="ibtn" onClick={onLock} aria-label="Verrouiller">
          <Icon name="lock" size={21} stroke={2} />
        </button>
      </claude-header>

      <header className="wrap head">
        <p className="hello">{myName ? `Bonjour ${myName}` : 'Bonjour'}</p>
        <h1>Mes listes</h1>
      </header>

      <div className="wrap">
        <div className="chips" role="radiogroup" aria-label="Filtrer par statut">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              className={`chip ${f.tone ?? ''}${filter === f.id ? ' on' : ''}`}
              onClick={() => choose(f.id)}
            >
              {f.tone && <i aria-hidden="true" />}
              {f.plural}
              <small>{counts[f.id] || 0}</small>
            </button>
          ))}
        </div>
      </div>

      <main className="wrap list">
        <PushHint store={store} />
        {lists === null ? (
          <div className="skeleton" aria-busy="true">
            <span />
            <span />
          </div>
        ) : shown.length === 0 ? (
          <div className="empty">
            <div className="basket" aria-hidden="true">
              <Veg kind="tomate" size={56} className="b1" />
              <Veg kind="carotte" size={60} className="b2" />
              <Veg kind="courgette" size={60} className="b3" />
              <svg viewBox="0 0 120 70" className="b0">
                <path d="M6 16h108l-12 44a10 10 0 0 1-9.6 7H27.6a10 10 0 0 1-9.6-7z" />
                <path d="M38 30v22M60 30v22M82 30v22" />
              </svg>
            </div>
            <p className="empty-title">
              {all.length === 0 ? 'Créez votre première liste' : `Aucune liste « ${statusOf(filter).plural} »`}
            </p>
            <p>
              {all.length === 0
                ? 'Touchez + en bas : donnez-lui un nom, puis ajoutez-y les produits.'
                : 'Changez de filtre pour voir les autres.'}
            </p>
          </div>
        ) : (
          <ul className="group">
            {shown.map((l) => (
              <li key={l.id}>
                <ListRow store={store} list={l} me={me} now={now} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}
      </main>

      <button type="button" className="fab" onClick={() => setCreating(true)} aria-label="Créer une liste">
        <Icon name="plus" size={28} stroke={2.6} />
      </button>

      {creating && <CreateList store={store} me={me} onClose={() => setCreating(false)} onOpen={onOpen} />}
    </div>
  )
}

// Panneau « Nouvelle liste » : un nom (ou celui du jour), puis on y entre.
function CreateList({ store, me, onClose, onOpen }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fallback = `Courses du ${shortDate(Date.now())}`

  const create = async (e) => {
    e.preventDefault()
    if (busy) return
    const now = Date.now()
    const id = newId()
    setBusy(true)
    setError('')
    try {
      await store.createList(id, {
        name: cleanTitle(name) || fallback,
        createdAt: now,
        status: 'a-valider',
        statusAt: now,
        by: me ?? '',
      })
      onClose()
      onOpen(id)
    } catch (err) {
      setBusy(false)
      setError(
        err?.code === 'invalid_argument'
          ? 'Création refusée : vous avez les listes en lecture seule.'
          : 'Liste non créée : vérifiez la connexion.',
      )
    }
  }

  return (
    <Sheet title="Nouvelle liste" subtitle="Laissez vide pour l’appeler par la date du jour." onClose={onClose}>
      <div className="sheet-body">
        <form className="add" onSubmit={create}>
          <label className="sr" htmlFor="new-list">
            Nom de la nouvelle liste
          </label>
          <input
            id="new-list"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={fallback}
            autoComplete="off"
            enterKeyHint="done"
            maxLength={50}
            autoFocus
          />
          <button type="submit" className="go" disabled={busy} aria-label="Créer la liste">
            <Icon name="check" size={24} stroke={3} />
          </button>
        </form>
        {error && <p className="sheet-error">{error}</p>}
      </div>
    </Sheet>
  )
}
