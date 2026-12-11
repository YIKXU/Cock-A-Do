-- Run once AFTER deploying deadline-reminders and setting its secrets.
-- In Supabase Vault create `cockado_project_url` and `cockado_reminder_secret`.
-- The latter must match the Edge Function's REMINDER_CRON_SECRET.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
select cron.schedule('cockado-deadline-reminders','0 * * * *',$job$
 select net.http_post(
  url := (select decrypted_secret from vault.decrypted_secrets where name='cockado_project_url') || '/functions/v1/deadline-reminders',
  headers := jsonb_build_object('Content-Type','application/json','x-reminder-secret',(select decrypted_secret from vault.decrypted_secrets where name='cockado_reminder_secret')),
  body := '{}'::jsonb,
  -- Allow a full delivery batch to finish before the HTTP client disconnects.
  timeout_milliseconds := 120000
 );
$job$);
