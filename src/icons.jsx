// Illustrations dessinées en SVG : la page ne peut charger aucune image
// distante, et le SVG reste net sur tous les écrans.
import { slugify } from './store.js'

const LEAF = '#2f9e4a'

// Logo : une tomate cochée — la liste de courses.
// `animated` : la tomate rebondit, la coche se trace, les feuilles se balancent
// (rien ne bouge si l'appareil demande de réduire les animations).
export function Logo({ size = 40, animated = false }) {
  return (
    <svg
      className={animated ? 'logo anim' : 'logo'}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
    >
      <rect width="48" height="48" rx="14" fill="#fff" />
      <g className="logo-fruit">
        <circle cx="24" cy="27" r="15" fill="#e5391f" />
        <ellipse cx="17.5" cy="21.5" rx="4" ry="2.4" fill="#fff" opacity=".3" transform="rotate(-35 17.5 21.5)" />
        <path
          className="logo-leaf"
          d="M24 8.5l2.4 4.6 5.1-1.2-2.8 4.4 4.3 2.4-5.2.2L24 22l-3.8-3.1-5.2-.2 4.3-2.4-2.8-4.4 5.1 1.2z"
          fill={LEAF}
        />
        <path
          className="logo-check"
          pathLength="1"
          d="M17 27.5l5 5 9.5-10"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

function Tomate() {
  return (
    <>
      <circle cx="24" cy="27" r="16" fill="#e5391f" />
      <ellipse cx="17" cy="21" rx="4.5" ry="2.6" fill="#fff" opacity=".32" transform="rotate(-35 17 21)" />
      <path d="M24 9l2.5 5 5.5-1.3-3 4.7 4.6 2.6-5.6.2L24 23.5l-4-3.3-5.6-.2 4.6-2.6-3-4.7 5.5 1.3z" fill={LEAF} />
      <path d="M24 9V5" stroke="#2a7a3b" strokeWidth="2.4" strokeLinecap="round" />
    </>
  )
}

function Carotte() {
  return (
    <>
      <path d="M31 14c-2-5 0-10 3-11 1 4 0 8-2 11" fill="#3aa655" />
      <path d="M32 15c3-4 8-5 11-3-2 3-6 5-10 4" fill="#2f9e4a" />
      <path d="M31.5 14.5c4-1 8 0 10 3-3 1-7 1-9.5-1" fill="#46b463" />
      <path d="M29 13.5c5 2 6.5 6.5 3.5 10.5L13 43c-2 1.6-4 0-3-2.2l13.5-22.6c1.6-3.2 3.3-5.5 5.5-4.7z" fill="#f28a1e" />
      <path d="M21 24.5l4 2.5M17 31l3.5 2.2M24.5 19l3 2" stroke="#c9630c" strokeWidth="2" strokeLinecap="round" />
    </>
  )
}

function Courgette() {
  return (
    <>
      <path d="M8.5 37c-2.2-3 0-6.5 4-9.5L30 12c4-3.4 8.4-3.6 9.8-.6 1.4 3-.4 6.6-4.4 9.6L18 36.6c-4 3-7.2 3.2-9.5.4z" fill="#2e7d32" />
      <path d="M13.5 32l18.5-16.5M17.5 35l17-15" stroke="#66bb6a" strokeWidth="2" strokeLinecap="round" opacity=".75" />
      <path d="M37.5 11.5l4.5-4.5" stroke="#7a9a3c" strokeWidth="4" strokeLinecap="round" />
    </>
  )
}

function Oignon() {
  return (
    <>
      <path d="M24 6c2 5.5 4.5 8 8.5 11 5 3.8 7.5 8.2 7.5 13.6C40 38.8 32.6 43 24 43S8 38.8 8 30.6C8 25.2 10.5 20.8 15.5 17 19.5 14 22 11.5 24 6z" fill="#d98a35" />
      <path d="M24 11c-3 6-6.5 10.5-6.5 19S21 41 24 42.5M24 11c3 6 6.5 10.5 6.5 19S27 41 24 42.5" stroke="#a9611c" strokeWidth="1.8" fill="none" />
      <path d="M24 6V2.5" stroke="#8b6a2e" strokeWidth="2.2" strokeLinecap="round" />
    </>
  )
}

function Ail() {
  return (
    <>
      <path d="M24 6.5c1.4 4.2 3.4 6.3 6.6 8.3C37 18.6 40.5 23.4 40.5 29.4 40.5 38 33 42.5 24 42.5S7.5 38 7.5 29.4c0-6 3.5-10.8 9.9-14.6 3.2-2 5.2-4.1 6.6-8.3z" fill="#f6f1e8" stroke="#cbbfa9" strokeWidth="1.6" />
      <path d="M24 14c-4 5-6 10-6 15.4S20 39.3 24 42.5M24 14c4 5 6 10 6 15.4S28 39.3 24 42.5M16.5 18.5c-4 4-5.5 8.6-4.5 13.5M31.5 18.5c4 4 5.5 8.6 4.5 13.5" stroke="#cbbfa9" strokeWidth="1.6" fill="none" />
      <path d="M24 6.5c.6-1.6 2-2.8 3.4-3.3" stroke="#a89678" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M19 26c1.5-4 3-7 5-9" stroke="#c9a6d8" strokeWidth="2.4" strokeLinecap="round" opacity=".7" />
    </>
  )
}

function Viande() {
  return (
    <>
      <rect x="5" y="29" width="38" height="11" rx="5" fill="#dcd6d0" />
      <path d="M9 31.5c0-9 6.7-15.5 15-15.5s15 6.5 15 15.5z" fill="#c8474e" />
      <g fill="#e8777c">
        <circle cx="16" cy="26" r="2" />
        <circle cx="23" cy="21.5" r="2" />
        <circle cx="30" cy="25" r="2.2" />
        <circle cx="21" cy="28.5" r="1.8" />
        <circle cx="33" cy="29.5" r="1.6" />
      </g>
      <g fill="#a2333a">
        <circle cx="19" cy="23" r="1.4" />
        <circle cx="27" cy="20" r="1.3" />
        <circle cx="26" cy="27.5" r="1.4" />
        <circle cx="14" cy="29.5" r="1.2" />
      </g>
    </>
  )
}

function Banane() {
  return (
    <>
      <path d="M6.5 27.5C11 38 29 42.5 39.5 31c3.6-4 4.8-9 4-14.2h-3.4c-.8 7.4-6 13-14.2 14.4-7.4 1.2-13.6-.8-19.4-3.7z" fill="#f7c52f" />
      <path d="M11 31.5c8 5 20 5.5 27-2.5" stroke="#ffe27a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M12.5 33.8c7.5 3.6 17.5 3.4 24.5-3" stroke="#d9a21c" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      <path d="M41.8 17l1.6-6.5" stroke="#6b4b1f" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="6.8" cy="27.6" r="1.9" fill="#6b4b1f" />
    </>
  )
}

function Mandarine() {
  return (
    <>
      <ellipse cx="24" cy="29" rx="17" ry="14.5" fill="#ff9d1c" />
      <ellipse cx="17.5" cy="23.5" rx="4.2" ry="2.5" fill="#fff" opacity=".32" transform="rotate(-30 17.5 23.5)" />
      <g fill="#ec7d0a">
        <circle cx="30" cy="25" r=".9" />
        <circle cx="33" cy="31" r=".9" />
        <circle cx="26" cy="35" r=".9" />
        <circle cx="18" cy="33" r=".9" />
        <circle cx="36" cy="27" r=".8" />
      </g>
      <path d="M24 15c0-3 1-5.2 3-6.5" stroke="#5b7a2a" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <path d="M26.5 11.5c3.8-4.2 10-4.6 13.5-1.4-4 3.2-9.6 4-13.5 1.4z" fill="#3aa655" />
    </>
  )
}

function Mangue() {
  return (
    <>
      <path d="M13.5 37C7 30.5 8 19 16.5 12.2 25 5.4 37 6.8 41.6 15.2c4 7.4.4 17.4-8 22.4-7.4 4.4-15.4 4.8-20.1-.6z" fill="#ffb21e" />
      <path d="M29.5 8.4c7 .4 12 5.4 12.6 11.6-6-2.2-10.8-5.6-12.6-11.6z" fill="#e8452f" opacity=".85" />
      <path d="M13.5 37c-5.6-5.6-6.2-14-1.4-20.6.6 8.4 4 15.6 10.6 21.6-3.4 1.4-7.2 1.2-9.2-1z" fill="#7cb342" opacity=".9" />
      <ellipse cx="22" cy="18" rx="4.5" ry="2.4" fill="#fff" opacity=".3" transform="rotate(-25 22 18)" />
      <path d="M33.5 9.5l2.6-4" stroke="#5d4037" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M35.5 6.2c3-3.2 8.2-3.4 10.6-.4-3.2 2.4-7.6 2.6-10.6.4z" fill="#2f9e4a" />
    </>
  )
}

function Orange() {
  return (
    <>
      <circle cx="24" cy="25" r="18" fill="#f57c00" />
      <circle cx="24" cy="25" r="15.2" fill="#fff3e0" />
      <circle cx="24" cy="25" r="13.6" fill="#ffa726" />
      <path d="M24 11.4v27.2M10.4 25h27.2M14.4 15.4l19.2 19.2M33.6 15.4L14.4 34.6" stroke="#fff3e0" strokeWidth="1.7" />
      <circle cx="24" cy="25" r="2.2" fill="#fff3e0" />
    </>
  )
}

function Yaourt() {
  return (
    <>
      <path d="M12 17h24l-3.1 25.3a3 3 0 0 1-3 2.7H18.1a3 3 0 0 1-3-2.7z" fill="#ffffff" stroke="#cfd8dc" strokeWidth="1.5" />
      <path d="M13.2 26.5h21.6l-1.3 10.5H14.5z" fill="#3f86de" />
      <path d="M21.5 31.6c0-1.6 2.5-2.6 2.5-.4 0-2.2 2.5-1.2 2.5.4 0 1.6-2.5 3-2.5 3s-2.5-1.4-2.5-3z" fill="#fff" />
      <rect x="9.5" y="12" width="29" height="6" rx="2.6" fill="#dfe6ea" />
      <path d="M37.5 12.4c3.6-.4 6 2 5 5" stroke="#b0bec5" strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  )
}

function Beurre() {
  return (
    <>
      <path d="M8 19l6.5-6.5H41L34.5 19z" fill="#fff1a6" />
      <path d="M34.5 19L41 12.5v18L34.5 37z" fill="#e8c24a" />
      <rect x="8" y="19" width="26.5" height="18" fill="#ffd95a" />
      <path d="M8 27h26.5v10H8z" fill="#f6f2e7" />
      <path d="M34.5 27l6.5-6.5v10L34.5 37z" fill="#ddd5c2" />
      <rect x="12" y="30" width="18.5" height="4" rx="1.6" fill="#3f86de" />
      <rect x="11" y="21.5" width="12" height="2" rx="1" fill="#fff" opacity=".55" />
    </>
  )
}

function Fromage() {
  return (
    <>
      <path d="M5 30L33 13.5l10 8.5z" fill="#ffe28a" />
      <path d="M5 30l38-8v15H5z" fill="#ffc22e" />
      <path d="M43 22v15" stroke="#e2a312" strokeWidth="2" />
      <g fill="#e6a514">
        <ellipse cx="13" cy="33" rx="2.6" ry="2" />
        <ellipse cx="24" cy="30.5" rx="3.2" ry="2.4" />
        <ellipse cx="35" cy="32.5" rx="2.2" ry="1.8" />
        <ellipse cx="29" cy="25" rx="2" ry="1.2" />
      </g>
    </>
  )
}

// Portion carrée sous papier : dessin générique, pas la marque.
function Kiri() {
  return (
    <>
      <path d="M9 20l6-6h24l-6 6z" fill="#eef3f7" />
      <path d="M33 20l6-6v19l-6 6z" fill="#d3dee6" />
      <rect x="9" y="20" width="24" height="19" rx="1.5" fill="#ffffff" stroke="#c9d5de" strokeWidth="1.4" />
      <rect x="9" y="25.5" width="24" height="6" fill="#7fbdf2" />
      <path d="M33 25.5l6-6v6l-6 6z" fill="#6aa8de" />
      <circle cx="21" cy="28.5" r="1.6" fill="#fff" />
    </>
  )
}

// Boîte ronde de portions triangulaires : dessin générique, pas la marque.
function VacheQuiRit() {
  return (
    <>
      <circle cx="22" cy="26" r="17" fill="#efe9dd" stroke="#cdc3b1" strokeWidth="1.5" />
      <path d="M22 26V9a17 17 0 0 1 12 5z" fill="#d6cdbb" />
      <path d="M22 26L34 14M22 26h17M22 26l12 12M22 26v17M22 26L10 38M22 26H5M22 26L10 14" stroke="#cdc3b1" strokeWidth="1.4" />
      <path d="M32 5.5l11.5 4-6.5 8.5z" fill="#fff6dc" stroke="#d9c58e" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M33.5 7.5l8 2.8" stroke="#e5534b" strokeWidth="1.6" strokeLinecap="round" />
    </>
  )
}

function Cafe() {
  return (
    <>
      <ellipse cx="22" cy="41" rx="16" ry="3.5" fill="#d7ccc8" />
      <path d="M8 21h28v7.5a12 12 0 0 1-12 12h-4a12 12 0 0 1-12-12z" fill="#ffffff" stroke="#bcaaa4" strokeWidth="1.5" />
      <path d="M36 24h2.6a4.6 4.6 0 0 1 0 9.2H35" stroke="#bcaaa4" strokeWidth="2.6" fill="none" />
      <ellipse cx="22" cy="21.5" rx="13" ry="2.6" fill="#6d4c41" />
      <path d="M16 16c-2-2.2 2-4.2 0-7.5M22 16c-2-2.2 2-4.2 0-7.5M28 16c-2-2.2 2-4.2 0-7.5" stroke="#bcaaa4" strokeWidth="2" strokeLinecap="round" fill="none" />
    </>
  )
}

function Lait() {
  return (
    <>
      <path d="M14 17h20v26a2 2 0 0 1-2 2H16a2 2 0 0 1-2-2z" fill="#ffffff" stroke="#cfd8dc" strokeWidth="1.5" />
      <path d="M14 17l4-8.5h12l4 8.5z" fill="#3f86de" />
      <rect x="20" y="4" width="8" height="4.5" rx="1.2" fill="#2a64b0" />
      <path d="M14 27h20v9H14z" fill="#3f86de" />
      <path d="M18.5 31.5c1.6-2 3.1-2 4.6 0s3.1 2 4.6 0" stroke="#fff" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </>
  )
}

const VEG = {
  beurre: Beurre,
  fromage: Fromage,
  kiri: Kiri,
  vache: VacheQuiRit,
  cafe: Cafe,
  lait: Lait,
  tomate: Tomate,
  carotte: Carotte,
  courgette: Courgette,
  oignon: Oignon,
  ail: Ail,
  viande: Viande,
  banane: Banane,
  mandarine: Mandarine,
  mangue: Mangue,
  orange: Orange,
  yaourt: Yaourt,
}

export function Veg({ kind, size = 36, className = 'veg' }) {
  const Shape = VEG[kind]
  if (!Shape) return null
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <Shape />
    </svg>
  )
}

// Reconnaît un article tapé à la main pour lui donner son dessin.
export function vegFor(name) {
  const s = slugify(name)
  if (/^tomates?(-|$)/.test(s)) return 'tomate'
  if (/^carottes?(-|$)/.test(s)) return 'carotte'
  if (/^courgettes?(-|$)/.test(s)) return 'courgette'
  if (/^oignons?(-|$)/.test(s)) return 'oignon'
  if (/^(ail|aulx|gousses?-d-ail)(-|$)/.test(s)) return 'ail'
  if (/(viande|hache|steak)/.test(s)) return 'viande'
  if (/^bananes?(-|$)/.test(s)) return 'banane'
  if (/^(mandarines?|clementines?)(-|$)/.test(s)) return 'mandarine'
  if (/^mangues?(-|$)/.test(s)) return 'mangue'
  if (/^oranges?(-|$)/.test(s)) return 'orange'
  if (/^(yaourts?|yogh?ourts?)(-|$)/.test(s)) return 'yaourt'
  if (/vache-qui-rit/.test(s)) return 'vache'
  if (/^kiri(-|$)/.test(s)) return 'kiri'
  if (/^beurres?(-|$)/.test(s)) return 'beurre'
  if (/^(fromages?|emmental|comte|gruyere|camembert|brie|raclette)(-|$)/.test(s)) return 'fromage'
  if (/^cafes?(-|$)/.test(s)) return 'cafe'
  if (/^laits?(-|$)/.test(s)) return 'lait'
  return null
}

// Pictogrammes des magasins : génériques, sans reprendre les logos des enseignes.
const STORE_PATHS = {
  tout: (
    <>
      <path d="M9 6.5h11M9 12h11M9 17.5h11" />
      <circle cx="4.75" cy="6.5" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="4.75" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <circle cx="4.75" cy="17.5" r="1.25" fill="currentColor" stroke="none" />
    </>
  ),
  carrefour: (
    <>
      <path d="M2.5 4h2.6l2.3 10.6a1.6 1.6 0 0 0 1.6 1.3h8.7a1.6 1.6 0 0 0 1.5-1.2L21 8H6.3" />
      <circle cx="9.5" cy="19.6" r="1.4" />
      <circle cx="17" cy="19.6" r="1.4" />
    </>
  ),
  picard: (
    <>
      <path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5" />
      <path d="M9.5 4.5L12 7l2.5-2.5M9.5 19.5L12 17l2.5 2.5M4.6 10.6l3.4-.9-.9-3.4M19.4 13.4l-3.4.9.9 3.4M4.6 13.4l3.4.9-.9 3.4M19.4 10.6l-3.4-.9.9-3.4" />
    </>
  ),
  hmarket: (
    <>
      <path d="M4 9.5L5.6 4h12.8L20 9.5" />
      <path d="M4 9.5a2.65 2.65 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.65 2.65 0 0 0 5.3 0" />
      <path d="M5.2 12v8.5h13.6V12M10 20.5v-4.8h4v4.8" />
    </>
  ),
  boucherie: (
    <>
      <path d="M13.5 3.5c4.4 0 7.5 3.1 7.5 7.3 0 5.4-5.4 9.7-11.4 9.7-3.9 0-6.6-2-6.6-4.9 0-3 2.9-4.2 4-6.1 1.4-2.5 2.6-6 6.5-6z" />
      <circle cx="14.8" cy="10.3" r="2.2" />
    </>
  ),
  // N'importe quel magasin : un sac de courses.
  partout: (
    <>
      <path d="M5 8.5h14l-1.1 11.2a1.8 1.8 0 0 1-1.8 1.6H7.9a1.8 1.8 0 0 1-1.8-1.6z" />
      <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
    </>
  ),
}

export function StoreIcon({ id, size = 22 }) {
  return (
    <svg
      className="sicon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {STORE_PATHS[id] ?? STORE_PATHS.tout}
    </svg>
  )
}

const LINE = {
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  bubble: <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" />,
  send: <path d="M4.5 11.5L20 4l-6.5 16-2.6-6.9zM10.9 13.1L20 4" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chev: <path d="M9 5.5l6.5 6.5L9 18.5" />,
  link: (
    <>
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
      <path d="M10 20.5a2 2 0 0 0 4 0" />
    </>
  ),
  pen: <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  play: <path d="M8 5.8v12.4a.8.8 0 0 0 1.2.7l9.9-6.2a.8.8 0 0 0 0-1.4L9.2 5.1a.8.8 0 0 0-1.2.7z" />,
  minus: <path d="M5 12h14" />,
  sound: (
    <>
      <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
    </>
  ),
  mute: (
    <>
      <path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  replay: (
    <>
      <path d="M5 12a7 7 0 1 0 2.1-5" />
      <path d="M5 4.5V9h4.5" />
    </>
  ),
  left: <path d="M15 5.5L8.5 12l6.5 6.5" />,
  down: <path d="M6.5 9.5l5.5 5.5 5.5-5.5" />,
  share: (
    <>
      <path d="M12 3.5v11M8 7.5l4-4 4 4" />
      <path d="M8.5 10.5H7A2 2 0 0 0 5 12.5v6A2 2 0 0 0 7 20.5h10a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1.5" />
    </>
  ),
  more: (
    <>
      <circle cx="5.5" cy="12" r="1.2" fill="currentColor" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" />
      <circle cx="18.5" cy="12" r="1.2" fill="currentColor" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7" />
      <circle cx="12" cy="17.2" r="0.6" fill="currentColor" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 6.5h15M9.5 6.5V4.5h5v2" />
      <path d="M6.5 6.5l1 13h9l1-13" />
    </>
  ),
  back: (
    <>
      <path d="M9 5h10.5A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5H9l-6-7z" />
      <path d="M12.5 9.5l5 5M17.5 9.5l-5 5" />
    </>
  ),
}

export function Icon({ name, size = 22, stroke = 2.2 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {LINE[name]}
    </svg>
  )
}
