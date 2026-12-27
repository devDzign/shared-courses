import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ANYWHERE, cleanName, SHORTCUTS, STORES, storeOf, toItem } from './catalog.js'
import { Icon, StoreIcon, Veg, vegFor } from './icons.jsx'
import { cleanTitle, copyText, euros, listLink, parseEuros, STATUSES, statusOf } from './lists.js'
import Messages from './Messages.jsx'
import { announce, diffItems, isNewItem, markMine, markSeen, newNotes, seenAt } from './notify.js'
import { useMe, useNames } from './people.js'
import Sheet from './Sheet.jsx'
import { itemId, newId } from './store.js'
import Sync from './Sync.jsx'
import Thread from './Thread.jsx'

const NOTE_SUGGEST = ['Bio si possible', 'Le moins cher', 'Gros format', 'Pas trouvé ici']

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
  const [panel, setPanel] = useState(null) // null | 'menu' | 'status' | 'paid'
  const [boughtOpen, setBoughtOpen] = useState(false)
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

  // Prénoms : auteurs des commentaires et des produits ajoutés (« Nouveau · Sam »).
  const names = useNames(
    store,
    (items ?? []).flatMap((i) => [i.by, ...i.notes.map((n) => n.by)]),
    me,
  )

  // iPhone : le champ d'ajout fixé en bas reste au-dessus du clavier.
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    const root = document.documentElement
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      root.style.setProperty('--kb', `${Math.round(kb)}px`)
    }
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    update()
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
      root.style.removeProperty('--kb')
    }
  }, [])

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
        // Déjà acheté : il revient dans la liste, pour une unité.
        if (cur?.boughtAt) {
          const back = { qty: 1, boughtAt: null, boughtBy: null, addedAt: Date.now(), by }
          await api.update(id, back)
          patchRef((all) => all.map((i) => (i.id === id ? { ...i, ...back, boughtAt: 0, boughtBy: '' } : i)))
          flash(`Remis dans la liste : ${cur.name}`, null, vegFor(cur.name))
          return
        }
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

  // Remettre dans la liste un article du caddie.
  const unbuy = useCallback(
    (item) => {
      if (readOnly) return
      const by = meRef.current ?? ''
      run(item.id, async () => {
        await api.update(item.id, { boughtAt: null, boughtBy: null, by })
        patchRef((all) => all.map((i) => (i.id === item.id ? { ...i, boughtAt: 0, boughtBy: '', by } : i)))
      }).catch(onWriteError)
    },
    [api, readOnly, run, onWriteError],
  )

  // Acheté : l'article passe dans « Dans le caddie » (il n'est plus supprimé).
  const buy = useCallback(
    (item) => {
      if (readOnly || buyTimers.current.has(item.id)) return
      setLeaving((s) => new Set(s).add(item.id))
      const timer = setTimeout(
        () => {
          buyTimers.current.delete(item.id)
          const mark = { boughtAt: Date.now(), boughtBy: meRef.current ?? '' }
          run(item.id, async () => {
            await api.update(item.id, mark)
            patchRef((all) => all.map((i) => (i.id === item.id ? { ...i, ...mark } : i)))
          })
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
          unbuy(item)
        },
        vegFor(item.name),
      )
    },
    [readOnly, run, api, flash, onWriteError, unbuy],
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
    // Courses faites : on propose de noter le total du ticket.
    if (id === 'faite' && !list.paid) setPanel('paid')
  }
  const savePaid = (cents) => {
    writeList({ paid: cents, paidBy: meRef.current ?? '', paidAt: Date.now() })
    flash(cents ? `Total payé : ${euros(cents)}` : 'Total payé effacé')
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

  const everything = useMemo(() => items ?? [], [items])
  // À prendre, et déjà dans le caddie (le plus récent d'abord).
  const all = useMemo(() => everything.filter((i) => !i.boughtAt), [everything])
  const bought = useMemo(
    () => everything.filter((i) => i.boughtAt).sort((a, b) => b.boughtAt - a.boughtAt),
    [everything],
  )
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

  const canWrite = !readOnly
  const total = all.length
  const fresh = me ? all.filter((i) => isNewItem(i, me, seen) || newNotes(i, me, seen).length).length : 0
  const s = statusOf(list?.status)
  const closePanel = () => {
    setPanel(null)
    setConfirmDelete(false)
  }

  return (
    <div className="app page-list">
      <claude-header className="bar">
        <button type="button" className="backlink" onClick={onBack}>
          <Icon name="left" size={24} stroke={2.4} />
          Mes listes
        </button>
        <span className="spacer" />
        <Sync status={status} />
        <button type="button" className="ibtn" onClick={copyLink} aria-label="Copier le lien de la liste">
          <Icon name="share" size={22} stroke={2} />
        </button>
        <button type="button" className="ibtn" onClick={() => setPanel('menu')} aria-label="Plus d’options">
          <Icon name="more" size={24} stroke={2} />
        </button>
      </claude-header>

      <header className="wrap head">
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
              {list ? list.name : 'Liste…'}
            </button>
          </h1>
        )}
        <div className="head-meta">
          <button
            type="button"
            className={`pill ${s.tone}`}
            onClick={() => setPanel('status')}
            disabled={!canWrite || !list}
            aria-label={`Statut : ${s.label}. Changer`}
          >
            <i aria-hidden="true" />
            {s.label}
            <Icon name="down" size={16} stroke={2.4} />
          </button>
          <span>
            {items === null ? 'Chargement…' : total === 0 ? 'Aucun produit' : `${total} produit${total > 1 ? 's' : ''}`}
          </span>
          {fresh > 0 && (
            <span className="fresh-tag">
              {fresh} nouveau{fresh > 1 ? 'x' : ''}
            </span>
          )}
        </div>
        {list && (list.paid > 0 || bought.length > 0 || list.status !== 'a-valider') && (
          <button
            type="button"
            className={list.paid ? 'paid-btn set' : 'paid-btn'}
            onClick={() => setPanel('paid')}
            disabled={!canWrite}
          >
            <span>Total payé</span>
            <b>{list.paid ? euros(list.paid) : 'Saisir'}</b>
            <Icon name="chev" size={18} />
          </button>
        )}
      </header>

      {usedStores.length > 0 && (
        <div className="wrap">
          <div className="chips" role="radiogroup" aria-label="Je suis chez">
            <span className="chips-label">Je suis chez</span>
            {[{ id: 'tout', label: 'Tout', color: 'var(--ink)' }, ...usedStores].map((st) => (
              <button
                key={st.id}
                type="button"
                role="radio"
                aria-checked={shop === st.id}
                className={`chip${st.id === 'tout' ? '' : ' store'}${shop === st.id ? ' on' : ''}`}
                style={{ '--c': st.color }}
                onClick={() => setShop(st.id)}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <main className="wrap list">
        {status === 'lent' && (
          <p className="note">La liste met du temps à répondre : ce qui s'affiche n'est peut-être pas à jour.</p>
        )}
        {status === 'erreur' && (
          <p className="note bad">Connexion perdue : rechargez la page pour voir la liste à jour.</p>
        )}
        {readOnly && (
          <p className="note bad">
            Vous voyez la liste mais ne pouvez pas la modifier. Le propriétaire doit vous inviter comme Éditeur.
          </p>
        )}

        {items === null ? (
          <div className="skeleton" aria-busy="true">
            <span />
            <span />
            <span />
          </div>
        ) : total === 0 && bought.length === 0 ? (
          <Guide status={list?.status} canWrite={canWrite} onRename={startRename} onDone={() => chooseStatus('faite')} />
        ) : total === 0 ? (
          <div className="all-bought">
            <Icon name="check" size={22} stroke={3} />
            <div>
              <strong>{list?.status === 'faite' ? 'Courses faites' : 'Tout est dans le caddie'}</strong>
              <p>
                {list?.status === 'faite'
                  ? 'Les articles achetés restent ci-dessous.'
                  : 'Passez la liste en « Courses faites » et notez le total payé.'}
              </p>
            </div>
            {list?.status !== 'faite' && canWrite && (
              <button type="button" className="btn primary" onClick={() => chooseStatus('faite')}>
                Terminer
              </button>
            )}
          </div>
        ) : (
          <ul className="group items">
            {shown.map((it) => {
              const gone = leaving.has(it.id)
              const veg = vegFor(it.name)
              const last = it.notes[it.notes.length - 1]
              const isNew = isNewItem(it, me, seen)
              const unreadNotes = newNotes(it, me, seen).length
              const st = storeOf(it.store)
              return (
                <li key={it.id} className={gone ? 'row gone' : 'row'} style={{ '--c': st.color }}>
                  <button
                    type="button"
                    className="check"
                    disabled={!canWrite}
                    onClick={() => buy(it)}
                    aria-label={`Acheté : ${it.name}`}
                  >
                    <Icon name="check" size={18} stroke={3.2} />
                  </button>
                  <button
                    type="button"
                    className="item"
                    onClick={() => openSheet(it.id)}
                    aria-label={`${it.name}${it.qty > 1 ? ` ×${it.qty}` : ''} : quantité, magasin et commentaires`}
                  >
                    {veg ? (
                      <Veg kind={veg} size={32} className="veg row-veg" />
                    ) : (
                      <span className="avatar" aria-hidden="true">
                        {it.name.charAt(0)}
                      </span>
                    )}
                    <span className="item-text">
                      <span className="name">{it.name}</span>
                      <span className="meta">
                        <span className={it.store ? 'tag' : 'tag any'}>
                          <StoreIcon id={it.store || 'partout'} size={13} />
                          {it.store ? st.label : 'Peu importe'}
                        </span>
                        {isNew && <em className="new">{names[it.by] ? `Nouveau · ${names[it.by]}` : 'Nouveau'}</em>}
                        {last && (
                          <span className={unreadNotes ? 'preview unread' : 'preview'}>
                            <Icon name="bubble" size={13} stroke={2.2} />
                            {it.notes.length > 1 && <b>{it.notes.length}</b>}
                            <span>{last.text}</span>
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                  {it.qty > 1 && <Qty item={it} canWrite={canWrite} bump={bump} />}
                </li>
              )
            })}
            {shown.length === 0 && <li className="shop-empty">Rien à prendre ici.</li>}
          </ul>
        )}

        {bought.length > 0 && (
          <section className="bought">
            <button
              type="button"
              className="bought-head"
              aria-expanded={boughtOpen || total === 0}
              onClick={() => setBoughtOpen((o) => !o)}
            >
              <span>Dans le caddie</span>
              <small>
                {bought.length} article{bought.length > 1 ? 's' : ''}
              </small>
              <Icon name="down" size={18} stroke={2.4} />
            </button>
            {(boughtOpen || total === 0) && (
              <ul className="group">
                {bought.map((it) => (
                  <li key={it.id} className="row is-bought" style={{ '--c': storeOf(it.store).color }}>
                    <button
                      type="button"
                      className="check"
                      disabled={!canWrite}
                      onClick={() => unbuy(it)}
                      aria-label={`Remettre dans la liste : ${it.name}`}
                    >
                      <Icon name="check" size={18} stroke={3.2} />
                    </button>
                    <button type="button" className="item" onClick={() => openSheet(it.id)} aria-label={`${it.name} : fiche`}>
                      <span className="item-text">
                        <span className="name">
                          {it.name}
                          {it.qty > 1 && <span className="x-qty">×{it.qty}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {total > 0 && (
          <p className="hint">
            Touchez un produit pour sa quantité, son magasin ou un commentaire. Touchez le rond quand il est dans le
            caddie : il passe dans « Dans le caddie » pour vous deux.
          </p>
        )}
      </main>

      <Messages store={store} readOnly={readOnly} variant="fab" />

      <footer className="dock">
        <div className="dock-in">
          <div className="chips" aria-label="Raccourcis : un tap ajoute le produit">
            {SHORTCUTS.flatMap((section) => section.items).map((sc) => {
              const q = qtyOf(sc.name)
              return (
                <button
                  key={sc.name}
                  type="button"
                  className={q ? 'chip qchip has' : 'chip qchip'}
                  disabled={!canWrite}
                  onClick={() => add(sc.name)}
                  aria-label={`Ajouter ${sc.name}${q ? ` (déjà ×${q})` : ''}`}
                >
                  <Veg kind={sc.veg} size={26} />
                  {sc.name}
                  {q > 0 && <b>×{q}</b>}
                </button>
              )
            })}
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
              <Icon name="plus" size={26} stroke={2.8} />
            </button>
          </form>
        </div>
      </footer>

      {panel === 'status' && list && (
        <Sheet title="Statut de la liste" onClose={closePanel}>
          <div className="sheet-body">
            <ul className="menu" role="radiogroup" aria-label="Statut de la liste">
              {STATUSES.map((opt) => (
                <li key={opt.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={list.status === opt.id}
                    className={`status-opt ${opt.tone}`}
                    onClick={() => {
                      chooseStatus(opt.id)
                      closePanel()
                    }}
                  >
                    <span>
                      <i aria-hidden="true" />
                      {opt.label}
                    </span>
                    <small>{opt.hint}</small>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </Sheet>
      )}

      {panel === 'menu' && (
        <Sheet title={list?.name ?? 'Liste'} onClose={closePanel}>
          <div className="sheet-body">
            <ul className="menu">
              {canWrite && list && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      closePanel()
                      startRename()
                    }}
                  >
                    <Icon name="pen" size={20} />
                    Renommer
                  </button>
                </li>
              )}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    closePanel()
                    copyLink()
                  }}
                >
                  <Icon name="link" size={20} />
                  Copier le lien
                </button>
              </li>
              <li>
                <button type="button" onClick={onLock}>
                  <Icon name="lock" size={20} />
                  Verrouiller
                </button>
              </li>
              {canWrite && list && (
                <li>
                  <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>
                    <Icon name="trash" size={20} />
                    Supprimer la liste
                  </button>
                </li>
              )}
            </ul>
            {confirmDelete && list && (
              <div className="confirm" role="alert">
                <p>Supprimer « {list.name} » et ses produits pour vous deux ?</p>
                <div>
                  <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                    Garder
                  </button>
                  <button type="button" className="btn danger" onClick={deleteList}>
                    Supprimer
                  </button>
                </div>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {panel === 'paid' && list && (
        <PaidSheet
          paid={list.paid}
          onSave={(cents) => {
            savePaid(cents)
            closePanel()
          }}
          onClose={closePanel}
        />
      )}

      {sheetItem && (
        <Thread
          title={sheetItem.name}
          subtitle={`${sheetItem.boughtAt ? 'Dans le caddie · ' : ''}${sheetItem.store ? `Chez ${storeOf(sheetItem.store).label}` : 'N’importe quel magasin'}`}
          icon={
            vegFor(sheetItem.name) ? (
              <Veg kind={vegFor(sheetItem.name)} size={44} />
            ) : (
              <span className="avatar big" style={{ '--c': storeOf(sheetItem.store).color }}>
                {sheetItem.name.charAt(0)}
              </span>
            )
          }
          extra={
            <div className="pick">
              <div className="pick-qty">
                <p>Quantité</p>
                <Qty item={sheetItem} canWrite={canWrite} bump={bump} always />
              </div>
              <p>Où l’acheter ?</p>
              <div className="pick-row" role="radiogroup" aria-label="Magasin">
                {[ANYWHERE, ...STORES].map((opt) => (
                  <button
                    key={opt.id || 'partout'}
                    type="button"
                    role="radio"
                    aria-checked={sheetItem.store === opt.id}
                    className={sheetItem.store === opt.id ? 'spick on' : 'spick'}
                    style={{ '--c': opt.color }}
                    disabled={!canWrite}
                    onClick={() => setStore(sheetItem.id, opt.id)}
                  >
                    <StoreIcon id={opt.id || 'partout'} size={18} />
                    {opt.label}
                  </button>
                ))}
              </div>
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

// Total du ticket de caisse, pour toute la liste.
function PaidSheet({ paid, onSave, onClose }) {
  const [value, setValue] = useState(paid ? (paid / 100).toFixed(2).replace('.', ',') : '')
  const [error, setError] = useState('')
  const save = (e) => {
    e.preventDefault()
    if (!value.trim()) return onSave(0)
    const cents = parseEuros(value)
    if (cents === null) setError('Montant non reconnu : par exemple 87,40')
    else onSave(cents)
  }
  return (
    <Sheet title="Total payé" subtitle="Le montant du ticket de caisse, pour toute la liste." onClose={onClose}>
      <div className="sheet-body">
        <form className="add" onSubmit={save}>
          <label className="sr" htmlFor="paid">
            Total payé en euros
          </label>
          <input
            id="paid"
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError('')
            }}
            placeholder="0,00 €"
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={12}
            autoFocus
          />
          <button type="submit" className="go" aria-label="Enregistrer le total">
            <Icon name="check" size={24} stroke={3} />
          </button>
        </form>
        {error && <p className="sheet-error">{error}</p>}
        {paid > 0 && (
          <button type="button" className="link" onClick={() => onSave(0)}>
            Effacer le total
          </button>
        )}
      </div>
    </Sheet>
  )
}

// « – 2 + » : sur la ligne dès 2, toujours dans la fiche produit.
function Qty({ item, canWrite, bump, always = false }) {
  return (
    <span className="qty">
      <button
        type="button"
        disabled={!canWrite || item.qty <= 1}
        onClick={() => bump(item.id, -1)}
        aria-label={`Un de moins : ${item.name}`}
      >
        <Icon name="minus" size={16} stroke={2.6} />
      </button>
      <b aria-label={`Quantité : ${item.qty}`}>{always ? item.qty : `×${item.qty}`}</b>
      <button type="button" disabled={!canWrite} onClick={() => bump(item.id, 1)} aria-label={`Un de plus : ${item.name}`}>
        <Icon name="plus" size={16} stroke={2.6} />
      </button>
    </span>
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
            <p>Touchez le titre pour le changer : « Courses de la semaine », « Repas de dimanche »…</p>
            {canWrite && (
              <button type="button" className="btn" onClick={onRename}>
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
              Tapez-les en bas ou touchez un raccourci. Touchez ensuite un produit pour choisir son magasin ou lui
              laisser un commentaire.
            </p>
          </div>
        </li>
        <li>
          <b>3</b>
          <div>
            <strong>Validez, puis cochez</strong>
            <p>
              Passez la liste en « Validée » (la pastille sous le titre) quand elle est prête. Pendant les courses, touchez le rond de chaque
              produit mis dans le caddie.
            </p>
          </div>
        </li>
      </ol>
      {status === 'validee' && canWrite && (
        <button type="button" className="btn primary done-btn" onClick={onDone}>
          <Icon name="check" size={20} stroke={3} />
          Marquer « Courses faites »
        </button>
      )}
    </section>
  )
}
