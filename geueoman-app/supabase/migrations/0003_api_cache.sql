-- Checklist F1: area lists shared by every server instance (Kakao places + Naver 🔥 counts), ≤ 24 h per Kakao policy.
-- Run in Supabase SQL Editor after 0002. Safe to re-run. Server-only (service role); no public access.

create table if not exists api_cache (
  key text primary key,
  value jsonb not null,
  expires_at timestamptz not null
);
create index if not exists api_cache_expires_idx on api_cache (expires_at);
alter table api_cache enable row level security;
