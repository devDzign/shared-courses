import { useEffect, useMemo, useRef, useState } from 'react'
import { toItem } from './catalog.js'
import { Icon, Logo, Veg } from './icons.jsx'
import { cleanTitle, loadPref, longDate, savePref, shortDate, STATUSES, statusOf } from './lists.js'
import HowTo from './HowTo.jsx'
import Messages from './Messages.jsx'
import { announce, diffItems, isNewItem, newNotes, seenAt } from './notify.js'
import { useMe } from './people.js'
import { newId } from './store.js'

const FILTER_KEY = 'liste-courses:filtre'
const FILTERS = [{ id: 'toutes', plural: 'Toutes' }, ...STATUSES]
const SYNC = {
  connexion: { text: 'Connexion…', tone: 'wait' },
  ok: { text: 'Synchronisée', tone: 'ok' },
  lent: { text: 'Synchro lente…', tone: 'wait' },
  local: { text: 'Mode local', tone: 'wait' },
  erreur: { text: 'Hors ligne', tone: 'bad' },
}

// Une carte de liste : produits restants et nouveautés, en direct. Les
// changements faits par l'autre s'annoncent aussi depuis l'accueil.
function ListCard({ store, list, me, onOpen }) {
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
  const n = items?.length ?? 0
  const fresh = me && items ? items.filter((i) => isNewItem(i, me, seen) || newNotes(i, me, seen).length).length : 0
  const statusNew = Boolean(me && list.by && list.by !== me && list.statusAt > seen)
  const s = statusOf(list.status)
  return (
    <button type="button" className={`lcard ${s.tone}`} onClick={() => onOpen(list.id)}>
      <span className="lcard-ico" aria-hidden="true">
        <Logo size={40} />
        {(fresh > 0 || statusNew) && <i className="dot" />}
      </span>
      <span className="lcard-text">
        <strong>{list.name}</strong>
        <span className="lcard-meta">
          Créée le {longDate(list.createdAt)}
          {items && ` · ${n === 0 ? 'aucun produit' : `${n} produit${n > 1 ? 's' : ''}`}`}
        </span>
        <span className="lcard-tags">
          <span className={`badge ${s.tone}`}>
            <i aria-hidden="true" />
            {s.label}
          </span>
          {fresh > 0 && <em className="fresh">{fresh} nouveau{fresh > 1 ? 'x' : ''}</em>}
        </span>
      </span>
      <Icon name="chev" size={22} />
    </button>
  )
}

// Accueil : toutes les listes, filtrées par statut, et la création d'une liste.
export default function Lists({ store, lists, status, onOpen, onLock }) {
  const [filter, setFilter] = useState(() => {
    const v = loadPref(FILTER_KEY, 'toutes')
    return FILTERS.some((f) => f.id === v) ? v : 'toutes'
  })
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const me = useMe(store)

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

  const create = async (e) => {
    e.preventDefault()
    if (busy) return
    const now = Date.now()
    const id = newId()
    setBusy(true)
    setError('')
    try {
      await store.createList(id, {
        name: cleanTitle(name) || `Courses du ${shortDate(now)}`,
        createdAt: now,
        status: 'a-valider',
        statusAt: now,
        by: me ?? '',
      })
      setName('')
      onOpen(id)
    } catch (err) {
      setError(
        err?.code === 'invalid_argument'
          ? 'Création refusée : vous avez les listes en lecture seule.'
          : 'Liste non créée : vérifiez la connexion.',
      )
    } finally {
      setBusy(false)
    }
  }

  const st = SYNC[status] ?? SYNC.connexion
  const todo = counts['a-valider'] || 0

  return (
    <div className="app">
      <claude-header className="bar">
        <span className={`sync ${st.tone}`}>
          <i aria-hidden="true" />
          {st.text}
        </span>
        <button type="button" className="barbtn" onClick={onLock} aria-label="Verrouiller">
          <Icon name="lock" size={16} stroke={2.2} />
          <span className="wide">Verrouiller</span>
        </button>
      </claude-header>

      <header className="hero">
        <div className="hero-art" aria-hidden="true">
          <Veg kind="courgette" size={120} className="a1" />
          <Veg kind="tomate" size={96} className="a2" />
          <Veg kind="carotte" size={104} className="a3" />
        </div>
        <div className="wrap">
          <div className="brand">
            <Logo size={52} animated />
            <div>
              <h1>Nos listes</h1>
              <p className="sum">
                {lists === null
                  ? 'Chargement…'
                  : all.length === 0
                    ? 'Créez votre première liste'
                    : `${all.length} liste${all.length > 1 ? 's' : ''}${todo ? ` · ${todo} à valider` : ''}`}
              </p>
            </div>
          </div>

          <form className="add" onSubmit={create}>
            <label className="sr" htmlFor="new-list">
              Nom de la nouvelle liste
            </label>
            <input
              id="new-list"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={`Nouvelle liste : « Courses du ${shortDate(Date.now())} »`}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={50}
            />
            <button type="submit" className="go" disabled={busy} aria-label="Créer la liste">
              <Icon name="plus" size={26} stroke={3} />
            </button>
          </form>
          {error && <p className="hero-error">{error}</p>}
        </div>
      </header>

      <HowTo />

      <section className="wrap filter-card" aria-label="Filtrer par statut">
        <div className="filters" role="radiogroup">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              className={`fchip ${f.tone ?? 'all'}${filter === f.id ? ' on' : ''}`}
              onClick={() => choose(f.id)}
            >
              {f.tone && <i aria-hidden="true" />}
              {f.plural}
              <b>{counts[f.id] || 0}</b>
            </button>
          ))}
        </div>
      </section>

      <main className="wrap list">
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
              {all.length === 0 ? 'Aucune liste pour l’instant' : `Aucune liste « ${statusOf(filter).plural} »`}
            </p>
            <p>
              {all.length === 0
                ? 'Tapez un nom en haut (« Courses de la semaine ») puis touchez +. Vous pourrez ensuite y ajouter les produits.'
                : 'Changez de filtre pour voir les autres.'}
            </p>
          </div>
        ) : (
          <ul className="lists">
            {shown.map((l) => (
              <li key={l.id}>
                <ListCard store={store} list={l} me={me} onOpen={onOpen} />
              </li>
            ))}
          </ul>
        )}

        <Messages store={store} />
      </main>
    </div>
  )
}
