// Notifications sur le téléphone (Web Push, clés VAPID).
//
// Les clés viennent des variables VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY ; à
// défaut, elles sont générées une fois et gardées dans la base (table
// settings) : rien à configurer sur Render. Si la base repart de zéro, les
// abonnements partent avec elle et les téléphones se réabonnent à l'ouverture.
import webpush from 'web-push'

export function createPusher(db, { subject = process.env.VAPID_SUBJECT || 'https://coursesadeux.onrender.com' } = {}) {
  let publicKey = process.env.VAPID_PUBLIC_KEY
  let privateKey = process.env.VAPID_PRIVATE_KEY
  if (!publicKey || !privateKey) {
    const row = db.prepare("select value from settings where key = 'vapid'").get()
    if (row) ({ publicKey, privateKey } = JSON.parse(row.value))
    else {
      ;({ publicKey, privateKey } = webpush.generateVAPIDKeys())
      db.prepare("insert into settings (key, value) values ('vapid', ?)").run(JSON.stringify({ publicKey, privateKey }))
    }
  }
  return {
    publicKey,
    // Rejette avec `statusCode` 404/410 quand l'abonnement n'existe plus.
    send: (subscription, payload) =>
      webpush.sendNotification(subscription, JSON.stringify(payload), {
        vapidDetails: { subject, publicKey, privateKey },
        TTL: 12 * 3600,
        urgency: 'normal',
      }),
  }
}
