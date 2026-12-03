-- ============================================================================
-- Flixora Analytics RPC (Works on GitHub Pages without Node.js server.js)
-- Run in Supabase SQL Editor
-- ============================================================================

insert into public.app_settings (setting_key, setting_value)
values ('site_analytics', '{"visits":0,"clicks":0,"impressions":0,"adult18Visits":0,"searches":0,"recentEvents":[]}'::jsonb)
on conflict (setting_key) do nothing;

create or replace function public.increment_flixora_analytics(
  ev_type text,
  ev_label text default '',
  ev_count integer default 1
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  cur jsonb;
  v_visits bigint;
  v_clicks bigint;
  v_imp bigint;
  v_a18 bigint;
  v_srch bigint;
  v_events jsonb;
  v_new_ev jsonb;
begin
  select setting_value into cur from public.app_settings where setting_key = 'site_analytics' for update;
  if cur is null then
    cur := '{"visits":0,"clicks":0,"impressions":0,"adult18Visits":0,"searches":0,"recentEvents":[]}'::jsonb;
  end if;

  v_visits := coalesce((cur->>'visits')::bigint, 0);
  v_clicks := coalesce((cur->>'clicks')::bigint, 0);
  v_imp := coalesce((cur->>'impressions')::bigint, 0);
  v_a18 := coalesce((cur->>'adult18Visits')::bigint, 0);
  v_srch := coalesce((cur->>'searches')::bigint, 0);
  v_events := coalesce(cur->'recentEvents', '[]'::jsonb);

  if ev_type = 'visit' then v_visits := v_visits + 1;
  elsif ev_type = 'click' then v_clicks := v_clicks + 1;
  elsif ev_type = 'impression' then v_imp := v_imp + greatest(1, least(50, coalesce(ev_count, 1)));
  elsif ev_type = 'adult18' then v_a18 := v_a18 + 1;
  elsif ev_type = 'search' then v_srch := v_srch + 1;
  end if;

  v_new_ev := jsonb_build_object(
    'type', left(coalesce(ev_type, ''), 20),
    'label', left(coalesce(ev_label, ''), 80),
    'ts', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );

  v_events := jsonb_path_query_array(jsonb_build_array(v_new_ev) || v_events, '$[0 to 29]');

  update public.app_settings
  set setting_value = jsonb_build_object(
    'visits', v_visits,
    'clicks', v_clicks,
    'impressions', v_imp,
    'adult18Visits', v_a18,
    'searches', v_srch,
    'recentEvents', v_events
  ),
  updated_at = now()
  where setting_key = 'site_analytics';
end;
$$;

grant execute on function public.increment_flixora_analytics(text, text, integer) to anon, authenticated;
