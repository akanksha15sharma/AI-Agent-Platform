import { build, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const values = loadEnv('production', root, 'VITE_');
try {
  const url = new URL(values.VITE_API_URL);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname.replace(/\/$/, '') !== '/api' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error();
} catch { console.error('Production VITE_API_URL must be a public HTTPS API URL ending in /api, without credentials or query parameters.'); process.exit(1); }
await build({ root, mode: 'production' });
