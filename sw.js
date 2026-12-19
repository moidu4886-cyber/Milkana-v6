// Milkana offline cache (based on the previous sw.js).
// Changes: app files are pre-cached on install, old caches are removed, and only the app's own files
// plus the PDF library are ever cached. Cloud/database requests and any other URL are never touched.
const C = 'milkana-cache-v9';
const SHELL = ['./', 'index.html', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png'];
const PDF_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
const scopePath = new URL(self.registration.scope).pathname;
const OWN = new Set(['', 'index.html', 'manifest.json', 'sw.js', 'icons/icon-192.png', 'icons/icon-512.png']);

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(C);
    await Promise.all(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    try { await c.put(PDF_LIB, await fetch(new Request(PDF_LIB, { mode: 'no-cors' }))); } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const own = u.origin === self.location.origin;
  if (!own && u.href !== PDF_LIB) return;                         // cloud / API / anything else: never cached
  if (own && r.mode !== 'navigate' && !OWN.has(u.pathname.slice(scopePath.length))) return; // same-site APIs: never cached
  e.respondWith((async () => {
    const c = await caches.open(C);
    const hit = (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' ? await c.match('index.html') : undefined);
    const net = fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(r, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })());
});
