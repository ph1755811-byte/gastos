-- Agenda a sincronização do Open Finance a cada 6 horas (horário UTC: 00:15, 06:15, 12:15, 18:15)
do $$ begin
  perform cron.unschedule('pluggy-sync');
exception when others then null; end $$;
select cron.schedule('pluggy-sync', '15 */6 * * *', $cron$
  select net.http_post(
    url := 'https://hrlgsxezabxrlxlgwdus.supabase.co/functions/v1/pluggy-sync',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', (select value from public.app_secrets where key = 'cron')),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000)
$cron$);
