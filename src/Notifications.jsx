import { Icon, Veg } from './icons.jsx'
import { dismiss, useNotifications } from './notify.js'

// Bandeaux en haut de l'écran : ce que l'autre vient de changer.
export default function Notifications() {
  const list = useNotifications()
  return (
    <div className="notifs" aria-live="polite">
      {list.map((n) => (
        <button key={n.id} type="button" className="notif" onClick={() => dismiss(n.id)} aria-label={`${n.title ?? ''} ${n.text}. Fermer`}>
          <span className="notif-ico">{n.veg ? <Veg kind={n.veg} size={30} /> : <Icon name="bell" size={20} stroke={2.2} />}</span>
          <span className="notif-text">
            {n.title && <strong>{n.title}</strong>}
            <span>{n.text}</span>
          </span>
        </button>
      ))}
    </div>
  )
}
