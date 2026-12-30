// Marina Coast service worker: real phone notifications, plus an
// audio cache so music and sounds download once per phone instead
// of on every visit (free-bandwidth lesson, 2026-12-30: big music
// files burned Render's 5 GB free allowance in two days).
// It still does NOT cache the game itself — HTML/JS/API always
// arrive fresh, and the update popup handles new versions. Audio
// files are safe to cache forever: Vite gives each one a hashed
// name, so a changed sound is a new name, never a stale file.
const AUDIO_CACHE = "marina-coast-audio-v1";
const AUDIO_CACHE_MAX = 220;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Drop caches from older workers, keep the audio cache.
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name !== AUDIO_CACHE).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

async function trimAudioCache(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - AUDIO_CACHE_MAX; i += 1) {
    await cache.delete(keys[i]);
  }
}

// Serve a (possibly ranged) response from a full cached copy.
// iPhone Safari asks for audio in byte ranges; the Cache API only
// stores whole files, so we keep the whole file and slice it here.
async function rangedResponse(full, rangeHeader) {
  if (!rangeHeader) return full;
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  if (!match) return full;
  const blob = await full.clone().blob();
  const size = blob.size;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end || start >= size) return full;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      "content-type": full.headers.get("content-type") || "audio/mpeg",
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
    },
  });
}

async function audioCacheFirst(request) {
  const cache = await caches.open(AUDIO_CACHE);
  // Cache key ignores the Range header: one whole file per sound.
  const key = new Request(request.url);
  const hit = await cache.match(key);
  if (hit) return rangedResponse(hit, request.headers.get("range"));
  // Miss: fetch the whole file once (no Range), keep it, then serve
  // whatever slice this request asked for.
  const fresh = await fetch(key);
  if (fresh.ok && fresh.status === 200) {
    await cache.put(key, fresh.clone());
    trimAudioCache(cache).catch(() => {});
  }
  return rangedResponse(fresh, request.headers.get("range"));
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const isAudio =
    event.request.method === "GET" &&
    url.origin === self.location.origin &&
    url.pathname.startsWith("/assets/") &&
    url.pathname.endsWith(".mp3");
  if (!isAudio) return; // Everything else: network, always fresh.
  event.respondWith(
    audioCacheFirst(event.request).catch(() => fetch(event.request)),
  );
});

self.addEventListener("push", (event) => {
  let title = "Marina Coast";
  let body = "Something happened in Marina Coast.";
  let tag = "marina-coast";
  try {
    const data = event.data ? event.data.json() : {};
    if (data.title) title = data.title;
    if (data.body) body = data.body;
    if (data.tag) tag = data.tag;
  } catch (e) {
    // Keep the plain defaults.
  }
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) return client.focus();
        }
        return self.clients.openWindow("/");
      }),
  );
});
