// Push only: the app itself is not cached, so students always get the latest workspace.
self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data?.json() ?? {};
  } catch {
    /* Always show a visible fallback. */
  }
  event.waitUntil(
    self.registration.showNotification("Cock-A-Do", {
      body:
        payload.kind === "overdue"
          ? "A shared deliverable is overdue. Open your team overview."
          : "A shared deliverable is coming up. Open your team overview.",
      icon: "/icon-192.png",
      badge: "/favicon-64x64.png",
      tag:
        typeof payload.id === "string"
          ? `deadline-${payload.id}`
          : "cockado-deadline",
      data: { url: safeUrl(payload.url) },
    }),
  );
});
function safeUrl(value) {
  try {
    const url = new URL(
      typeof value === "string" ? value : "/",
      self.location.origin,
    );
    return url.origin === self.location.origin
      ? url.href
      : self.location.origin + "/";
  } catch {
    return self.location.origin + "/";
  }
}
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data?.url);
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          const navigated = await client.navigate(url);
          if (navigated) {
            await navigated.focus();
            return;
          }
        } catch {
          /* An old window may have closed. Open a new one below. */
        }
      }
      await self.clients.openWindow(url);
    })(),
  );
});
