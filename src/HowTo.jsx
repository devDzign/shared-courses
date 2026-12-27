import { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { loadPref, savePref } from './lists.js'

// Les deux films Motion de l'app, montrés en direct dans l'accueil : le spot
// (« Nos courses — le spot », 22 s) et le tuto (« Nos courses, à deux », une minute).
// Chaque personne doit pouvoir ouvrir les films sur claude.ai : sinon l'encart
// affiche un avis, et là où les encarts ne tournent pas, le lien.
export const SPOT_LINK = 'https://claude.ai/artifact/G8E1UKMMUdBJXh3NEUBKUq'
export const FILM_LINK = 'https://claude.ai/artifact/42Y8NCdkKbiLxb4RPgTKoo'
const FILMS = [
  { id: 'spot', label: 'Le spot', length: '22 s', title: 'Nos courses — le spot', link: SPOT_LINK },
  { id: 'tuto', label: 'Le tuto', length: '1 min', title: 'Nos courses, à deux', link: FILM_LINK },
]
const KEY = 'liste-courses:film'
const PICK = 'liste-courses:film-choix'

function Film({ link, title }) {
  const box = useRef(null)
  useEffect(() => {
    let gone = false
    let shown = null
    const show = async () => {
      const embed = await window.claude?.use?.('embed')
      if (gone || !box.current || !embed?.render) return
      shown = await embed.render(box.current, {
        server: 'Artifacts',
        tool: 'render_artifact',
        input: { slug: link },
        editable: false,
      })
      if (gone) shown?.remove?.()
    }
    show().catch(() => {})
    return () => {
      gone = true
      shown?.remove?.()
    }
  }, [link])
  return (
    <div ref={box} className="film" title={title}>
      <a href={link} target="_blank" rel="noreferrer">
        <Icon name="play" size={30} />
        Regarder la vidéo sur claude.ai
      </a>
    </div>
  )
}

// « Nos courses en vidéo » : ouvert à la première visite, puis tel que la
// personne l'a laissé sur cet appareil, avec le film qu'elle a choisi.
export default function HowTo() {
  const [choice, setChoice] = useState(() => loadPref(KEY, 'ouvert'))
  const [pick, setPick] = useState(() => loadPref(PICK, 'spot'))
  const open = choice !== 'ferme'
  const film = FILMS.find((f) => f.id === pick) || FILMS[0]
  const toggle = () => {
    const next = open ? 'ferme' : 'ouvert'
    setChoice(next)
    savePref(KEY, next)
  }
  const choose = (id) => {
    setPick(id)
    savePref(PICK, id)
  }
  return (
    <section className="wrap howto-wrap" aria-label="Nos courses en vidéo">
      <div className="howto">
        <button type="button" className="howto-head" aria-expanded={open} aria-controls="howto-film" onClick={toggle}>
          <span className="howto-ico" aria-hidden="true">
            <Icon name="play" size={22} stroke={2.4} />
          </span>
          <span className="howto-text">
            <strong>Voir comment ça marche</strong>
            <span>{open ? 'Le spot en 22 s, ou le tuto en une minute' : 'Deux vidéos : le spot et le tuto'}</span>
          </span>
          <Icon name="chev" size={22} />
        </button>
        {open && (
          <div id="howto-film" className="howto-body">
            <div className="film-tabs" role="group" aria-label="Choisir la vidéo">
              {FILMS.map((f) => (
                <button key={f.id} type="button" aria-pressed={f.id === film.id} onClick={() => choose(f.id)}>
                  {f.label}
                  <small>{f.length}</small>
                </button>
              ))}
            </div>
            <Film key={film.id} link={film.link} title={film.title} />
          </div>
        )}
      </div>
    </section>
  )
}
