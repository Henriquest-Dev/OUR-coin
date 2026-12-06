/* OurCoin service worker: opens offline (app shell), keeps built assets cached, handles reminder notifications. */
const CACHE = "ourcoin-v12";
const SHELL = ["/", "/manifest.webmanifest", "/icon.svg", "/icon-192.png", "/icon-512.png"];

// the whole built app goes on the phone at install, so it opens with no network at all
async function precache() {
  const c = await caches.open(CACHE);
  await c.addAll(SHELL);
  try {
    const list = await fetch("/precache.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : []));
    await Promise.all(list.map((u) => c.add(u).catch(() => {})));
  } catch {
    /* dev server or no list: files are cached as they load */
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/.netlify/")) return;

  // pages: network first, but on a slow or absent network open the copy on the phone after 4 s
  if (req.mode === "navigate") {
    const net = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put("/", copy));
      }
      return res;
    });
    const slow = new Promise((ok) => setTimeout(ok, 4000)).then(() => caches.match("/", { ignoreVary: true }));
    e.respondWith(
      Promise.race([net.catch(() => caches.match("/", { ignoreVary: true })), slow.then((r) => r || net)]).then((r) => r || net).catch(() => caches.match("/", { ignoreVary: true }).then((r) => r || Response.error())),
    );
    return;
  }
  // hashed build files never change: cache first
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(
      caches.match(req, { ignoreVary: true }).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  // everything else: cache, refreshed in the background
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});

// Alerts sent by the server (Web Push): arrive even with the app closed.
self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { body: e.data ? e.data.text() : "" };
  }
  const opts = {
    body: d.body || "",
    tag: d.tag || "ourcoin",
    renotify: true,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: { url: d.url || "/lembretes", wa: d.wa || null },
  };
  if (d.wa) opts.actions = [{ action: "wa", title: "Enviar no WhatsApp" }];
  e.waitUntil(self.registration.showNotification(d.title || "OurCoin", opts));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  // "Enviar no WhatsApp": straight to WhatsApp with the message ready
  if (e.action === "wa" && data.wa) {
    e.waitUntil(self.clients.openWindow(data.wa));
    return;
  }
  const target = data.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) {
          c.navigate(target).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(target);
    }),
  );
});
