// Guarda la app para que abra sin internet
const C = 'morfi-v12';
const FILES = ['app.css', 'fonts/inter-400.woff2', 'fonts/inter-500.woff2', 'fonts/inter-600.woff2', 'fonts/texgyreheros-regular.woff2', 'fonts/texgyreheros-bold.woff2', 'fonts/texgyreheroscn-bold.woff2', 'hv.woff2', './', 'index.html', 'carta.html', 'config.js', 'geo.js', 'core.js', 'local3d.js', 'v-servicio.js', 'v-gestion.js', 'v-admin.js', 'v-gente.js', 'templates.js', 'seed.js', 'cloud.js', 'manifest.json', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // solo la app y sus librerías; la base de datos y el login van directo
  if (e.request.method !== 'GET' || !(u.origin === location.origin || u.host === 'www.gstatic.com' || /fonts\.(googleapis|gstatic)\.com/.test(u.host))) return;
  // la propia app se revalida siempre (así una versión nueva llega al toque, sin esperar el caché del servidor)
  const same = u.origin === location.origin;
  e.respondWith((same ? fetch(new Request(e.request, { cache: 'no-cache' })) : fetch(e.request)).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(e.request, cp)); } return r; }).catch(() => caches.match(e.request)));
});
