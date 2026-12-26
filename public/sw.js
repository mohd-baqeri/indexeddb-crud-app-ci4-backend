const CACHE_VERSION = "v4";

const STATIC_CACHE = `cms-static-${CACHE_VERSION}`;
const PAGE_CACHE = `cms-pages-${CACHE_VERSION}`;

const OFFLINE_URL = new URL("./offline.html", self.registration.scope).href;

const STATIC_FILES = [
  "./offline.html",
  "./offline-app.html",
//   "./offline",

  "./favicon.ico",

  "./assets/pwa/apple-touch-icon.png",
  "./manifest.json",
  "./assets/icon.png",

  "./assets/css/bootstrap.min.css",
  "./assets/css/styles.css",

  "./assets/js/bootstrap.bundle.min.js",
  "./assets/js/jquery-3.7.1.min.js",
  "./assets/js/general.js",

  "./assets/js/offline/offline-db.js",
  "./assets/js/offline/offline-app.js",
  "./assets/js/offline/sync.js",
];

// INSTALL
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);

      // Cache individual files so one missing file
      // doesn't prevent the entire installation.
      const results = await Promise.allSettled(
        STATIC_FILES.map(async (file) => {
          const url = new URL(file, self.registration.scope);

          const response = await fetch(url);

          if (!response.ok) {
            throw new Error(`Failed to cache: ${url.pathname}`);
          }

          await cache.put(url, response);
        }),
      );

      results.forEach((result, index) => {
        if (result.status === "rejected") {
          console.warn(
            "Static cache failed:",
            STATIC_FILES[index],
            result.reason,
          );
        }
      });

      // The offline page is essential.
      const offline = await cache.match(OFFLINE_URL);

      if (!offline) {
        throw new Error("Offline page could not be cached.");
      }

      await self.skipWaiting();
    })(),
  );
});

// ACTIVATE
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(
            (key) =>
              (key.startsWith("cms-static-") ||
                key.startsWith("cms-pages-")) &&
              key !== STATIC_CACHE &&
              key !== PAGE_CACHE,
          )
          .map((key) => caches.delete(key)),
      );

      await self.clients.claim();
    })(),
  );
});

// FETCH
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle same-origin GET requests.
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // Never cache API responses.
  if (url.pathname.includes("/api/")) {
    return;
  }

  // Static assets: cache first.
  if (["style", "script", "image", "font"].includes(request.destination)) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);

        if (cached) {
          return cached;
        }

        const response = await fetch(request);

        if (response.ok) {
          const cache = await caches.open(STATIC_CACHE);
          await cache.put(request, response.clone());
        }

        return response;
      })(),
    );

    return;
  }

  // Navigation: network first.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);

          if (response.ok) {
            const cache = await caches.open(PAGE_CACHE);

            // Avoid caching redirects and responses
            // that should not be stored.
            if (
              response.status === 200 &&
              response.type === "basic" &&
              response.headers.get("Cache-Control")?.includes("no-store") !==
                true
            ) {
              await cache.put(request, response.clone());
            }
          }

          return response;
        } catch (error) {
          const pageCache = await caches.open(PAGE_CACHE);

          const cachedPage = await pageCache.match(request);

          if (cachedPage) {
            return cachedPage;
          }

          //   const staticCache = await caches.open(STATIC_CACHE);

          //   const offlinePage = await staticCache.match(OFFLINE_URL);

          //   if (offlinePage) {
          //     return offlinePage;
          //   }

          //   return new Response("Internet connection unavailable.", {
          //     status: 503,
          //     headers: {
          //       "Content-Type": "text/plain",
          //     },
          //   });

          const staticCache = await caches.open(STATIC_CACHE);

          // First try the requested application shell.
          const cachedApp = await staticCache.match(request);

          if (cachedApp) {
            return cachedApp;
          }

          // Otherwise show the generic offline page.
        //   const offlinePage = await staticCache.match(OFFLINE_URL);

        //   if (offlinePage) {
        //     return offlinePage;
        //   }
        const offlineApp = await staticCache.match(
          new URL("./offline-app.html", self.registration.scope).href,
        );

        if (offlineApp) {
          return offlineApp;
        }

          return new Response("Internet connection unavailable.", {
            status: 503,
            headers: {
              "Content-Type": "text/plain",
            },
          });
        }
      })(),
    );
  }
});
