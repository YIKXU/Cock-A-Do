export type Job = {
  id: string;
  token: string;
  kind: string;
  payload: Record<string, string>;
};
export type PushJob = Job & {
  subscription: { endpoint: string; keys: { p256dh: string; auth: string } };
};
type Rpc = (
  name: string,
  args: Record<string, unknown>,
) => PromiseLike<{ error: unknown }>;
type DeliveryOptions = { rpc: Rpc; fetcher?: typeof fetch; appUrl: string };

export function reminderUrl(appUrl: string, payload: Job["payload"]) {
  const url = new URL("/", appUrl);
  if (url.protocol !== "https:" && url.hostname !== "localhost")
    throw new Error("Use a secure app URL.");
  url.searchParams.set("project", payload.projectId);
  url.searchParams.set("view", "overview");
  if (payload.deliverableId) url.hash = `deliverable-${payload.deliverableId}`;
  return url.href;
}
export async function deliverEmailJobs(
  jobs: Job[],
  options: DeliveryOptions & { key: string; from: string },
) {
  let sent = 0,
    failed = 0;
  const fetcher = options.fetcher ?? fetch;
  let previousStart = 0;
  for (const job of jobs) {
    try {
      // Space email requests to reduce rate limiting, including fast responses.
      const delay = Math.max(0, 550 - (Date.now() - previousStart));
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      previousStart = Date.now();
      const p = job.payload;
      const result = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(4000),
        headers: {
          Authorization: `Bearer ${options.key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `deadline/${job.id}`,
        },
        body: JSON.stringify({
          from: options.from,
          to: [p.email],
          subject: `${job.kind === "overdue" ? "Overdue" : "Coming up"}: ${p.title}`,
          text: `${p.projectName}\n\n${p.title} is ${job.kind === "overdue" ? "overdue" : "due"} on ${p.dueDate}.\n\nOpen Cock-A-Do: ${reminderUrl(options.appUrl, p)}\n\nChange or turn off email reminders in your Cock-A-Do account preferences.`,
        }),
      });
      if (!result.ok) {
        failed++;
        continue;
      }
      const { error } = await options.rpc("workspace_email_sent", {
        p_id: job.id,
        p_token: job.token,
      });
      if (error) failed++;
      else sent++;
    } catch {
      failed++;
    }
  }
  return { sent, failed };
}
type RequestBuilder = (
  subscription: PushJob["subscription"],
  payload: string,
  options: {
    vapidDetails: { subject: string; publicKey: string; privateKey: string };
    TTL: number;
    urgency: "normal";
    topic: string;
  },
) => {
  endpoint: string;
  method: string;
  headers: Record<string, string | number>;
  body: Uint8Array;
};
export async function deliverPushJobs(
  jobs: PushJob[],
  options: DeliveryOptions & {
    publicKey: string;
    privateKey: string;
    subject: string;
    buildRequest: RequestBuilder;
  },
) {
  let sent = 0,
    failed = 0,
    expired = 0;
  const fetcher = options.fetcher ?? fetch;
  await Promise.all(
    jobs.map(async (job) => {
      try {
        const request = options.buildRequest(
          job.subscription,
          JSON.stringify({
            id: job.id,
            kind: job.kind,
            url: reminderUrl(options.appUrl, job.payload),
          }),
          {
            vapidDetails: {
              subject: options.subject,
              publicKey: options.publicKey,
              privateKey: options.privateKey,
            },
            TTL: 3600,
            urgency: "normal",
            topic: job.id.replace(/-/g, ""),
          },
        );
        const result = await fetcher(request.endpoint, {
          method: request.method,
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: Object.fromEntries(
            Object.entries(request.headers).map(([k, v]) => [k, String(v)]),
          ),
          body: new Uint8Array(request.body).buffer,
        });
        const gone = result.status === 404 || result.status === 410;
        if (!result.ok && !gone) {
          failed++;
          return;
        }
        const { error } = await options.rpc("workspace_push_result", {
          p_id: job.id,
          p_token: job.token,
          p_expired: gone,
        });
        if (error) failed++;
        else if (gone) expired++;
        else sent++;
      } catch {
        failed++;
      }
    }),
  );
  return { sent, failed, expired };
}
