const CACHE_NAME = 'urd-shell-v4';
const APP_SHELL_URLS = ['/index.html', '/manifest.webmanifest', '/icons/icon-192.png'];
const OFFLINE_ENTRIES = [
  'index.html',
  'src/features/dashboard/DashboardPage.jsx',
  'src/features/scheduling/SchedulePage.jsx'
];

async function cacheOfflineShell() {
  const response = await fetch('/offline-assets.json', { cache: 'reload' });
  if (!response.ok) throw new Error('Offline asset manifest unavailable');
  const manifest = await response.json();
  const visited = new Set();
  const files = new Set(APP_SHELL_URLS);
  const collectAssets = (key) => {
    if (visited.has(key)) return;
    const entry = manifest[key];
    if (!entry) throw new Error(`Offline asset missing: ${key}`);
    visited.add(key);
    files.add(`/${entry.file}`);
    for (const file of entry.css || []) files.add(`/${file}`);
    for (const imported of entry.imports || []) collectAssets(imported);
  };
  OFFLINE_ENTRIES.forEach(collectAssets);
  const cache = await caches.open(CACHE_NAME);
  await cache.addAll([...files].map((file) => new Request(file, { cache: 'reload' })));
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheOfflineShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('urd-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Jangan pernah meng-cache endpoint API (data privat, autentikasi, dokumen sensitif)
  if (url.pathname.startsWith('/api/')) return;

  // Navigasi halaman SPA: Network-First agar pembaruan deploy selalu terambil saat online,
  // fallback ke index.html ter-cache saat offline (mencegah Dino Chrome).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = (await caches.match('/index.html')) || (await caches.match('/'));
          if (cached) return cached;
          return new Response(
            '<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>URD Offline</title><style>body{font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#f8fafc;color:#0f172a;margin:0;padding:24px;text-align:center}.card{max-width:360px;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 4px 20px rgba(0,0,0,.05)}h1{font-size:18px;margin:0 0 8px}p{font-size:14px;color:#475569;margin:0 0 16px}button{background:#c81e1e;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-weight:600;cursor:pointer}</style></head><body><div class="card"><h1>Sedang Offline</h1><p>Koneksi internet terputus. Sambungkan kembali internet lalu muat ulang aplikasi URD.</p><button onclick="location.reload()">Coba Muat Ulang</button></div></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        })
    );
    return;
  }

  // Aset statis ber-hash (/assets/*, /icons/*, manifest): Cache-First
  if (
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest'
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          }
          return response;
        });
      })
    );
  }
});

// Web Push Notification handler (notifikasi masuk meski tab/browser ditutup)
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || 'PT Upaya Riksa Daya';
  const options = {
    body: data.body || 'Ada pembaruan operasional baru di sistem URD.',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: data.tag || 'urd-notification',
    renotify: true,
    vibrate: [120, 60, 120],
    data: {
      url: data.url || '/app/notifications'
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || '/app/notifications';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          client.navigate?.(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
