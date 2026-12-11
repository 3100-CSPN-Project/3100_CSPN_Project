import { afterEach, beforeEach, describe, expect, it } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import jwt from 'jsonwebtoken';
import { createBackend } from '../../../server/backend.js';
import { openUsersDatabase } from '../../../server/users.js';

const tokenSecret = randomBytes(32).toString('hex');
let directory;
let server;
let closeDatabase;
let baseUrl;

async function startServer(seedUser = false) {
  directory = await mkdtemp(join(tmpdir(), 'cspn-api-test-'));
  const databasePath = join(directory, 'users.sqlite');

  if (seedUser) {
    const users = openUsersDatabase(databasePath);
    users.createUser('BaseballFan', 'unused-test-hash');
    users.close();
  }

  const backend = createBackend({ databasePath, tokenSecret });
  closeDatabase = backend.close;
  server = backend.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
}

beforeEach(async () => {
  await startServer(true);
});

afterEach(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    server = undefined;
  }
  closeDatabase?.();
  closeDatabase = undefined;
  if (directory) {
    await rm(directory, { recursive: true, force: true });
    directory = undefined;
  }
});

describe('authentication API', () => {
  it('creates an account with POST /api/signup', async () => {
    const response = await fetch(`${baseUrl}/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'NewBaseballFan',
        pwd: 'example-test-password',
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      token: expect.stringMatching(/^[\w-]+\.[\w-]+\.[\w-]+$/),
    });
  });

  it('returns the authenticated account with GET /api/me', async () => {
    const token = jwt.sign({}, tokenSecret, {
      algorithm: 'HS256',
      subject: '1',
      issuer: 'cspn-auth',
      audience: 'cspn',
      expiresIn: '1h',
    });
    const response = await fetch(`${baseUrl}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      user: { id: 1, username: 'BaseballFan' },
    });
  });
});
