import { useEffect, useState } from 'react'
import Intro, { INTRO_KEY } from './Intro.jsx'
import PromoVideo from './PromoVideo.jsx'
import Lock from './Lock.jsx'
import { Icon, Logo } from './icons.jsx'
import { loadPref, savePref } from './lists.js'
import { forget, readLock, remember, remembered } from './lock.js'
import Shell from './Shell.jsx'
import { connect } from './store.js'

// Pourquoi la liste n'est pas joignable : un message par cause, pour que le
// diagnostic se lise sur la page.
const FAILURES = {
  server: 'Le serveur de la liste ne répond pas : vérifiez la connexion, puis rechargez la page.',
  claude: 'La liste n’est pas joignable ici : ouvrez-la depuis claude.ai, en étant connecté·e.',
}

// Porte d'entrée : présentation (une fois par appareil), connexion à la base,
// puis code, prénom et les listes.
export default function Root({ initial }) {
  const [store, setStore] = useState(undefined) // undefined : connexion ; { failed } : indisponible
  const [lock, setLock] = useState(undefined) // undefined : inconnu ; null : pas encore de code
  const [owner, setOwner] = useState(null)
  const [unlocked, setUnlocked] = useState(() => remembered())
  const [slow, setSlow] = useState(false)
  const [name, setName] = useState(undefined) // undefined : inconnu ; '' : à demander
  // false : pas de présentation ; true : depuis le début ; 'install' : la scène d'installation.
  const [intro, setIntro] = useState(() => loadPref(INTRO_KEY, '') !== '1')
  // Vidéo de promotion au démarrage ; spot animé si elle ne se charge pas.
  const [noVideo, setNoVideo] = useState(() => Boolean(window.claude))

  useEffect(() => {
    let alive = true
    connect().then((s) => alive && setStore(s))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!store || store.failed) return undefined
    const timer = setTimeout(() => setSlow(true), 10000)
    const stop = store.watchLock(
      (raw) => {
        clearTimeout(timer)
        setSlow(false)
        setLock(readLock(raw))
      },
      () => {
        clearTimeout(timer)
        setSlow(true)
      },
    )
    store.isOwner().then(setOwner, () => setOwner(null))
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [store])

  const screen = pickScreen()
  // Rouverte depuis l'accueil, la présentation se pose par-dessus les listes ;
  // à la première ouverture, elle passe avant tout (le code, le prénom).
  const replay = screen.type === Shell
  const ready = Boolean(unlocked) && (lock === undefined || lock?.hash === unlocked)
  const finish = replay || ready ? 'C’est parti' : 'Entrer le code'
  const endIntro = () => {
    savePref(INTRO_KEY, '1')
    setIntro(false)
  }
  return (
    <>
      {(!intro || replay) && screen}
      {intro && (intro === true && !noVideo ? (
        <PromoVideo finish={finish} onDone={endIntro} onFail={() => setNoVideo(true)} />
      ) : (
        <Intro start={typeof intro === 'string' ? intro : undefined} finish={finish} onDone={endIntro} />
      ))}
    </>
  )

  function pickScreen() {
    const reason = store?.failed
    if (reason) return <Splash bad text={FAILURES[reason] ?? FAILURES.server} />
    if (store === undefined || lock === undefined) {
      return <Splash text={slow ? 'La liste met du temps à répondre…' : 'Ouverture de la liste…'} />
    }
    const open = lock !== null && unlocked === lock.hash
    if (!open) {
      return (
        <Lock
          lock={lock}
          owner={owner}
          store={store}
          onUnlock={(hash) => {
            remember(hash)
            setUnlocked(hash)
          }}
        />
      )
    }
    // Site autonome : chaque appareil donne son prénom une fois, pour signer ses
    // messages et ses changements auprès de l'autre.
    if (store.myName && name !== 'ok') return <AskName store={store} known={name} onKnown={setName} />
    return (
      <Shell
        store={store}
        initial={initial}
        onLock={() => {
          forget()
          setUnlocked(null)
        }}
        onHelp={(scene) => setIntro(typeof scene === 'string' ? scene : true)}
      />
    )
  }
}

function Splash({ text, bad }) {
  return (
    <div className="splash">
      <Logo size={72} animated />
      <p className={bad ? 'bad' : ''}>{text}</p>
    </div>
  )
}

function AskName({ store, known, onKnown }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (known !== undefined) return undefined
    let alive = true
    store.myName().then(
      (n) => alive && onKnown(n ? 'ok' : ''),
      () => alive && onKnown(''),
    )
    return () => {
      alive = false
    }
  }, [store, known, onKnown])

  if (known === undefined) return <Splash text="Ouverture de la liste…" />

  async function save(e) {
    e.preventDefault()
    const clean = value.replace(/\s+/g, ' ').trim().slice(0, 30)
    if (!clean || busy) return
    setBusy(true)
    try {
      await store.setMyName(clean)
      onKnown('ok')
    } catch {
      setBusy(false)
      setError('Prénom non enregistré : vérifiez la connexion.')
    }
  }

  return (
    <div className="lock">
      <main className="lock-box">
        <Logo size={64} animated />
        <h1>Votre prénom</h1>
        <p className="lock-sub">Il signe vos messages et vos changements auprès de l’autre personne.</p>
        <form className="add" onSubmit={save}>
          <label className="sr" htmlFor="my-name">
            Votre prénom
          </label>
          <input
            id="my-name"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Prénom"
            autoComplete="given-name"
            enterKeyHint="done"
            maxLength={30}
            autoFocus
          />
          <button type="submit" className="go" disabled={busy || !value.trim()} aria-label="Valider le prénom">
            <Icon name="check" size={26} stroke={3} />
          </button>
        </form>
        <p className="lock-msg" role="alert">
          {error}
        </p>
      </main>
    </div>
  )
}
