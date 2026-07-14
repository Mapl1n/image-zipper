/**
 * sw.js — Service Worker for Image Zipper PWA
 * Cache-first strategy for app shell resources.
 */
'use strict';

var CACHE_NAME = 'image-zipper-v1';

var APP_SHELL = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/file-handler.js',
  './js/image-store.js',
  './js/zip-engine.js',
  './js/ui-controller.js',
  './js/utils.js',
  './lib/jszip.min.js',
  './manifest.json'
];

// ---- Install: Cache all app shell resources ----
self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // addAll rejects on any single failure; catch gracefully so one missing
      // icon doesn't break the entire SW install
      return Promise.allSettled(
        APP_SHELL.map(function (url) {
          return cache.add(url).catch(function (err) {
            console.warn('SW: failed to cache', url, err.message);
          });
        })
      );
    })
  );
  self.skipWaiting();
});

// ---- Activate: Clean old caches ----
self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; })
          .map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

// ---- Fetch: Cache-first for same-origin, network-only for everything else ----
self.addEventListener('fetch', function (event) {
  var url = new URL(event.request.url);

  // Only cache same-origin requests
  if (url.origin !== self.location.origin) return;

  // Skip chrome-extension and other non-http(s) requests
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) {
        // Return cached; also update cache in background
        fetch(event.request).then(function (response) {
          if (response && response.status === 200) {
            caches.open(CACHE_NAME).then(function (cache) {
              cache.put(event.request, response);
            });
          }
        }).catch(function () { /* ignore network errors */ });
        return cached;
      }
      return fetch(event.request).catch(function () {
        // Offline fallback for navigation requests
        if (event.request.mode === 'navigate') {
          return caches.match('./index.html');
        }
        // For other requests, just fail
        return new Response('Offline', { status: 503 });
      });
    })
  );
});
