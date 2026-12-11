import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import type { Backend, NotificationConfig } from "./types";
import { readableError } from "./logic";
import {
  disableDevice,
  enableDevice,
  notificationSupport,
  prepareDevice,
} from "./notifications";

export function NotificationSettings({
  backend,
  demo,
}: {
  backend: Backend;
  demo: boolean;
}) {
  const [config, setConfig] = useState<NotificationConfig | null>(null);
  const [device, setDevice] =
    useState<Awaited<ReturnType<typeof prepareDevice>>>(null);
  const [enabled, setEnabled] = useState(false),
    [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const support = notificationSupport();
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      if (demo) {
        setLoading(false);
        return;
      }
      try {
        const next = await backend.notificationConfig();
        const prepared = await prepareDevice(next);
        const bound = prepared?.subscription
          ? await backend.pushDevice("status", {
              endpoint: prepared.subscription.endpoint,
            })
          : false;
        if (!cancelled) {
          setConfig(next);
          setDevice(prepared);
          setEnabled(bound);
        }
      } catch (e) {
        if (!cancelled) setError(readableError(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [backend, demo, retry]);
  async function toggle() {
    if (!device || !config) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (enabled && device.subscription) {
        await disableDevice(device.subscription, backend);
        setDevice({ ...device, subscription: null });
        setEnabled(false);
        setMessage("Phone reminders are off on this device.");
      } else {
        const subscription = await enableDevice(
          device.registration,
          device.subscription,
          config,
          backend,
        );
        setDevice({ ...device, subscription });
        setEnabled(true);
        setMessage("Phone reminders are on for this device.");
      }
    } catch (e) {
      setError(
        typeof Notification !== "undefined" &&
          Notification.permission === "denied"
          ? "Notifications are blocked. Allow them in your browser or phone settings, then refresh this page."
          : readableError(e),
      );
      setDevice({ ...device, subscription: null });
      setEnabled(false);
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    if (!device || !enabled) return;
    setBusy(true);
    setError("");
    try {
      await device.registration.showNotification("Cock-A-Do", {
        body: "Your device is ready to show reminders.",
        icon: "/icon-192.png",
        tag: "cockado-test",
        data: { url: "/" },
      });
      setMessage(
        "Test shown. This checks your device; scheduled delivery is checked separately.",
      );
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  let hint =
    "Use the same deadline preferences above. Only enable this on your own device.";
  if (demo)
    hint =
      "The demo shows reminders inside the app. It does not send emails or phone notifications.";
  else if (loading) hint = "Checking notification setup…";
  else if (support === "install")
    hint =
      "On iPhone or iPad, open the public site in Safari, choose Share → Add to Home Screen, then open it from there to enable notifications.";
  else if (support === "insecure")
    hint = "Open the secure public site to enable phone notifications.";
  else if (support === "unsupported")
    hint =
      "This browser does not support phone notifications. You can still use in-app and email reminders.";
  else if (!config?.pushReady)
    hint =
      "Phone reminders are waiting for the public site and delivery setup.";
  else if (Notification.permission === "denied")
    hint =
      "Notifications are blocked. Allow them in your browser or phone settings, then refresh this page.";
  return (
    <section
      className="notification-settings"
      aria-label="Notification delivery"
    >
      <h3>
        Phone notifications <span className="small muted">This device</span>
      </h3>
      <p className="small muted">{hint}</p>
      {!demo && config && (
        <p className="small muted">
          {config.emailReady
            ? "Email delivery is ready. Your email preference above controls it."
            : "Email delivery is waiting for sender setup. Your preference will be saved."}
        </p>
      )}
      {!demo && (
        <div className="button-row">
          <button
            type="button"
            onClick={toggle}
            disabled={
              loading ||
              busy ||
              !device ||
              (!enabled && !config?.pushReady) ||
              (!enabled && Notification.permission === "denied")
            }
          >
            {enabled ? <BellOff /> : <Bell />}
            {busy
              ? "Please wait…"
              : enabled
                ? "Turn off on this device"
                : "Enable on this device"}
          </button>
          {enabled && (
            <button type="button" onClick={test} disabled={busy}>
              Test on this device
            </button>
          )}
        </div>
      )}
      {message && (
        <p className="small" role="status">
          {message}
        </p>
      )}
      {error && (
        <>
          <p className="field-error small" role="alert">
            {error}
          </p>
          <button
            className="text-button"
            type="button"
            onClick={() => setRetry(retry + 1)}
            disabled={busy || loading}
          >
            Try again
          </button>
        </>
      )}
    </section>
  );
}
