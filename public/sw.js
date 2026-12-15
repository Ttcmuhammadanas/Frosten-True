self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  // നെറ്റ്‌വർക്ക് വഴി ലൈവ് ഡാറ്റ എടുക്കുന്നു
  event.respondWith(fetch(event.request));
});