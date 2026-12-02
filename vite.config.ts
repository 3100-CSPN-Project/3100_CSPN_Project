import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { AUTH_PORT, PORT } = loadEnv(mode, process.cwd(), [
    'AUTH_PORT',
    'PORT',
  ]);

  return {
    plugins: [react()],
    server: {
      proxy: { '/api': `http://127.0.0.1:${AUTH_PORT || PORT || 3001}` },
    },
  };
});
