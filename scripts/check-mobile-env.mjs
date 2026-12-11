import { loadEnv } from 'vite';
const env = loadEnv('production', process.cwd(), 'VITE_');
if (!env.VITE_API_BASE_URL) {
  console.log("Mobile backend can be configured in the app settings.");
  process.exit(0);
}
try {
  const url = new URL(env.VITE_API_BASE_URL || '');
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.username || url.password || url.search || url.hash) throw new Error();
  console.log(`Mobile backend: ${url.origin}`);
} catch {
  console.error('Set VITE_API_BASE_URL=https://YOUR-BACKEND in .env.local before building. HTTPS origin only.');
  process.exit(1);
}
