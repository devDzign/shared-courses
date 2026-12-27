import { useEffect, useRef, useState } from 'react'
import { Icon, Logo, Veg } from './icons.jsx'

// Spot de présentation : six scènes animées qui défilent seules (~20 s), sans
// fichier vidéo. Vu une fois par appareil, avant le code ; le bouton « ? » de
// l'accueil le relance. Tap à droite / à gauche : scène suivante / précédente ;
// appui long : pause. Mouvement réduit : pas de défilement automatique.
export const INTRO_KEY = 'liste-courses:presentation-vue'

const ALL = [
  { title: 'Nos courses', text: 'La liste de courses que vous partagez à deux.', Scene: Opening, ms: 3000 },
  { title: 'Vos courses, à deux', text: 'Une même liste sur vos deux téléphones, à jour en direct.', Scene: Together, ms: 3800 },
  { title: 'Ajoutez d’un tap', text: 'Un raccourci touché : le produit arrive chez l’autre aussitôt.', Scene: Add, ms: 3800 },
  { title: 'Au magasin, cochez', text: 'Le produit passe dans le caddie, pour vous deux.', Scene: Check, ms: 3800 },
  { title: 'Toujours au courant', text: 'Un ajout, un commentaire, une liste validée : l’autre est prévenu.', Scene: Notify, ms: 3800 },
  {
    id: 'install',
    title: 'Sur votre écran d’accueil',
    text: 'Dans Safari : Partager, puis « Sur l’écran d’accueil ». L’app s’ouvre comme les autres.',
    Scene: Install,
    ms: 5200,
  },
  { title: 'Nos courses, à deux.', text: 'Simple, partagé, en direct.', Scene: Closing, ms: 0 },
]

// Vidéo de promotion (public/promo.mp4, le spot enregistré) : envoyée comme
// fichier par la feuille de partage du téléphone, sinon ouverte dans un onglet.
export async function sharePromo() {
  try {
    const blob = await (await fetch('promo.mp4')).blob()
    const file = new File([blob], 'nos-courses.mp4', { type: 'video/mp4' })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Nos courses', text: 'Nos courses, la liste de courses à deux.' })
      return
    }
  } catch (e) {
    if (e?.name === 'AbortError') return
  }
  window.open('promo.mp4', '_blank', 'noopener')
}

// La scène d'installation ne sert ni dans l'app installée, ni dans claude.ai.
const installed = () =>
  window.claude || window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true

export default function Intro({ finish, onDone, start }) {
  const [SCENES] = useState(() => ALL.filter((sc) => sc.id !== 'install' || !installed()))
  const [index, setIndex] = useState(() => Math.max(0, SCENES.findIndex((sc) => sc.id === start)))
  const [paused, setPaused] = useState(false)
  const press = useRef(null)
  const last = index === SCENES.length - 1
  const { title, text, Scene } = SCENES[index]

  const go = (i) => setIndex(Math.max(0, Math.min(SCENES.length - 1, i)))

  // Clavier (ordinateur) : flèches, espace pour la pause, Échap pour passer.
  const keys = useRef({})
  keys.current = { index, onDone }
  useEffect(() => {
    const onKey = (e) => {
      const i = keys.current.index
      if (e.key === 'ArrowRight') go(i + 1)
      else if (e.key === 'ArrowLeft') go(i - 1)
      else if (e.key === ' ') setPaused((p) => !p)
      else if (e.key === 'Escape') keys.current.onDone()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Appui court : navigation selon le côté ; appui long : pause tant qu'on tient.
  const down = (e) => {
    press.current = { at: Date.now(), x: e.clientX, w: e.currentTarget.clientWidth }
    setPaused(true)
  }
  const up = () => {
    const p = press.current
    press.current = null
    setPaused(false)
    if (!p || Date.now() - p.at > 280) return
    go(p.x < p.w * 0.33 ? index - 1 : index + 1)
  }

  return (
    <div className="intro spot" role="dialog" aria-modal="true" aria-label="Présentation de Nos courses">
      <div className="spot-bars" aria-hidden="true">
        {SCENES.map((sc, i) => (
          <span key={sc.title} className={i < index ? 'past' : ''}>
            {i === index && (
              <i
                key={index}
                style={{ '--d': `${sc.ms || 600}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                onAnimationEnd={() => !last && go(index + 1)}
              />
            )}
          </span>
        ))}
      </div>
      <div className="intro-top">
        <span className="intro-brand">
          <Logo size={26} />
          Nos courses
        </span>
        {!last && (
          <button type="button" className="skip" onClick={onDone}>
            Passer
          </button>
        )}
      </div>

      <div
        className="spot-stage"
        onPointerDown={down}
        onPointerUp={up}
        onPointerCancel={() => ((press.current = null), setPaused(false))}
        onPointerLeave={() => press.current && ((press.current = null), setPaused(false))}
      >
        <section key={index} className="slide on" aria-live="polite">
          <Scene />
          <div>
            <h2>{title}</h2>
            <p>{text}</p>
          </div>
        </section>
      </div>

      <div className="intro-foot">
        <div className="intro-dots">
          <button type="button" className="spot-nav" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Scène précédente">
            <Icon name="left" size={20} stroke={2.4} />
          </button>
          <span className="spot-count">
            {index + 1} / {SCENES.length}
            {paused && ' · pause'}
          </span>
          <button type="button" className="spot-nav" onClick={() => go(index + 1)} disabled={last} aria-label="Scène suivante">
            <Icon name="chev" size={20} stroke={2.4} />
          </button>
        </div>
        {last ? (
          <>
            <button type="button" className="btn primary wide" onClick={onDone}>
              {finish}
            </button>
            {!window.claude && (
              <button type="button" className="spot-share" onClick={sharePromo}>
                <Icon name="share" size={16} stroke={2.2} />
                Partager la vidéo (20 s)
              </button>
            )}
          </>
        ) : (
          <button type="button" className="btn wide" onClick={() => setPaused((p) => !p)}>
            {paused ? 'Reprendre' : 'Pause'}
          </button>
        )}
      </div>
    </div>
  )
}

// 0. Ouverture : le logo arrive.
function Opening() {
  return (
    <div className="scene scene-logo" aria-hidden="true">
      <span className="big-logo">
        <Logo size={120} animated />
      </span>
      <Veg kind="tomate" size={44} className="veg orbit o1" />
      <Veg kind="carotte" size={44} className="veg orbit o2" />
      <Veg kind="lait" size={40} className="veg orbit o3" />
    </div>
  )
}

// 6. Installer : Partager → « Sur l'écran d'accueil » → l'icône apparaît.
function Install() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="phone solo inst">
        <div className="inst-home">
          {['#7dc4ff', '#ffd36b', '#9be3b0', '#c9b6ff', '#ffb3a6', '#a7e0f0'].map((c) => (
            <span key={c} className="inst-app" style={{ background: c }} />
          ))}
          <span className="inst-app inst-ours">
            <Logo size={30} />
          </span>
        </div>
        <div className="inst-sheet">
          <span className="inst-line" />
          <span className="inst-opt">
            <Icon name="plus" size={14} stroke={2.6} />
            Sur l’écran d’accueil
          </span>
          <span className="inst-line short" />
        </div>
        <div className="inst-bar">
          <span className="inst-share">
            <Icon name="share" size={18} stroke={2.2} />
          </span>
        </div>
      </div>
    </div>
  )
}

// 7. Fin : le logo et le bouton d'entrée.
function Closing() {
  return (
    <div className="scene scene-logo" aria-hidden="true">
      <span className="big-logo end">
        <Logo size={120} animated />
      </span>
    </div>
  )
}

function Row({ veg, name, className = '' }) {
  return (
    <div className={`ph-row ${className}`}>
      <i />
      <Veg kind={veg} size={18} />
      {name}
    </div>
  )
}

// 1. Deux téléphones, la même liste : la tomate arrive sur les deux.
function Together() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="phone a">
        <p className="ph-title">Courses du week-end</p>
        <Row veg="carotte" name="Carottes" />
        <Row veg="lait" name="Lait" />
        <Row veg="tomate" name="Tomates" className="s1-new" />
      </div>
      <div className="phone b">
        <p className="ph-title">Courses du week-end</p>
        <Row veg="carotte" name="Carottes" />
        <Row veg="lait" name="Lait" />
        <Row veg="tomate" name="Tomates" className="s1-new late" />
      </div>
      <span className="sync-arc">
        <Icon name="check" size={24} stroke={3} />
      </span>
    </div>
  )
}

// 2. Un raccourci touché, le produit entre dans la liste.
function Add() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="phone solo">
        <p className="ph-title">Courses du week-end</p>
        <Row veg="banane" name="Bananes" />
        <Row veg="fromage" name="Fromage" />
        <Row veg="tomate" name="Tomates" className="s2-new" />
        <div className="ph-chips">
          <span className="ph-chip s2-tap">
            <Veg kind="tomate" size={26} />
          </span>
          <span className="ph-chip">
            <Veg kind="carotte" size={26} />
          </span>
          <span className="ph-chip">
            <Veg kind="oignon" size={26} />
          </span>
        </div>
      </div>
    </div>
  )
}

// 3. Le rond coché, la ligne disparaît.
function Check() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="phone solo">
        <p className="ph-title">Au magasin</p>
        <div className="ph-row s3-row">
          <i className="s3-check" />
          <Veg kind="courgette" size={18} />
          Courgettes
        </div>
        <Row veg="yaourt" name="Yaourts" />
        <Row veg="cafe" name="Café" />
        <Row veg="orange" name="Oranges" />
      </div>
    </div>
  )
}

// 4. La notification de l'autre.
function Notify() {
  return (
    <div className="scene" aria-hidden="true">
      <div className="phone solo">
        <div className="ph-notif">
          <Veg kind="lait" size={26} />
          <span>
            <strong>Courses du week-end</strong>
            Sam a ajouté : Lait
          </span>
        </div>
        <div style={{ height: 52 }} />
        <Row veg="carotte" name="Carottes" />
        <Row veg="lait" name="Lait" />
        <Row veg="mangue" name="Mangues" />
      </div>
    </div>
  )
}
