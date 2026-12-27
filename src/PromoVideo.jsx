import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { sharePromo } from './Intro.jsx'

// Vidéo de promotion (public/promo.mp4, 20 s) jouée au démarrage, avant le code.
// Le navigateur n'autorise le son qu'après un geste : on tente avec le son, sinon
// la vidéo part muette et le bouton « Son » le rétablit. Si la vidéo ne se charge
// pas, onFail rend la main au spot animé.
export default function PromoVideo({ finish, onDone, onFail }) {
  const video = useRef(null)
  const [muted, setMuted] = useState(true)
  const [paused, setPaused] = useState(false)
  const [ended, setEnded] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setPaused(true)
      return
    }
    v.muted = false
    v.play().then(
      () => setMuted(false),
      () => {
        v.muted = true
        v.play().catch(() => setPaused(true))
      },
    )
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onDone()
      else if (e.key === ' ') {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function toggle() {
    const v = video.current
    if (!v) return
    if (v.paused) {
      if (v.ended) setEnded(false)
      v.play().catch(() => {})
    } else v.pause()
  }

  function toggleSound() {
    const v = video.current
    v.muted = !v.muted
    setMuted(v.muted)
    if (v.paused && !v.ended) v.play().catch(() => {})
  }

  function replay() {
    const v = video.current
    v.currentTime = 0
    setEnded(false)
    v.play().catch(() => {})
  }

  return (
    <div className="intro promo" role="dialog" aria-modal="true" aria-label="Vidéo de présentation de Nos courses">
      <div className="promo-stage" onClick={ended ? undefined : toggle}>
        <video
          ref={video}
          src="promo.mp4"
          poster="promo.jpg"
          playsInline
          muted
          preload="auto"
          onPlay={() => setPaused(false)}
          onPause={() => setPaused(true)}
          onEnded={() => setEnded(true)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 20))}
          onError={onFail}
        />
        {paused && !ended && (
          <span className="promo-play" aria-hidden="true">
            <Icon name="play" size={34} stroke={2} />
          </span>
        )}
      </div>

      <div className="promo-top">
        <button type="button" className="skip" onClick={toggleSound} aria-label={muted ? 'Activer le son' : 'Couper le son'}>
          <Icon name={muted ? 'mute' : 'sound'} size={18} stroke={2.2} />
          {muted ? 'Son' : ''}
        </button>
        {!ended && (
          <button type="button" className="skip" onClick={onDone}>
            Passer
          </button>
        )}
      </div>

      <div className="promo-bar" aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>

      <div className={`promo-foot ${ended ? 'on' : ''}`}>
        <button type="button" className="btn primary wide" onClick={onDone}>
          {finish}
        </button>
        <div className="promo-links">
          <button type="button" className="spot-share" onClick={replay}>
            <Icon name="replay" size={16} stroke={2.2} />
            Revoir
          </button>
          <button type="button" className="spot-share" onClick={sharePromo}>
            <Icon name="share" size={16} stroke={2.2} />
            Partager la vidéo
          </button>
        </div>
      </div>
    </div>
  )
}
