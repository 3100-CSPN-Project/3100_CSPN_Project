import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createAuthHandlers } from './auth.js';
import { openUsersDatabase } from './users.js';

const distPath = fileURLToPath(new URL('../dist', import.meta.url));
const indexPath = fileURLToPath(new URL('../dist/index.html', import.meta.url));

export function createBackend({ databasePath, tokenSecret }) {
  if (!tokenSecret || Buffer.byteLength(tokenSecret, 'utf8') < 32) {
    throw new Error(
      'Set TOKEN_SECRET in .env to a random value of at least 32 bytes. See README.md.',
    );
  }

  const users = openUsersDatabase(databasePath);
  const { registerUser, loginUser, authenticateUser } = createAuthHandlers(
    users,
    tokenSecret,
  );
  const app = express();
  const api = express.Router();
  app.disable('x-powered-by');

  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '2kb' }));
  api.post('/signup', registerUser);
  api.post('/login', loginUser);
  api.get('/me', authenticateUser, (req, res) => res.json({ user: req.user }));
  api.use((_req, res) =>
    res.status(404).json({ message: 'API endpoint not found.' }),
  );
  api.use((error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status >= 400 && error.status < 500) {
      return res
        .status(error.status)
        .json({ message: 'Invalid request body.' });
    }
    console.error('CSPN authentication request failed:', error.name);
    return res.status(500).json({
      message: 'The authentication server could not complete the request.',
    });
  });
  app.use('/api', api);

  // When a Vite build exists, the same Node process can serve the app and API.
  if (existsSync(indexPath)) {
    app.use(express.static(distPath));
    app.get('/{*path}', (req, res, next) => {
      if (!req.accepts('html')) return next();
      res.sendFile(indexPath);
    });
  }

  return { app, close: users.close };
}
