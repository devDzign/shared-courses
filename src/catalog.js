// Magasins, raccourcis et lecture des articles partagés.

export const STORES = [
  { id: 'carrefour', label: 'Carrefour', color: '#2563d4' },
  { id: 'picard', label: 'Picard', color: '#0b8aa6' },
  { id: 'hmarket', label: 'H Market', color: '#d0620f' },
  { id: 'boucherie', label: 'Boucherie', color: '#b3132f' },
]
// Un produit sans magasin s'achète n'importe où.
export const ANYWHERE = { id: '', label: 'Peu importe', color: '#7a706b' }
export const storeOf = (id) => STORES.find((s) => s.id === id) ?? ANYWHERE

export const SHORTCUTS = [
  {
    title: 'Fruits et légumes',
    items: [
      { name: 'Tomate', veg: 'tomate' },
      { name: 'Carotte', veg: 'carotte' },
      { name: 'Courgette', veg: 'courgette' },
      { name: 'Oignon', veg: 'oignon' },
      { name: 'Ail', veg: 'ail' },
      { name: 'Banane', veg: 'banane' },
      { name: 'Mandarine', veg: 'mandarine' },
      { name: 'Mangue', veg: 'mangue' },
      { name: 'Orange', veg: 'orange' },
    ],
  },
  {
    title: 'Frais et épicerie',
    items: [
      { name: 'Viande hachée', veg: 'viande' },
      { name: 'Lait', veg: 'lait' },
      { name: 'Café', veg: 'cafe' },
      { name: 'Beurre', veg: 'beurre' },
      { name: 'Fromage', veg: 'fromage' },
      { name: 'Yaourt', veg: 'yaourt' },
      { name: 'Kiri', veg: 'kiri' },
      { name: 'Vache qui rit', veg: 'vache' },
    ],
  },
]

export function cleanName(raw) {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''
}

// Les données partagées viennent d'autres appareils : on les borne.
export function toNote([id, n]) {
  if (!n || typeof n.text !== 'string') return null
  return {
    id,
    text: n.text.slice(0, 300),
    by: typeof n.by === 'string' ? n.by : '',
    at: Number.isFinite(n.at) ? n.at : 0,
  }
}
const byTime = (a, b) => a.at - b.at

export function toItem(raw) {
  const notes =
    raw.notes && typeof raw.notes === 'object'
      ? Object.entries(raw.notes).map(toNote).filter(Boolean).sort(byTime)
      : []
  return {
    id: raw.id,
    name: typeof raw.name === 'string' ? raw.name.slice(0, 80) : '?',
    store: STORES.some((s) => s.id === raw.store) ? raw.store : '',
    qty: Number.isFinite(raw.qty) && raw.qty > 0 ? Math.min(Math.floor(raw.qty), 99) : 1,
    addedAt: Number.isFinite(raw.addedAt) ? raw.addedAt : 0,
    by: typeof raw.by === 'string' ? raw.by : '',
    // Acheté : l'article reste dans la liste, dans « Dans le caddie ».
    boughtAt: Number.isFinite(raw.boughtAt) && raw.boughtAt > 0 ? raw.boughtAt : 0,
    boughtBy: typeof raw.boughtBy === 'string' ? raw.boughtBy : '',
    notes,
  }
}

export const notesMap = (notes) =>
  Object.fromEntries(notes.map((n) => [n.id, { text: n.text, by: n.by, at: n.at }]))
