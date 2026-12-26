import { useEffect, useRef, useState } from 'react'
import { Icon, Logo, Veg } from './icons.jsx'
import { hashCode, newSalt } from './lock.js'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const MIN = 4
const MAX = 8

// Écran à code : saisie, ou choix d'un code par le propriétaire.
export default function Lock({ lock, owner, store, onUnlock }) {
  const [mode, setMode] = useState(lock ? 'enter' : 'new') // enter | new | confirm
  const [code, setCode] = useState('')
  const [first, setFirst] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [shake, setShake] = useState(0)
  const [fails, setFails] = useState(0)
  const [until, setUntil] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  // Le code a été choisi ou changé sur l'autre téléphone.
  useEffect(() => {
    if (lock && mode === 'enter') return
    if (!lock && mode === 'enter') setMode('new')
  }, [lock, mode])

  const blocked = now < until
  useEffect(() => {
    if (!until) return undefined
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [until])

  const waiting = !lock && owner === false
  const max = mode === 'enter' && lock?.len ? lock.len : MAX

  const fail = (text) => {
    setShake((s) => s + 1)
    setCode('')
    setMsg(text)
  }

  async function submit(value = code) {
    if (busy || blocked || waiting) return
    if (mode === 'enter') {
      if (!value) return
      setBusy(true)
      let token = null
      try {
        const hash = await hashCode(value, lock.salt)
        // Le serveur vérifie le code ; dans l'artefact et en local, on compare ici.
        token = store.unlock ? await store.unlock(hash) : hash === lock.hash ? hash : null
      } catch (e) {
        setBusy(false)
        if (e?.code === 'too_many') {
          setUntil(Date.now() + 60000)
          setNow(Date.now())
          fail('Trop d’essais : patientez quelques minutes.')
        } else fail('Code non vérifié : vérifiez la connexion.')
        return
      }
      setBusy(false)
      if (token) {
        onUnlock(token)
        return
      }
      const f = fails + 1
      setFails(f)
      if (f % 5 === 0) {
        setUntil(Date.now() + 30000)
        setNow(Date.now())
        fail('Trop d’essais : patientez 30 secondes.')
      } else fail('Code incorrect')
      return
    }
    if (value.length < MIN) {
      setMsg(`Au moins ${MIN} chiffres`)
      return
    }
    if (mode === 'new') {
      setFirst(value)
      setCode('')
      setMsg('')
      setMode('confirm')
      return
    }
    if (value !== first) {
      setFirst('')
      setMode('new')
      fail('Les deux codes sont différents. Recommencez.')
      return
    }
    setBusy(true)
    try {
      const salt = newSalt()
      const hash = await hashCode(value, salt)
      const token = await store.setLock({ salt, hash, len: value.length, updatedAt: Date.now() })
      onUnlock(token ?? hash)
    } catch (e) {
      setBusy(false)
      setFirst('')
      setMode(lock ? 'enter' : 'new')
      fail(
        e?.code === 'invalid_argument'
          ? 'Seul le propriétaire de la liste peut choisir le code.'
          : 'Code non enregistré : vérifiez la connexion.',
      )
    }
  }

  const press = (d) => {
    if (busy || blocked || waiting) return
    setMsg('')
    const next = code.length < max ? code + d : code
    setCode(next)
    // Code connu de longueur fixe : on valide dès le dernier chiffre.
    if (mode === 'enter' && lock?.len && next.length === lock.len) submit(next)
  }
  const back = () => setCode((c) => c.slice(0, -1))

  // Clavier physique (ordinateur).
  const handlers = useRef({})
  handlers.current = { press, back, submit }
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[0-9]$/.test(e.key)) handlers.current.press(e.key)
      else if (e.key === 'Backspace') handlers.current.back()
      else if (e.key === 'Enter') handlers.current.submit()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const title = waiting
    ? 'Liste bientôt protégée'
    : mode === 'enter'
      ? 'Entrez le code'
      : mode === 'confirm'
        ? 'Confirmez le code'
        : lock
          ? 'Nouveau code'
          : 'Protégez la liste'
  const sub = waiting
    ? 'Le propriétaire de la liste doit d’abord choisir un code.'
    : mode === 'enter'
      ? 'Il n’est demandé qu’une fois sur cet appareil.'
      : mode === 'confirm'
        ? 'Tapez-le une seconde fois.'
        : `Choisissez un code de ${MIN} à ${MAX} chiffres, à partager avec la personne qui fait les courses avec vous.`

  const dots = mode === 'enter' && lock?.len ? lock.len : Math.max(MIN, code.length)

  return (
    <div className="lock">
      <claude-header className="bar">
        <span className="sync">
          <Icon name="lock" size={15} stroke={2.4} />
          Liste protégée
        </span>
      </claude-header>

      <div className="lock-art" aria-hidden="true">
        <Veg kind="tomate" size={88} className="v1" />
        <Veg kind="carotte" size={96} className="v2" />
        <Veg kind="courgette" size={92} className="v3" />
        <Veg kind="oignon" size={70} className="v4" />
      </div>

      <main className="lock-box">
        <Logo size={64} animated />
        <h1>{title}</h1>
        <p className="lock-sub">{sub}</p>

        {!waiting && (
          <>
            <div className="dots" key={shake} data-shake={shake > 0 || undefined} aria-label={`${code.length} chiffre(s) saisi(s)`}>
              {Array.from({ length: dots }, (_, i) => (
                <i key={i} className={i < code.length ? 'on' : ''} />
              ))}
            </div>
            <p className="lock-msg" role="alert">
              {blocked ? `Réessayez dans ${Math.ceil((until - now) / 1000)} s` : msg}
            </p>

            <div className="pad">
              {KEYS.map((k) => (
                <button key={k} type="button" onClick={() => press(k)} disabled={busy || blocked}>
                  {k}
                </button>
              ))}
              <button type="button" className="ghost" onClick={back} disabled={!code} aria-label="Effacer un chiffre">
                <Icon name="back" size={26} stroke={1.9} />
              </button>
              <button type="button" onClick={() => press('0')} disabled={busy || blocked}>
                0
              </button>
              <button
                type="button"
                className="ok"
                onClick={() => submit()}
                disabled={busy || blocked || code.length < (mode === 'enter' ? 1 : MIN)}
                aria-label="Valider le code"
              >
                {busy ? <span className="spin" /> : <Icon name="check" size={28} stroke={3} />}
              </button>
            </div>
          </>
        )}

        {mode === 'enter' && owner === true && (
          <button type="button" className="link" onClick={() => (setMode('new'), setCode(''), setMsg(''))}>
            Code oublié ? En choisir un nouveau
          </button>
        )}
        {mode !== 'enter' && lock && (
          <button type="button" className="link" onClick={() => (setMode('enter'), setCode(''), setFirst(''), setMsg(''))}>
            Annuler
          </button>
        )}
      </main>
    </div>
  )
}
