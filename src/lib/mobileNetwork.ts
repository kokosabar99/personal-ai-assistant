import { Capacitor } from '@capacitor/core';

// Only the public HTTPS server URL is exposed to the mobile client.
const configuredOrigin = (import.meta.env.VITE_API_BASE_URL || '').trim();
const backendStorageKey = 'personal-ai-backend-origin';
export function configuredBackend(): string {
  return localStorage.getItem(backendStorageKey) || configuredOrigin;
}
export function saveBackend(value: string): void {
  const url = new URL(value.trim());
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Masukkan origin HTTPS tanpa path.');
  }
  localStorage.setItem(backendStorageKey, url.origin);
}
export function backendOrigin(): string {
  if (!Capacitor.isNativePlatform()) return window.location.origin;
  const origin = configuredBackend();
  if (!origin) throw new Error('Atur URL backend HTTPS di menu Pengaturan.');
  return origin;
}
export function apiUrl(path: string, displayOverride?: string): string {
  if (!path.startsWith('/api/')) throw new Error('Invalid API path');
  const origin = backendOrigin();
  // Optional display-only webhook URL supplied by the authenticated backend.
  if (displayOverride?.startsWith('https://')) return displayOverride;
  return `${origin}${path}`;
}
export function websocketUrl(path: '/ws' | '/ws/live'): string {
  const url = new URL(path, backendOrigin());
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.toString();
}
