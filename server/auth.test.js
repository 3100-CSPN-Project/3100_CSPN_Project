import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createBackend } from './backend.js';

async function serve(databasePath, tokenSecret) {
  const { app, close } = createBackend({ databasePath, tokenSecret });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/api`;

  return {
    request(path, options) {
      return fetch(`${url}${path}`, options);
    },
    async stop() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      close();
    },
  };
}

function credentials(username, pwd) {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, pwd }),
  };
}

function bearer(token) {
  return { headers: { Authorization: `Bearer ${token}` } };
}

test('custom accounts and their private favorites survive a server restart', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'cspn-auth-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const databasePath = join(directory, 'users.sqlite');
  const tokenSecret = randomBytes(32).toString('hex');
  const pwd = 'example-test-password';
  const firstServer = await serve(databasePath, tokenSecret);

  try {
    const signup = await firstServer.request(
      '/signup',
      credentials('BaseballFan', pwd),
    );
    assert.equal(signup.status, 201);
    const { token } = await signup.json();
    const me = await firstServer.request('/me', bearer(token));
    assert.equal(me.status, 200);
    assert.deepEqual(await me.json(), {
      user: { id: 1, username: 'BaseballFan' },
    });

    const duplicate = await firstServer.request(
      '/signup',
      credentials('baseballfan', pwd),
    );
    assert.equal(duplicate.status, 409);
    const team = '/favorites/team/147';
    const player = '/favorites/player/501';
    assert.equal(
      (await firstServer.request(team, { method: 'PUT' })).status,
      401,
    );
    for (const path of [team, team, player]) {
      const added = await firstServer.request(path, {
        ...bearer(token),
        method: 'PUT',
      });
      assert.equal(added.status, 200);
    }

    const secondAccount = await firstServer.request(
      '/signup',
      credentials('OtherFan', pwd),
    );
    assert.equal(secondAccount.status, 201);
    const { token: secondToken } = await secondAccount.json();
    const otherFavorites = await firstServer.request(
      '/favorites',
      bearer(secondToken),
    );
    assert.deepEqual((await otherFavorites.json()).items, []);
    const otherTeam = await firstServer.request(team, bearer(secondToken));
    assert.deepEqual(await otherTeam.json(), { favorite: false });
  } finally {
    await firstServer.stop();
  }

  const db = new DatabaseSync(databasePath, { readOnly: true });
  try {
    const [first, second] = db
      .prepare('SELECT password_hash FROM users ORDER BY id')
      .all();
    assert.notEqual(first.password_hash, pwd);
    assert.notEqual(first.password_hash, second.password_hash);
    assert.equal(await bcrypt.compare(pwd, first.password_hash), true);
  } finally {
    db.close();
  }

  const restarted = await serve(databasePath, tokenSecret);
  try {
    const login = await restarted.request(
      '/login',
      credentials('baseballfan', pwd),
    );
    assert.equal(login.status, 200);
    const { token } = await login.json();
    assert.equal((await restarted.request('/me', bearer(token))).status, 200);

    const favorites = await restarted.request('/favorites', bearer(token));
    assert.deepEqual(await favorites.json(), {
      user: { id: 1, username: 'BaseballFan' },
      items: [
        { kind: 'team', itemId: 147 },
        { kind: 'player', itemId: 501 },
      ],
    });
    const invalidFavorite = await restarted.request('/favorites/team/0', {
      ...bearer(token),
      method: 'PUT',
    });
    assert.equal(invalidFavorite.status, 400);
    const removed = await restarted.request('/favorites/team/147', {
      ...bearer(token),
      method: 'DELETE',
    });
    assert.equal(removed.status, 200);
    const team = await restarted.request('/favorites/team/147', bearer(token));
    assert.deepEqual(await team.json(), { favorite: false });

    const incorrect = await restarted.request(
      '/login',
      credentials('BaseballFan', 'incorrect-test-password'),
    );
    const unknown = await restarted.request(
      '/login',
      credentials('UnknownFan', pwd),
    );
    assert.equal(incorrect.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await incorrect.json(), await unknown.json());
  } finally {
    await restarted.stop();
  }
});

test('returns errors for invalid credentials, missing authorization, and expired sessions', async (t) => {
  const tokenSecret = randomBytes(32).toString('hex');
  const server = await serve(':memory:', tokenSecret);
  t.after(() => server.stop());

  const weak = await server.request(
    '/signup',
    credentials('BaseballFan', 'short'),
  );
  assert.equal(weak.status, 400);
  const tooLong = await server.request(
    '/signup',
    credentials('BaseballFan', '⚾'.repeat(25)),
  );
  assert.equal(tooLong.status, 400);
  assert.equal((await server.request('/me')).status, 401);

  const expired = jwt.sign({}, tokenSecret, {
    algorithm: 'HS256',
    subject: '1',
    issuer: 'cspn-auth',
    audience: 'cspn',
    expiresIn: -1,
  });
  const response = await server.request('/me', bearer(expired));
  assert.equal(response.status, 401);
  assert.match((await response.json()).message, /expired/);
});
