/* Avisos no aparelho e tela de "sem internet" do aplicativo. Não guarda páginas nem dados. */
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!DOCTYPE html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Sem internet</title><body style="display:grid;min-height:90vh;place-content:center;gap:16px;font-family:sans-serif;text-align:center;color:#e7f5ff;background:#050b18"><h1>Sem internet</h1><p>Confira a conexão.</p><a href="" style="color:#5cecff">Tentar de novo</a></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } })));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url;
  if (!url || new URL(url).origin !== self.location.origin) return;
  event.waitUntil(self.clients.matchAll({ type: "window" }).then((pages) => {
    const page = pages.find((item) => item.focused) || pages[0];
    if (!page) return self.clients.openWindow(url);
    return page.focus().then(() => page.navigate(url)).catch(() => self.clients.openWindow(url));
  }));
});
