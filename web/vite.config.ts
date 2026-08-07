import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';

const envDirectory = fileURLToPath(new URL('../', import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDirectory, '');
  const serverPort = env.SERVER_PORT || '8080';
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || `http://localhost:${serverPort}`;

  return {
    envDir: envDirectory,
    plugins: [react()],
    server: {
      port: Number.parseInt(env.VITE_PORT || '5173', 10),
      strictPort: true,
      proxy: {
        '/api': apiProxyTarget,
        '/actuator': apiProxyTarget,
      },
    },
    test: {
      environment: 'jsdom',
    },
  };
});
