-- Geueoman v1 schema (CLAUDE.md §8.1).
-- All access goes through server routes with the service-role key. RLS is enabled with no
-- public policies, so the anon key (if ever exposed) can read/write nothing.

create table if not exists shares (
  id text primary key,
  created_at timestamptz not null default now(),
  anon_id text,
  query jsonb not null,               -- vibe, when, budget, origin STATION NAMES only
  origin_districts text[] not null default '{}',
  items jsonb not null,               -- selected hotspots + minimal plan fields (Kakao policy)
  decided_hotspot text,
  via_dart boolean not null default false
);
create index if not exists shares_created_idx on shares (created_at desc);

create table if not exists share_reactions (
  share_id text not null references shares(id) on delete cascade,
  hotspot_id text not null,
  anon_id text not null,
  created_at timestamptz not null default now(),
  primary key (share_id, hotspot_id, anon_id)
);

create table if not exists meet_edges (
  week date not null,                 -- Monday of the ISO week (KST)
  origin_district text not null,
  hotspot_id text not null,
  vibe text not null,
  count int not null default 0,
  primary key (week, origin_district, hotspot_id, vibe)
);

create table if not exists events (
  id text primary key,
  source text not null,
  title text not null,
  starts_on date not null,
  ends_on date not null,
  lat double precision,
  lng double precision,
  place_name text,
  url text not null,
  category text,
  summary text,
  fetched_at timestamptz not null default now()
);
create index if not exists events_dates_idx on events (starts_on, ends_on);

create table if not exists sponsored_slots (
  id uuid primary key default gen_random_uuid(),
  hotspot_id text,
  kakao_place_id text,
  event_id text,
  starts_on date not null,
  ends_on date not null,
  label text not null default '광고' check (label = '광고'),
  active boolean not null default false
);

create table if not exists api_cache (
  key text primary key,
  value jsonb not null,
  expires_at timestamptz not null
);

create table if not exists analytics (
  id bigserial primary key,
  anon_id text,
  event text not null,
  props jsonb,
  created_at timestamptz not null default now()
);
create index if not exists analytics_event_idx on analytics (event, created_at);

-- Atomic Meet Map increment (one row per origin district).
create or replace function add_meet_edges(p_week date, p_districts text[], p_hotspot text, p_vibe text)
returns void language sql as $$
  insert into meet_edges (week, origin_district, hotspot_id, vibe, count)
  select p_week, d, p_hotspot, p_vibe, 1 from unnest(p_districts) as d
  on conflict (week, origin_district, hotspot_id, vibe) do update set count = meet_edges.count + 1;
$$;

alter table shares enable row level security;
alter table share_reactions enable row level security;
alter table meet_edges enable row level security;
alter table events enable row level security;
alter table sponsored_slots enable row level security;
alter table api_cache enable row level security;
alter table analytics enable row level security;
