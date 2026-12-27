// État de la synchronisation, affiché seulement quand il y a un souci.
const ISSUES = {
  lent: { text: 'Synchro lente…', tone: 'wait' },
  local: { text: 'Mode local', tone: 'wait' },
  erreur: { text: 'Hors ligne', tone: 'bad' },
}

export default function Sync({ status }) {
  const issue = ISSUES[status]
  if (!issue) return null
  return (
    <span className={`sync ${issue.tone}`} role="status">
      <i aria-hidden="true" />
      {issue.text}
    </span>
  )
}
