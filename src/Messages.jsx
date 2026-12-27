import { useCallback, useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { loadPref, savePref } from './lists.js'
import { notify, who } from './notify.js'
import { useMe, useNames } from './people.js'
import { MAX_MESSAGES, newId } from './store.js'
import Thread from './Thread.jsx'

const SEEN_KEY = 'liste-courses:messages-vus'
const SUGGEST = ['Je pars faire les courses', 'Courses faites', 'Tu passes à la boucherie ?', 'Besoin d’autre chose ?']

function toMessage(raw) {
  if (!raw || typeof raw.text !== 'string') return null
  return {
    id: raw.id,
    text: raw.text.slice(0, 300),
    by: typeof raw.by === 'string' ? raw.by : '',
    at: Number.isFinite(raw.at) ? raw.at : 0,
  }
}

// Bouton « Messages » et son fil : des mots entre vous deux, communs à toutes
// les listes. `variant` : « icon » (en-tête de l'accueil) ou « fab » (flottant,
// dans une liste). Le nombre de messages non lus s'y affiche.
export default function Messages({ store, readOnly, variant = 'fab' }) {
  const [messages, setMessages] = useState([])
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [seenAt, setSeenAt] = useState(() => Number(loadPref(SEEN_KEY, 0)) || 0)
  const ref = useRef([])
  const first = useRef(true)
  const me = useMe(store)
  const meRef = useRef(me)
  meRef.current = me
  const names = useNames(
    store,
    messages.map((m) => m.by),
    me,
  )

  useEffect(
    () =>
      store.watchMessages((list) => {
        const clean = list
          .map(toMessage)
          .filter(Boolean)
          .sort((a, b) => a.at - b.at)
        // Un message de l'autre s'annonce (pas ceux déjà là à l'ouverture).
        if (!first.current && meRef.current) {
          const known = new Set(ref.current.map((m) => m.id))
          for (const m of clean) {
            if (!known.has(m.id) && m.by && m.by !== meRef.current) {
              who(store, m.by).then((name) => notify({ title: `Message de ${name}`, text: m.text }))
            }
          }
        }
        first.current = false
        ref.current = clean
        setMessages(clean)
      }),
    [store],
  )

  const markSeen = () => {
    const now = Date.now()
    setSeenAt(now)
    savePref(SEEN_KEY, now)
  }

  // Au-delà de MAX_MESSAGES, l'auteur efface les plus anciens.
  const send = useCallback(
    async (text) => {
      setError('')
      try {
        await store.addMessage(newId(), { text, by: me ?? '', at: Date.now() })
        markSeen()
        const extra = ref.current.length - MAX_MESSAGES
        for (const old of ref.current.slice(0, Math.max(0, extra))) await store.removeMessage(old.id)
      } catch (e) {
        setError(e?.code === 'invalid_argument' ? 'Lecture seule : message refusé.' : 'Message non envoyé : vérifiez la connexion.')
      }
    },
    [store, me],
  )

  const close = useCallback(() => {
    markSeen()
    setOpen(false)
  }, [])

  const unread = messages.filter((m) => m.at > seenAt && (!me || m.by !== me)).length
  const label = unread ? `Messages, ${unread} non lu${unread > 1 ? 's' : ''}` : 'Messages'

  return (
    <>
      {variant === 'icon' ? (
        <button type="button" className="ibtn" onClick={() => setOpen(true)} aria-label={label}>
          <Icon name="bubble" size={22} stroke={2} />
          {unread > 0 && <b aria-hidden="true">{unread}</b>}
        </button>
      ) : (
        <button type="button" className="fab-msg" onClick={() => setOpen(true)} aria-label={label}>
          <Icon name="bubble" size={20} stroke={2.2} />
          Messages
          {unread > 0 && <b aria-hidden="true">{unread}</b>}
        </button>
      )}
      {open && (
        <Thread
          title="Messages"
          subtitle={error || 'Entre vous deux, en direct'}
          placeholder="Écrire un message…"
          label="Votre message"
          icon={
            <span className="sheet-ico">
              <Icon name="bubble" size={22} />
            </span>
          }
          notes={messages}
          me={me}
          names={names}
          suggestions={SUGGEST}
          draft={draft}
          setDraft={setDraft}
          onSend={send}
          onClose={close}
          readOnly={readOnly}
          empty="Aucun message pour l’instant. Écrivez le premier !"
        />
      )}
    </>
  )
}
