import { useEffect, useRef } from 'react'
import { Icon } from './icons.jsx'

function when(at) {
  if (!at) return ''
  const d = new Date(at)
  const now = new Date()
  const hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === now.toDateString()) return hm
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `hier ${hm}`
  return `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} ${hm}`
}

// Fil de commentaires en panneau du bas : celui d'un article, ou les messages.
export default function Thread({
  title,
  subtitle,
  icon,
  notes,
  me,
  names,
  suggestions,
  draft,
  setDraft,
  onSend,
  onClose,
  readOnly,
  empty,
  extra,
  placeholder = 'Écrire un commentaire…',
  label = 'Votre commentaire',
}) {
  const inputRef = useRef(null)
  const endRef = useRef(null)

  // Sur ordinateur on place le curseur ; sur téléphone on n'ouvre pas le
  // clavier d'office, pour laisser lire le fil.
  useEffect(() => {
    if (window.matchMedia?.('(hover: hover)').matches) inputRef.current?.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [notes.length])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [])

  const send = (text) => {
    const t = String(text).replace(/\s+/g, ' ').trim().slice(0, 300)
    if (t) onSend(t)
  }
  const submit = (e) => {
    e.preventDefault()
    if (!draft.trim()) return
    send(draft)
    setDraft('')
    inputRef.current?.focus()
  }

  return (
    <div className="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <header className="sheet-head">
          {icon}
          <div className="sheet-titles">
            <h2 id="sheet-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="x" onClick={onClose} aria-label="Fermer">
            <Icon name="close" />
          </button>
        </header>
        {extra}

        <div className="thread">
          {notes.length === 0 && <p className="thread-empty">{empty}</p>}
          {notes.map((n) => {
            const mine = Boolean(me) && n.by === me
            const who = mine ? 'Vous' : names[n.by]
            return (
              <div key={n.id} className={mine ? 'msg mine' : 'msg'}>
                <p>{n.text}</p>
                <span>
                  {who ? `${who} · ` : ''}
                  {when(n.at)}
                </span>
              </div>
            )
          })}
          <div ref={endRef} />
        </div>

        {readOnly ? (
          <p className="thread-empty">Lecture seule : vous ne pouvez pas écrire ici.</p>
        ) : (
          <>
            <div className="suggest">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
            <form className="compose" onSubmit={submit}>
              <label className="sr" htmlFor="note">
                {label}
              </label>
              <input
                id="note"
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={placeholder}
                maxLength={300}
                autoComplete="off"
                enterKeyHint="send"
              />
              <button type="submit" aria-label="Envoyer" disabled={!draft.trim()}>
                <Icon name="send" />
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  )
}
