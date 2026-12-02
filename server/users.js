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

  return {
    createUser: (username, passwordHash) =>
      insertUser.get(username, passwordHash),
    findCredentials: (username) => selectCredentials.get(username),
    findUserById: (id) => selectUser.get(id),
    close: () => db.close(),
  };
}
