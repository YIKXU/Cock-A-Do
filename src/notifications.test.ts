import { afterEach, describe, expect, it, vi } from "vitest";
import {
  enableDevice,
  disableDevice,
  notificationSupport,
  publicKeyBytes,
} from "./notifications";
import {
  deliverEmailJobs,
  deliverPushJobs,
  reminderUrl,
} from "../supabase/functions/_shared/reminders";
import type { PushJob } from "../supabase/functions/_shared/reminders";
import { generateRequestDetails, generateVAPIDKeys } from "web-push";
import { createECDH, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

afterEach(() => vi.unstubAllGlobals());
const config = {
  publicKey: generateVAPIDKeys().publicKey,
  pushReady: true,
  emailReady: false,
};
function device() {
  const unsubscribe = vi.fn(async () => true);
  const subscription = {
    endpoint: "https://fcm.googleapis.com/fcm/send/test",
    toJSON: () => ({ keys: { p256dh: "key", auth: "auth" } }),
    unsubscribe,
  } as unknown as PushSubscription;
  const subscribe = vi.fn(async () => subscription);
  const registration = {
    pushManager: { subscribe },
  } as unknown as ServiceWorkerRegistration;
  return { subscription, subscribe, registration, unsubscribe };
}
describe("device permission and subscription lifecycle", () => {
  it("starts subscribing in the button gesture and rolls back a failed account save", async () => {
    const d = device(),
      pushDevice = vi.fn(async () => {
        throw new Error("offline");
      });
    const pending = enableDevice(d.registration, null, config, { pushDevice });
    expect(d.subscribe).toHaveBeenCalledOnce();
    await expect(pending).rejects.toThrow("offline");
    expect(d.unsubscribe).toHaveBeenCalledOnce();
  });
  it("does not request permission before server setup and unsubscribes even when removal fails", async () => {
    const d = device(),
      pushDevice = vi.fn(async () => {
        throw new Error("offline");
      });
    await expect(
      enableDevice(
        d.registration,
        null,
        { ...config, pushReady: false },
        { pushDevice },
      ),
    ).rejects.toThrow("not set up");
    expect(d.subscribe).not.toHaveBeenCalled();
    await expect(disableDevice(d.subscription, { pushDevice })).rejects.toThrow(
      "offline",
    );
    expect(d.unsubscribe).toHaveBeenCalledOnce();
  });
  it("explains iPhone installation before requiring browser push APIs", () => {
    const env = {
      navigator: { userAgent: "iPhone", platform: "iPhone", maxTouchPoints: 5 },
      matchMedia: () => ({ matches: false }),
      isSecureContext: true,
    };
    expect(
      notificationSupport(env as unknown as Window & typeof globalThis),
    ).toBe("install");
    expect(publicKeyBytes(config.publicKey)).toHaveLength(65);
  });
});

function pushJob(): PushJob {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    id: "00000000-0000-4000-8000-000000000001",
    token: "lease",
    kind: "upcoming",
    subscription: {
      endpoint: "https://fcm.googleapis.com/fcm/send/test",
      keys: {
        p256dh: ecdh.getPublicKey().toString("base64url"),
        auth: randomBytes(16).toString("base64url"),
      },
    },
    payload: {
      projectId: "project",
      deliverableId: "deliverable",
      email: "test@example.com",
      title: "Report",
      dueDate: "2026-12-12",
      projectName: "Marketing",
    },
  };
}
describe("background reminder delivery", () => {
  it("encrypts a real Web Push request and acknowledges only successful delivery", async () => {
    const job = pushJob(),
      keys = generateVAPIDKeys();
    const rpc = vi.fn(async () => ({ error: null }));
    const fetcher = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        expect(new Headers(init?.headers).get("Authorization")).toMatch(
          /^vapid /,
        );
        expect(new Headers(init?.headers).get("Content-Encoding")).toBe(
          "aes128gcm",
        );
        expect(Buffer.from(init?.body as ArrayBuffer).toString()).not.toContain(
          "project",
        );
        return new Response(null, { status: 201 });
      },
    );
    expect(
      await deliverPushJobs([job], {
        rpc,
        fetcher: fetcher as typeof fetch,
        appUrl: "https://cockado.example",
        ...keys,
        subject: "mailto:test@example.com",
        buildRequest: generateRequestDetails,
      }),
    ).toEqual({ sent: 1, failed: 0, expired: 0 });
    expect(rpc).toHaveBeenCalledWith("workspace_push_result", {
      p_id: job.id,
      p_token: "lease",
      p_expired: false,
    });
  });
  it("removes expired subscriptions and leaves temporary failures retryable", async () => {
    const rpc = vi.fn(
        async (_name: string, _args: Record<string, unknown>) => ({
          error: null,
        }),
      ),
      keys = generateVAPIDKeys();
    const options = {
      rpc,
      appUrl: "https://cockado.example",
      ...keys,
      subject: "mailto:test@example.com",
      buildRequest: generateRequestDetails,
    };
    expect(
      await deliverPushJobs([pushJob()], {
        ...options,
        fetcher: vi.fn(
          async () => new Response(null, { status: 410 }),
        ) as typeof fetch,
      }),
    ).toEqual({ sent: 0, failed: 0, expired: 1 });
    expect(rpc.mock.calls[0][1]).toMatchObject({ p_expired: true });
    rpc.mockClear();
    expect(
      await deliverPushJobs([pushJob()], {
        ...options,
        fetcher: vi.fn(
          async () => new Response(null, { status: 503 }),
        ) as typeof fetch,
      }),
    ).toEqual({ sent: 0, failed: 1, expired: 0 });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("preserves Resend idempotency and links email to the project overview", async () => {
    const job = pushJob(),
      rpc = vi.fn(async () => ({ error: null }));
    const fetcher = vi.fn(
      async (_url: string | URL | Request, init?: RequestInit) => {
        expect(new Headers(init?.headers).get("Idempotency-Key")).toBe(
          `deadline/${job.id}`,
        );
        expect(JSON.parse(String(init?.body)).text).toContain(
          "?project=project&view=overview#deliverable-deliverable",
        );
        return new Response(null, { status: 200 });
      },
    );
    expect(
      await deliverEmailJobs([job], {
        rpc,
        fetcher: fetcher as typeof fetch,
        appUrl: "https://cockado.example",
        key: "test-only",
        from: "test@example.com",
      }),
    ).toEqual({ sent: 1, failed: 0 });
    expect(rpc).toHaveBeenCalledOnce();
    expect(() => reminderUrl("http://public.example", job.payload)).toThrow(
      "secure",
    );
  });
});

describe("notification service worker", () => {
  function worker() {
    const handlers: Record<string, (e: unknown) => void> = {};
    const showNotification = vi.fn(async () => undefined),
      openWindow = vi.fn(async () => undefined);
    runInNewContext(
      readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"),
      {
        URL,
        self: {
          location: { origin: "https://cockado.example" },
          addEventListener: (name: string, cb: (e: unknown) => void) => {
            handlers[name] = cb;
          },
          registration: { showNotification },
          clients: { matchAll: async () => [], openWindow },
        },
      },
    );
    return { handlers, showNotification, openWindow };
  }
  it("always displays a notification and prevents links opening another origin", async () => {
    const w = worker();
    let pending: Promise<unknown> | undefined;
    w.handlers.push({
      data: {
        json: () => ({
          id: "stable-id",
          url: "https://attacker.example",
          kind: "overdue",
        }),
      },
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    await pending;
    expect(w.showNotification).toHaveBeenCalledWith(
      "Cock-A-Do",
      expect.objectContaining({
        tag: "deadline-stable-id",
        data: { url: "https://cockado.example/" },
      }),
    );
    w.handlers.notificationclick({
      notification: {
        close: vi.fn(),
        data: { url: "https://attacker.example" },
      },
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    await pending;
    expect(w.openWindow).toHaveBeenCalledWith("https://cockado.example/");
    w.handlers.push({
      data: {
        json: () => {
          throw new Error("malformed");
        },
      },
      waitUntil: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    await pending;
    expect(w.showNotification).toHaveBeenCalledTimes(2);
  });
});
