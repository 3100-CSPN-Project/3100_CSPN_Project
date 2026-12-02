import { createBackend } from './server/backend.js';

const host = process.env.AUTH_HOST || '127.0.0.1';
const port = Number(process.env.AUTH_PORT || process.env.PORT || 3001);
const { app } = createBackend({
  databasePath: process.env.AUTH_DB_PATH || '.auth-data/users.sqlite',
  tokenSecret: process.env.TOKEN_SECRET,
});

app.listen(port, host, (error) => {
  if (error) throw error;
  console.log(`CSPN backend listening on http://${host}:${port}`);
});
