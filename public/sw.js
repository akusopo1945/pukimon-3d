const CACHE = 'pukimon3d-v38';
const CORE = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './og-image.jpg', './fonts/fredoka-latin.woff2'];
const BGM = ['./bgm/nature-song.mp3', './bgm/legend-of-rock.mp3', './bgm/beyond-the-final-gate.mp3', './bgm/battle-bgm.mp3', './bgm/caught-a-pukimon.mp3', './bgm/yellow-item-found.mp3', './bgm/dialogue-sfx.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async (c) => {
        await c.addAll(CORE);
        await Promise.allSettled(BGM.map((u) => c.add(u)));
      })
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(req);
    if (cached) {
      event.waitUntil(fetch(req).then(async (res) => {
        if (res && res.status === 200) {
          const cache = await caches.open(CACHE);
          await cache.put(req, res.clone());
        }
      }).catch(() => {}));
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.status === 200) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (err) {
      if (req.mode === 'navigate') {
        const fallback = await caches.match('./index.html');
        if (fallback) return fallback;
      }
      throw err;
    }
  })());
});
