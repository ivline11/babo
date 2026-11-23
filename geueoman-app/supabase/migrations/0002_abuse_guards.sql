-- Checklist 6장 ④ / 24단계 ⑤⑥: daily external-API budgets and server-side client fingerprints.
-- Run in Supabase SQL Editor after 0001_init.sql. Safe to re-run.

create table if not exists api_usage (
  day date not null,
  api text not null,
  count int not null default 0,
  primary key (day, api)
);
alter table api_usage enable row level security;

-- Atomically add n calls for today's (KST) counter and return the new total.
create or replace function add_api_usage(p_api text, p_n int, p_day date)
returns int language sql as $$
  insert into api_usage (day, api, count) values (p_day, p_api, p_n)
  on conflict (day, api) do update set count = api_usage.count + excluded.count
  returning count;
$$;

-- Salted hash of IP + user agent (never the raw IP). Used to dedupe Meet Map counts and 👍.
alter table shares add column if not exists client_hash text;
create index if not exists shares_client_hash_idx on shares (client_hash, created_at desc);
