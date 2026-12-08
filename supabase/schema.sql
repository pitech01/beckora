-- Beckora schema. Run once in the Supabase SQL editor.

create table if not exists services (
  id serial primary key,
  slug text unique not null,
  name text not null,
  category text,                       -- cdn | devtools | hosting | payments | chain | ai | cloud | demo
  probe_url text not null,
  probe_method text not null default 'GET',  -- GET | POST (POST used for Solana JSON-RPC getHealth)
  probe_body jsonb,                    -- JSON body for POST probes
  statuspage_url text,                 -- base URL, e.g. https://www.githubstatus.com
  statuspage_component text,           -- optional component name to filter incidents
  is_demo boolean default false,
  created_at timestamptz default now()
);

create table if not exists checks (
  id bigserial primary key,
  service_id int references services on delete cascade,
  region text not null,
  ok boolean not null,
  status_code int,
  latency_ms int,
  error text,
  checked_at timestamptz default now()
);
create index if not exists checks_service_time_idx on checks (service_id, checked_at desc);
create index if not exists checks_region_time_idx on checks (region, checked_at desc);

create table if not exists incidents (
  id text primary key,                 -- provider incident id
  service_id int references services on delete cascade,
  name text,
  impact text,                         -- none | minor | major | critical
  status text,
  started_at timestamptz,
  resolved_at timestamptz,
  url text,
  raw jsonb,
  fetched_at timestamptz default now()
);
create index if not exists incidents_service_time_idx on incidents (service_id, started_at desc);

create table if not exists markets (
  id uuid primary key default gen_random_uuid(),
  market_pda text unique,
  service_id int references services,
  question text not null,
  rule jsonb not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  status text not null default 'open', -- open | resolving | resolved_yes | resolved_no | failed
  created_tx text,
  resolved_outcome text,               -- YES | NO
  evidence jsonb,
  evidence_hash text,
  resolve_tx text,
  memo_tx text,
  resolve_attempts int not null default 0,  -- worker retries, max 5 then admin override
  last_error text,
  resolved_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists markets_status_end_idx on markets (status, window_end);

create table if not exists app_state (key text primary key, value jsonb);
insert into app_state values ('demo_service_up', 'true') on conflict (key) do nothing;

-- RLS: anyone may read; writes only through the service role (worker / API routes), which bypasses RLS.
alter table services  enable row level security;
alter table checks    enable row level security;
alter table incidents enable row level security;
alter table markets   enable row level security;
alter table app_state enable row level security;

drop policy if exists "public read" on services;
drop policy if exists "public read" on checks;
drop policy if exists "public read" on incidents;
drop policy if exists "public read" on markets;
drop policy if exists "public read" on app_state;
create policy "public read" on services  for select to anon, authenticated using (true);
create policy "public read" on checks    for select to anon, authenticated using (true);
create policy "public read" on incidents for select to anon, authenticated using (true);
create policy "public read" on markets   for select to anon, authenticated using (true);
create policy "public read" on app_state for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Read-only aggregates for the UI (safe to re-run).

-- Checks grouped into `p_buckets` equal time buckets over the last `p_hours`.
-- region = 'all' unless p_by_region is true.
create or replace function service_buckets(
  p_hours int default 24,
  p_buckets int default 90,
  p_service_id int default null,
  p_by_region boolean default false
)
returns table (service_id int, region text, bucket int, total int, failed int, avg_latency int)
language sql stable
set search_path = public
as $$
  select
    c.service_id,
    case when p_by_region then c.region else 'all' end as region,
    least(
      p_buckets - 1,
      floor(extract(epoch from (c.checked_at - (now() - make_interval(hours => p_hours))))
            / (p_hours * 3600.0 / p_buckets))
    )::int as bucket,
    count(*)::int as total,
    (count(*) filter (where not c.ok))::int as failed,
    (avg(c.latency_ms) filter (where c.ok))::int as avg_latency
  from checks c
  where c.checked_at >= now() - make_interval(hours => p_hours)
    and (p_service_id is null or c.service_id = p_service_id)
  group by 1, 2, 3;
$$;

-- Most recent check per service and region (current status + worker heartbeat).
create or replace function latest_checks()
returns setof checks
language sql stable
set search_path = public
as $$
  select distinct on (service_id, region) *
  from checks
  where checked_at >= now() - interval '1 day'
  order by service_id, region, checked_at desc;
$$;

grant execute on function service_buckets(int, int, int, boolean) to anon, authenticated;
grant execute on function latest_checks() to anon, authenticated;
