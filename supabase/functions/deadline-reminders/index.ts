import { createClient } from "npm:@supabase/supabase-js@2.120.0";
import { generateRequestDetails } from "npm:web-push@4.0.0";
import { deliverEmailJobs, deliverPushJobs } from "../_shared/reminders.ts";
// Called hourly by Supabase Cron; never by the browser. Secrets live in Edge settings.
Deno.serve(async (request) => {
  if (request.method !== "POST")
    return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("REMINDER_CRON_SECRET");
  if (!secret || request.headers.get("x-reminder-secret") !== secret)
    return new Response("Unauthorized", { status: 401 });
  const key = Deno.env.get("RESEND_API_KEY"),
    from = Deno.env.get("REMINDER_FROM"),
    appUrl = Deno.env.get("APP_URL");
  if (!appUrl)
    return new Response("App URL is not configured", { status: 503 });
  const input = await request.json().catch(() => ({}));
  if (input?.mode === "test-email") {
    // Operator-only test: the caller cannot choose a recipient or enable team email.
    const recipient = Deno.env.get("REMINDER_TEST_EMAIL");
    if (!key || !from || !recipient)
      return new Response("Email test is not configured", { status: 503 });
    try {
      const result = await fetch("https://api.resend.com/emails", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          "Idempotency-Key": `cockado-setup-test/${new Date().toISOString().slice(0, 10)}`,
        },
        body: JSON.stringify({
          from,
          to: [recipient],
          subject: "Cock-A-Do reminder test",
          text: `Your Cock-A-Do email connection works. This is a setup test, not a project deadline reminder.\n\nOpen Cock-A-Do: ${appUrl}\n\nTeam email reminders remain off until a sending domain is verified.`,
        }),
      });
      const response = await result.json().catch(() => ({}));
      return Response.json(
        {
          emailTest: result.ok,
          providerStatus: result.status,
          ...(result.ok ? { id: response.id } : {}),
        },
        { status: result.ok ? 200 : 502 },
      );
    } catch {
      return new Response("Could not send the email test", { status: 502 });
    }
  }
  if (input?.mode)
    return new Response("Unknown reminder mode", { status: 400 });
  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: config, error: configError } = await admin
    .from("workspace_delivery_config")
    .select("*")
    .eq("singleton", true)
    .single();
  if (configError)
    return new Response("Could not load delivery settings", { status: 500 });
  const publicKey = Deno.env.get("VAPID_PUBLIC_KEY"),
    privateKey = Deno.env.get("VAPID_PRIVATE_KEY"),
    subject = Deno.env.get("VAPID_SUBJECT");
  const emailActive = !!(config.email_ready && key && from);
  const pushActive = !!(
    config.push_ready &&
    publicKey &&
    publicKey === config.public_key &&
    privateKey &&
    subject
  );
  if (!emailActive && !pushActive)
    return new Response("Reminder delivery is not configured", { status: 503 });
  const rpc = (name: string, args: Record<string, unknown>) =>
    admin.rpc(name, args);
  // Channels work independently; a missing email sender does not disable phone reminders.
  const email = { sent: 0, failed: 0, skipped: !emailActive };
  const push = { sent: 0, failed: 0, expired: 0, skipped: !pushActive };
  if (emailActive) {
    const { data: jobs, error } = await admin.rpc("workspace_email_jobs");
    if (error) email.failed++;
    else
      Object.assign(
        email,
        await deliverEmailJobs(jobs, { rpc, key: key!, from: from!, appUrl }),
      );
  }
  if (pushActive) {
    const { data: jobs, error } = await admin.rpc("workspace_push_jobs");
    if (error) push.failed++;
    else
      Object.assign(
        push,
        await deliverPushJobs(jobs, {
          rpc,
          appUrl,
          publicKey: publicKey!,
          privateKey: privateKey!,
          subject: subject!,
          buildRequest: generateRequestDetails,
        }),
      );
  }
  return Response.json(
    { email, push },
    { status: email.failed || push.failed ? 502 : 200 },
  );
});
