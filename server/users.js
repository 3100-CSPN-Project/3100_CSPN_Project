import { closeSync, mkdirSync, openSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openUsersDatabase(path) {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    closeSync(openSync(path, 'a', 0o600));
  }

  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS favorites (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK (kind IN ('team', 'player')),
      item_id INTEGER NOT NULL CHECK (item_id > 0),
      PRIMARY KEY (user_id, kind, item_id)
    ) STRICT;
  `);

  const insertUser = db.prepare(`
    INSERT INTO users (username, password_hash) VALUES (?, ?)
    ON CONFLICT (username) DO NOTHING
    RETURNING id, username
  `);
  const selectCredentials = db.prepare(`
    SELECT id, password_hash AS passwordHash FROM users WHERE username = ?
  `);
  const selectUser = db.prepare('SELECT id, username FROM users WHERE id = ?');

  const selectFavorites = db.prepare(
    'SELECT kind, item_id AS itemId FROM favorites WHERE user_id = ? ORDER BY rowid',
  );
  const selectFavorite = db.prepare(
    'SELECT 1 FROM favorites WHERE user_id = ? AND kind = ? AND item_id = ?',
  );
  const insertFavorite = db.prepare(`
    INSERT INTO favorites (user_id, kind, item_id) VALUES (?, ?, ?)
    ON CONFLICT (user_id, kind, item_id) DO NOTHING
  `);
  const deleteFavorite = db.prepare(
    'DELETE FROM favorites WHERE user_id = ? AND kind = ? AND item_id = ?',
  );

  return {
    createUser: (username, passwordHash) =>
      insertUser.get(username, passwordHash),
    findCredentials: (username) => selectCredentials.get(username),
    findUserById: (id) => selectUser.get(id),
    listFavorites: (userId) => selectFavorites.all(userId),
    hasFavorite: (userId, kind, itemId) =>
      selectFavorite.get(userId, kind, itemId) !== undefined,
    addFavorite: (userId, kind, itemId) =>
      insertFavorite.run(userId, kind, itemId),
    removeFavorite: (userId, kind, itemId) =>
      deleteFavorite.run(userId, kind, itemId),
    close: () => db.close(),
  };
}
