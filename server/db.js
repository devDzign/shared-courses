// Base SQLite (module intégré à Node 22, sans dépendance native).
// En production, le fichier vit sur le disque persistant de Render (DATA_DIR).
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export function openDb(dir = process.env.DATA_DIR || './data') {
  let db
  if (dir === ':memory:') db = new DatabaseSync(':memory:')
  else {
    mkdirSync(dir, { recursive: true })
    db = new DatabaseSync(join(dir, 'courses.sqlite'))
  }
  db.exec(`
    pragma journal_mode = wal;
    pragma foreign_keys = on;

    -- Un appareil = une session (cookie). token_hash : empreinte SHA-256 du
    -- jeton du cookie ; uid : identifiant public, montré aux autres appareils.
    create table if not exists devices (
      token_hash text primary key,
      uid text not null unique,
      name text not null default '',
      member_version text,
      created_at integer not null
    );

    -- Code d'accès : sel et longueur publics, empreinte PBKDF2 jamais renvoyée.
    create table if not exists lock (
      id integer primary key check (id = 1),
      salt text not null,
      hash text not null,
      len integer not null,
      version text not null,
      owner text not null,
      updated_at integer not null
    );

    create table if not exists unlock_failures (
      uid text not null,
      at integer not null
    );
    create index if not exists unlock_failures_at on unlock_failures (at);

    -- Documents de l'app : path = '<collection>/<id>'.
    create table if not exists docs (
      path text primary key,
      collection text not null,
      data text not null,
      updated_at integer not null
    );
    create index if not exists docs_collection on docs (collection);

    -- Abonnements aux notifications (Web Push), un par navigateur.
    create table if not exists push_subs (
      endpoint text primary key,
      uid text not null,
      p256dh text not null,
      auth text not null,
      created_at integer not null
    );

    -- Réglages du serveur (clés VAPID générées au premier démarrage).
    create table if not exists settings (
      key text primary key,
      value text not null
    );
  `)
  return db
}
