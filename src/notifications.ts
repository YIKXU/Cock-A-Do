import type { Backend, NotificationConfig } from "./types";

export function notificationSupport(
  env = window,
): "supported" | "install" | "insecure" | "unsupported" {
  const ios =
    /iPad|iPhone|iPod/.test(env.navigator.userAgent) ||
    (env.navigator.platform === "MacIntel" && env.navigator.maxTouchPoints > 1);
  if (
    ios &&
    !env.matchMedia("(display-mode: standalone)").matches &&
    !(env.navigator as Navigator & { standalone?: boolean }).standalone
  )
    return "install";
  if (!env.isSecureContext) return "insecure";
  if (
    !("serviceWorker" in env.navigator) ||
    !("PushManager" in env) ||
    !("Notification" in env)
  )
    return "unsupported";
  return "supported";
}
export function publicKeyBytes(key: string) {
  const raw = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (key.length % 4)) % 4),
  );
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
export function subscriptionMatches(
  subscription: PushSubscription,
  key: string,
) {
  const saved = subscription.options.applicationServerKey;
  if (!saved) return false;
  return (
    Array.from(new Uint8Array(saved)).join(",") ===
    Array.from(publicKeyBytes(key)).join(",")
  );
}
export async function prepareDevice(config: NotificationConfig) {
  if (notificationSupport() !== "supported") return null;
  const previous = await navigator.serviceWorker.getRegistration("/");
  // Turning delivery off on the server must not hide a member's device opt-out.
  if (!config.pushReady && !previous) return null;
  if (config.pushReady)
    await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error("Notification setup took too long. Try again.")),
        10000,
      ),
    ),
  ]);
  let subscription = await registration.pushManager.getSubscription();
  if (
    subscription &&
    config.pushReady &&
    !subscriptionMatches(subscription, config.publicKey)
  ) {
    await subscription.unsubscribe();
    subscription = null;
  }
  return { registration, subscription };
}
// Call directly from the Enable button. Safari requires subscribe() during the user gesture.
export async function enableDevice(
  registration: ServiceWorkerRegistration,
  existing: PushSubscription | null,
  config: NotificationConfig,
  backend: Pick<Backend, "pushDevice">,
) {
  if (!config.pushReady || !config.publicKey)
    throw new Error("Phone reminders are not set up yet.");
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: publicKeyBytes(config.publicKey),
    }));
  try {
    const json = subscription.toJSON();
    await backend.pushDevice("save", {
      endpoint: subscription.endpoint,
      keys: json.keys,
    });
    return subscription;
  } catch (error) {
    await subscription.unsubscribe().catch(() => false);
    throw error;
  }
}
export async function disableDevice(
  subscription: PushSubscription,
  backend: Pick<Backend, "pushDevice">,
) {
  try {
    await backend.pushDevice("remove", { endpoint: subscription.endpoint });
  } finally {
    // Stop this browser receiving pushes even when the server cannot be reached.
    await subscription.unsubscribe();
  }
}
export async function disconnectDevice(backend: Pick<Backend, "pushDevice">) {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  if (subscription) await disableDevice(subscription, backend);
}
