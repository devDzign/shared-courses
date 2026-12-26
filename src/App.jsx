import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ANYWHERE, cleanName, notesMap, SHORTCUTS, STORES, storeOf, toItem } from './catalog.js'
import { Icon, Logo, StoreIcon, Veg, vegFor } from './icons.jsx'
import { cleanTitle, copyText, listLink, longDate, STATUSES, statusOf } from './lists.js'
import Messages from './Messages.jsx'
import { announce, diffItems, isNewItem, markMine, markSeen, newNotes, seenAt } from './notify.js'
import { useMe, useNames } from './people.js'
import { itemId, newId } from './store.js'
import Thread from './Thread.jsx'

const NOTE_SUGGEST = ['Bio si possible', 'Le moins cher', 'Gros format', 'Pas trouvé ici']

const SYNC = {
  connexion: { text: 'Connexion…', tone: 'wait' },
  ok: { text: 'Synchronisée', tone: 'ok' },
  lent: { text: 'Synchro lente…', tone: 'wait' },
  local: { text: 'Mode local', tone: 'wait' },
  erreur: { text: 'Hors ligne', tone: 'bad' },
}

const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Une liste : ses produits, son nom, son statut et son lien.
// `list` vaut undefined tant que les listes arrivent.
export default function App({ store, list, listId, initial: hot, onBack, onLock }) {
  // L'état rendu après une nouvelle version ne vaut que pour la même liste.
  const initial = hot.listId === listId ? hot : {}
  const api = useMemo(() => store.list(listId), [store, listId])
  const [status, setStatus] = useState('connexion')
  const [items, setItems] = useState(null) // null : pas encore reçu
  const [readOnly, setReadOnly] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [shop, setShop] = useState(() => (STORES.some((s) => s.id === initial.shop) ? initial.shop : 'tout'))
  const [draft, setDraft] = useState(typeof initial.draft === 'string' ? initial.draft : '')
  const [sheet, setSheet] = useState(typeof initial.sheet === 'string' ? initial.sheet : null)
  const [noteDraft, setNoteDraft] = useState(typeof initial.noteDraft === 'string' ? initial.noteDraft : '')
  const [leaving, setLeaving] = useState(() => new Set())
  const [toast, setToast] = useState(null)

  const me = useMe(store)
  const meRef = useRef(me)
  meRef.current = me
  // Ce qui est plus récent que la dernière visite est marqué « nouveau ».
  const [seen] = useState(() => seenAt(listId))

  // Copie à jour des produits pour les écritures en file : mise à jour par
  // l'abonnement et après chaque écriture, sans attendre le rendu React.
  const itemsRef = useRef([])
  const lastSnap = useRef(null)
  const queues = useRef(new Map())
  const buyTimers = useRef(new Map())
  const toastTimer = useRef(0)
  const inputRef = useRef(null)
  const hotState = useRef({})
  hotState.current = { shop, draft, sheet, noteDraft, listId }

  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => hotState.current)
  }, [])

  // En quittant la liste (ou l'app), tout ce qui s'y trouve est « vu ».
  useEffect(() => {
    const onHide = () => document.visibilityState === 'hidden' && markSeen(listId)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      markSeen(listId)
    }
  }, [listId])

  useEffect(
    () =>
      api.subscribe((docs) => {
        const clean = docs.map(toItem)
        // Le premier état reçu n'est pas un changement : on ne notifie qu'ensuite.
        if (lastSnap.current && meRef.current) {
          diffItems(lastSnap.current, clean, meRef.current, listId, (line) => announce(store, line))
        }
        lastSnap.current = clean
        itemsRef.current = clean
        setItems(clean)
      }, setStatus),
    [api, store, listId],
  )

  const names = useNames(
    store,
    (items ?? []).flatMap((i) => i.notes.map((n) => n.by)),
    me,
  )

  const patchRef = (fn) => {
    itemsRef.current = fn(itemsRef.current)
  }

  // Une seule écriture à la fois par produit, dans l'ordre des taps.
  const run = useCallback((id, fn) => {
    const next = (queues.current.get(id) ?? Promise.resolve()).catch(() => {}).then(fn)
    queues.current.set(id, next)
    const done = () => {
      if (queues.current.get(id) === next) queues.current.delete(id)
    }
    next.then(done, done)
    return next
  }, [])

  const flash = useCallback((text, undo, veg) => {
    clearTimeout(toastTimer.current)
    setToast({ text, undo, veg, key: Date.now() })
    toastTimer.current = setTimeout(() => setToast(null), undo ? 6000 : 2600)
  }, [])

  const onWriteError = useCallback(
    (e) => {
      if (e?.code === 'invalid_argument') {
        setReadOnly(true)
        flash('Modification refusée : vous avez la liste en lecture seule.')
      } else if (e?.code === 'quota_exceeded') {
        flash('La liste est pleine : retirez des produits.')
      } else {
        flash('Pas enregistré : vérifiez la connexion et réessayez.')
      }
    },
    [flash],
  )

  // Ajouter un produit : sans magasin, on le choisit ensuite dans sa fiche.
  const add = useCallback(
    (raw) => {
      const name = cleanName(raw)
      if (!name || readOnly) return
      const id = itemId(name)
      const by = meRef.current ?? ''
      run(id, async () => {
        const cur = itemsRef.current.find((i) => i.id === id)
        if (cur) {
          const qty = Math.min(cur.qty + 1, 99)
          try {
            await api.update(id, { qty, by })
            patchRef((all) => all.map((i) => (i.id === id ? { ...i, qty, by } : i)))
            flash(`${cur.name} ×${qty}`, null, vegFor(cur.name))
            return
          } catch (e) {
            // Retiré entre-temps par l'autre téléphone : on le recrée.
            if (e?.code !== 'invalid_argument') throw e
          }
        }
        const data = { name, store: '', qty: 1, addedAt: Date.now(), by }
        await api.set(id, data)
        patchRef((all) => [...all.filter((i) => i.id !== id), { ...data, id, notes: [] }])
        flash(`Ajouté : ${name}`, null, vegFor(name))
      }).catch(onWriteError)
    },
    [api, readOnly, run, flash, onWriteError],
  )

  const bump = useCallback(
    (id, delta) => {
      if (readOnly) return
      const by = meRef.current ?? ''
      run(id, async () => {
        const cur = itemsRef.current.find((i) => i.id === id)
        if (!cur) return
        const qty = Math.max(1, Math.min(99, cur.qty + delta))
        if (qty === cur.qty) return
        await api.update(id, { qty, by })
        patchRef((all) => all.map((i) => (i.id === id ? { ...i, qty, by } : i)))
      }).catch(onWriteError)
    },
    [api, readOnly, run, onWriteError],
  )

  const setStore = useCallback(
    (id, storeId) => {
      if (readOnly) return
      const by = meRef.current ?? ''
      run(id, async () => {
        const cur = itemsRef.current.find((i) => i.id === id)
        if (!cur || cur.store === storeId) return
        await api.update(id, { store: storeId, by })
        patchRef((all) => all.map((i) => (i.id === id ? { ...i, store: storeId, by } : i)))
      }).catch(onWriteError)
    },
    [api, readOnly, run, onWriteError],
  )

  const stopLeaving = (id) =>
    setLeaving((s) => {
      const n = new Set(s)
      n.delete(id)
      return n
    })

  const buy = useCallback(
    (item) => {
      if (readOnly || buyTimers.current.has(item.id)) return
      const saved = { name: item.name, store: item.store, qty: item.qty, addedAt: item.addedAt, by: item.by }
      if (item.notes.length) saved.notes = notesMap(item.notes)
      setLeaving((s) => new Set(s).add(item.id))
      const timer = setTimeout(
        () => {
          buyTimers.current.delete(item.id)
          markMine(`${listId}/${item.id}`)
          run(item.id, () => api.remove(item.id))
            .then(() => patchRef((all) => all.filter((i) => i.id !== item.id)))
            .catch(onWriteError)
            .finally(() => stopLeaving(item.id))
        },
        reduceMotion() ? 0 : 340,
      )
      buyTimers.current.set(item.id, timer)
      flash(
        `Dans le caddie : ${item.name}`,
        () => {
          setToast(null)
          const pending = buyTimers.current.get(item.id)
          if (pending) {
            clearTimeout(pending)
            buyTimers.current.delete(item.id)
            stopLeaving(item.id)
            return
          }
          const back = { ...saved, by: meRef.current ?? '' }
          run(item.id, async () => {
            await api.set(item.id, back)
            patchRef((all) => [...all.filter((i) => i.id !== item.id), toItem({ ...back, id: item.id })])
          }).catch(onWriteError)
        },
        vegFor(item.name),
      )
    },
    [api, listId, readOnly, run, flash, onWriteError],
  )

  // Commentaire sur un produit : ajouté par fusion, sans écraser ceux de l'autre.
  const sendNote = useCallback(
    (id, text) => {
      const nid = newId()
      const note = { text, by: meRef.current ?? '', at: Date.now() }
      run(id, async () => {
        if (!itemsRef.current.some((i) => i.id === id)) {
          flash('Ce produit vient d’être retiré de la liste.')
          return
        }
        await api.update(id, { notes: { [nid]: note } })
        patchRef((all) =>
          all.map((i) => (i.id === id ? { ...i, notes: [...i.notes, { ...note, id: nid }] } : i)),
        )
      }).catch(onWriteError)
    },
    [api, run, flash, onWriteError],
  )

  const openSheet = (id) => {
    setNoteDraft('')
    setSheet(id)
  }
  const closeSheet = useCallback(() => setSheet(null), [])

  // Le produit dont on lit la fiche vient d'être acheté par l'autre.
  const sheetItem = sheet ? (items ?? []).find((i) => i.id === sheet) : null
  useEffect(() => {
    if (sheet && items !== null && !sheetItem) {
      setSheet(null)
      flash('Ce produit vient d’être retiré de la liste.')
    }
  }, [sheet, sheetItem, items, flash])

  // --- La liste elle-même : nom, statut, lien, suppression ---
  const writeList = useCallback(
    (patch) => store.updateList(listId, { ...patch, by: meRef.current ?? '' }).catch(onWriteError),
    [store, listId, onWriteError],
  )
  const startRename = () => {
    setNameDraft(list?.name ?? '')
    setEditingName(true)
  }
  const saveName = (e) => {
    e?.preventDefault()
    const name = cleanTitle(nameDraft)
    setEditingName(false)
    if (name && list && name !== list.name) writeList({ name })
  }
  const chooseStatus = (id) => {
    if (!list || id === list.status || readOnly) return
    writeList({ status: id, statusAt: Date.now() })
    flash(`Liste : ${statusOf(id).label}`)
  }
  const copyLink = async () => {
    const link = listLink(listId)
    flash((await copyText(link)) ? 'Lien copié : collez-le dans un message.' : `Copie refusée. Le lien : ${link}`)
  }
  const deleteList = async () => {
    setConfirmDelete(false)
    try {
      for (const it of itemsRef.current) {
        markMine(`${listId}/${it.id}`)
        await run(it.id, () => api.remove(it.id))
      }
      markMine(`list/${listId}`)
      await store.removeList(listId)
      onBack()
    } catch (e) {
      onWriteError(e)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    if (!cleanName(draft)) {
      inputRef.current?.focus()
      return
    }
    add(draft)
    setDraft('')
    inputRef.current?.focus()
  }

  const all = useMemo(() => items ?? [], [items])
  const usedStores = STORES.filter((s) => all.some((i) => i.store === s.id))
  // « Je suis chez… » : les produits de ce magasin, et ceux qui s'achètent partout.
  const shown = useMemo(
    () =>
      [...all]
        .filter((i) => shop === 'tout' || i.store === shop || i.store === '')
        .sort((a, b) => b.addedAt - a.addedAt),
    [all, shop],
  )
  const qtyOf = (name) => all.find((i) => i.id === itemId(name))?.qty ?? 0

  const st = SYNC[status] ?? SYNC.connexion
  const canWrite = !readOnly
  const total = all.length
  const fresh = me ? all.filter((i) => isNewItem(i, me, seen) || newNotes(i, me, seen).length).length : 0

  return (
    <div className="app">
      <claude-header className="bar">
        <button type="button" className="barbtn back" onClick={onBack}>
          <Icon name="back" size={18} stroke={2.4} />
          <span>Listes</span>
        </button>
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
            <div className="brand-text">
              {editingName ? (
                <form className="rename" onSubmit={saveName}>
                  <label className="sr" htmlFor="list-name">
                    Nom de la liste
                  </label>
                  <input
                    id="list-name"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onBlur={saveName}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => e.key === 'Escape' && setEditingName(false)}
                    maxLength={50}
                    autoFocus
                    enterKeyHint="done"
                  />
                </form>
              ) : (
                <h1>
                  <button
                    type="button"
                    className="title-btn"
                    onClick={startRename}
                    disabled={!canWrite || !list}
                    aria-label={`Renommer la liste ${list?.name ?? ''}`}
                  >
                    <span>{list ? list.name : 'Liste…'}</span>
                    {canWrite && list && <Icon name="pen" size={18} stroke={2.2} />}
                  </button>
                </h1>
              )}
              <p className="sum">
                {list?.createdAt ? `Créée le ${longDate(list.createdAt)} · ` : ''}
                {items === null
                  ? 'chargement…'
                  : total === 0
                    ? 'aucun produit'
                    : `${total} produit${total > 1 ? 's' : ''} à prendre`}
                {fresh > 0 && <em className="fresh">{fresh} nouveau{fresh > 1 ? 'x' : ''}</em>}
              </p>
            </div>
          </div>

          <div className="list-tools">
            <div className="seg" role="radiogroup" aria-label="Statut de la liste">
              {STATUSES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="radio"
                  aria-checked={list?.status === s.id}
                  className={`${s.tone}${list?.status === s.id ? ' on' : ''}`}
                  disabled={!canWrite || !list}
                  onClick={() => chooseStatus(s.id)}
                >
                  <span className="seg-label">
                    <i aria-hidden="true" />
                    {s.label}
                  </span>
                  <small>{s.hint}</small>
                </button>
              ))}
            </div>
            <button type="button" className="link-btn" onClick={copyLink}>
              <Icon name="link" size={18} stroke={2.2} />
              Copier le lien
            </button>
          </div>

          <form className="add" onSubmit={submit}>
            <label className="sr" htmlFor="draft">
              Produit à ajouter
            </label>
            <input
              id="draft"
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ajouter un produit…"
              autoComplete="off"
              enterKeyHint="done"
              maxLength={60}
              disabled={!canWrite}
            />
            <button type="submit" className="go" disabled={!canWrite} aria-label="Ajouter le produit">
              <Icon name="plus" size={26} stroke={3} />
            </button>
          </form>
        </div>
      </header>

      <section className="wrap quick-card" aria-label="Raccourcis">
        {SHORTCUTS.map((section) => (
          <div key={section.title} className="quick-sec">
            <h2 className="label">
              {section.title} <span>un tap = un produit</span>
            </h2>
            <div className="quick">
              {section.items.map((sc) => {
                const q = qtyOf(sc.name)
                return (
                  <button
                    key={sc.name}
                    type="button"
                    className={q ? 'tile has' : 'tile'}
                    disabled={!canWrite}
                    onClick={() => add(sc.name)}
                    aria-label={`Ajouter ${sc.name}`}
                  >
                    <Veg kind={sc.veg} size={40} />
                    <span className="tile-name">{sc.name}</span>
                    {q > 0 && <b>×{q}</b>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="wrap">
        <Messages store={store} readOnly={readOnly} />
      </section>

      <main className="wrap list">
        {status === 'lent' && (
          <p className="note">La liste met du temps à répondre : ce qui s'affiche n'est peut-être pas à jour.</p>
        )}
        {status === 'erreur' && (
          <p className="note bad">Connexion perdue : rechargez la page pour voir la liste à jour.</p>
        )}
        {readOnly && (
          <p className="note bad">
            Vous voyez la liste mais ne pouvez pas la modifier. Le propriétaire doit vous inviter comme
            Éditeur.
          </p>
        )}

        {items === null ? (
          <div className="skeleton" aria-busy="true">
            <span />
            <span />
            <span />
          </div>
        ) : total === 0 ? (
          <Guide status={list?.status} canWrite={canWrite} onRename={startRename} onDone={() => chooseStatus('faite')} />
        ) : (
          <section className="group">
            <h2>
              <span className="gname">Produits</span>
              <span className="gcount">{shown.length}</span>
            </h2>
            {usedStores.length > 0 && (
              <div className="shop" role="radiogroup" aria-label="Je suis chez">
                <span>Je suis chez</span>
                {[{ id: 'tout', label: 'Tout voir', color: '#7a706b' }, ...usedStores].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={shop === s.id}
                    className={shop === s.id ? 'chip on' : 'chip'}
                    style={{ '--c': s.color }}
                    onClick={() => setShop(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
            <ul>
              {shown.map((it) => {
                const gone = leaving.has(it.id)
                const veg = vegFor(it.name)
                const last = it.notes[it.notes.length - 1]
                const isNew = isNewItem(it, me, seen)
                const unreadNotes = newNotes(it, me, seen).length
                const s = storeOf(it.store)
                return (
                  <li key={it.id} className={gone ? 'row gone' : 'row'} style={{ '--c': s.color }}>
                    <button
                      type="button"
                      className="check"
                      disabled={!canWrite}
                      onClick={() => buy(it)}
                      aria-label={`Acheté : ${it.name}`}
                    >
                      <Icon name="check" size={24} stroke={3} />
                    </button>
                    <button
                      type="button"
                      className="item"
                      onClick={() => openSheet(it.id)}
                      aria-label={`${it.name} : choisir le magasin ou commenter`}
                    >
                      {veg ? (
                        <Veg kind={veg} size={34} className="veg row-veg" />
                      ) : (
                        <span className="avatar" aria-hidden="true">
                          {it.name.charAt(0)}
                        </span>
                      )}
                      <span className="item-text">
                        <span className="name">
                          {it.name}
                          {isNew && <em className="new">nouveau</em>}
                        </span>
                        <span className="meta">
                          <span className={it.store ? 'where set' : 'where'}>
                            <StoreIcon id={it.store || 'partout'} size={14} />
                            {it.store ? s.label : 'n’importe où'}
                          </span>
                          {last && (
                            <span className={unreadNotes ? 'preview unread' : 'preview'}>
                              <Icon name="bubble" size={14} stroke={2.2} />
                              {it.notes.length > 1 && <b>{it.notes.length}</b>}
                              <span>{last.text}</span>
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                    <span className="qty">
                      {it.qty > 1 && (
                        <button
                          type="button"
                          disabled={!canWrite}
                          onClick={() => bump(it.id, -1)}
                          aria-label={`Un de moins : ${it.name}`}
                        >
                          <Icon name="minus" size={18} stroke={2.6} />
                        </button>
                      )}
                      {it.qty > 1 && <b>×{it.qty}</b>}
                      <button
                        type="button"
                        disabled={!canWrite}
                        onClick={() => bump(it.id, 1)}
                        aria-label={`Un de plus : ${it.name}`}
                      >
                        <Icon name="plus" size={18} stroke={2.6} />
                      </button>
                    </span>
                  </li>
                )
              })}
            </ul>
            {shown.length === 0 && <p className="shop-empty">Rien à prendre ici.</p>}
          </section>
        )}

        {total > 0 && (
          <p className="hint">
            Touchez un produit pour choisir son magasin ou lui laisser un commentaire. Touchez le rond quand il est
            dans le caddie : il disparaît pour vous deux.
          </p>
        )}

        {canWrite && list && (
          <div className="danger">
            {confirmDelete ? (
              <>
                <span>Supprimer « {list.name} » et ses produits pour vous deux ?</span>
                <button type="button" className="danger-yes" onClick={deleteList}>
                  Supprimer
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)}>
                  Garder
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)}>
                Supprimer cette liste
              </button>
            )}
          </div>
        )}
      </main>

      {sheetItem && (
        <Thread
          title={sheetItem.name}
          subtitle={`${sheetItem.qty > 1 ? `×${sheetItem.qty} · ` : ''}${sheetItem.store ? `chez ${storeOf(sheetItem.store).label}` : 'n’importe quel magasin'}`}
          icon={
            vegFor(sheetItem.name) ? (
              <Veg kind={vegFor(sheetItem.name)} size={40} />
            ) : (
              <span className="avatar big" style={{ '--c': storeOf(sheetItem.store).color }}>
                {sheetItem.name.charAt(0)}
              </span>
            )
          }
          extra={
            <div className="pick">
              <p>Où l’acheter ?</p>
              <div className="pick-row" role="radiogroup" aria-label="Magasin">
                {[ANYWHERE, ...STORES].map((s) => (
                  <button
                    key={s.id || 'partout'}
                    type="button"
                    role="radio"
                    aria-checked={sheetItem.store === s.id}
                    className={sheetItem.store === s.id ? 'spick on' : 'spick'}
                    style={{ '--c': s.color }}
                    disabled={!canWrite}
                    onClick={() => setStore(sheetItem.id, s.id)}
                  >
                    <StoreIcon id={s.id || 'partout'} size={18} />
                    {s.label}
                  </button>
                ))}
              </div>
              <p>Commentaires sur ce produit</p>
            </div>
          }
          notes={sheetItem.notes}
          me={me}
          names={names}
          suggestions={NOTE_SUGGEST}
          draft={noteDraft}
          setDraft={setNoteDraft}
          onSend={(text) => sendNote(sheetItem.id, text)}
          onClose={closeSheet}
          readOnly={readOnly}
          empty="Pas encore de commentaire. Précisez une marque, une taille, « bio si possible »…"
        />
      )}

      <div className="toast-zone" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.key}>
            {toast.veg && <Veg kind={toast.veg} size={28} />}
            <span>{toast.text}</span>
            {toast.undo && (
              <button type="button" onClick={toast.undo}>
                Annuler
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Liste encore vide : les trois étapes, pour ne pas se perdre.
function Guide({ status, canWrite, onRename, onDone }) {
  if (status === 'faite') {
    return (
      <div className="empty">
        <Veg kind="tomate" size={56} />
        <p className="empty-title">Courses faites</p>
        <p>Tout est acheté. Créez une nouvelle liste depuis l’accueil pour la prochaine fois.</p>
      </div>
    )
  }
  return (
    <section className="guide" aria-label="Comment faire une liste">
      <h2>Votre liste en 3 étapes</h2>
      <ol>
        <li>
          <b>1</b>
          <div>
            <strong>Donnez-lui un nom</strong>
            <p>Touchez le titre en haut pour le changer : « Courses de la semaine », « Repas de dimanche »…</p>
            {canWrite && (
              <button type="button" onClick={onRename}>
                Renommer
              </button>
            )}
          </div>
        </li>
        <li>
          <b>2</b>
          <div>
            <strong>Ajoutez les produits</strong>
            <p>
              Tapez-les en haut ou touchez un raccourci. Touchez ensuite un produit pour choisir son magasin ou lui
              laisser un commentaire.
            </p>
          </div>
        </li>
        <li>
          <b>3</b>
          <div>
            <strong>Validez, puis cochez</strong>
            <p>
              Passez la liste en « Validée » quand elle est prête. Pendant les courses, touchez le rond de chaque
              produit mis dans le caddie.
            </p>
          </div>
        </li>
      </ol>
      {status === 'validee' && canWrite && (
        <button type="button" className="done-btn" onClick={onDone}>
          <Icon name="check" size={20} stroke={3} />
          Marquer « Courses faites »
        </button>
      )}
    </section>
  )
}
