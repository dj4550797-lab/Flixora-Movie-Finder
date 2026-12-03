-- ============================================================================
-- Flixora Movie ID Finder — Supabase Schema & RLS Migration
-- Run this in your Supabase SQL Editor to enable server-side persistence,
-- admin RBAC, Hero audio language mappings, AdSense settings, 18+ compliance
-- placeholder, and admin audit logging.
-- ============================================================================

-- 1. Admin Users Table (server-side role authority)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null default 'admin' check (role in ('admin', 'super_admin')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

-- Helper function: checks if current authenticated user is an admin
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

create policy "Admins can view admin_users"
  on public.admin_users for select
  using (auth.uid() = user_id or public.is_admin());

-- 2. Hero Audio Language -> YouTube Trailer Mappings
create table if not exists public.hero_trailer_variants (
  id bigint generated always as identity primary key,
  tmdb_id bigint not null,
  media_type text not null check (media_type in ('movie', 'tv')),
  title text not null default '',
  lang_code text not null check (lang_code ~ '^[a-z]{2,5}$'),
  lang_label text not null,
  youtube_video_id text not null check (youtube_video_id ~ '^[A-Za-z0-9_-]{6,20}$'),
  is_active boolean not null default true,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  unique (tmdb_id, media_type, lang_code)
);

alter table public.hero_trailer_variants enable row level security;

create policy "Public can read active hero trailer variants"
  on public.hero_trailer_variants for select
  using (is_active = true or public.is_admin());

create policy "Only admins can insert hero trailer variants"
  on public.hero_trailer_variants for insert
  with check (public.is_admin());

create policy "Only admins can update hero trailer variants"
  on public.hero_trailer_variants for update
  using (public.is_admin())
  with check (public.is_admin());

create policy "Only admins can delete hero trailer variants"
  on public.hero_trailer_variants for delete
  using (public.is_admin());

-- 3. App Settings (Monetization / AdSense & Restricted Content Config)
create table if not exists public.app_settings (
  setting_key text primary key,
  setting_value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);

alter table public.app_settings enable row level security;

-- Public can read sanitized monetization & restricted placeholder status
create policy "Public can read app_settings"
  on public.app_settings for select
  using (true);

create policy "Only admins can upsert app_settings"
  on public.app_settings for insert
  with check (public.is_admin());

create policy "Only admins can update app_settings"
  on public.app_settings for update
  using (public.is_admin())
  with check (public.is_admin());

-- Seed default safe disabled configurations
insert into public.app_settings (setting_key, setting_value)
values
  ('monetization_adsense', '{
    "enabled": false,
    "publisherId": "",
    "autoAds": false,
    "adUnitIds": {
      "homepage": "",
      "movieDetails": "",
      "searchResults": ""
    },
    "placements": {
      "homepage": false,
      "movieDetails": false,
      "searchResults": false,
      "desktop": true,
      "mobile": true
    },
    "excludedPages": ["restricted_18_plus", "admin_panel", "login_modal"],
    "excludedAreas": ["hero_player", "watch_me_modal", "restricted_section"]
  }'::jsonb),
  ('restricted_content_config', '{
    "publishingEnabled": false,
    "ageRating": "18+ / A-Rated",
    "legalReviewCompleted": false,
    "ageVerificationGateReady": false,
    "advisoryMetadata": {
      "title": "Restricted 18+ Vault (Compliance Placeholder)",
      "summary": "Access-controlled area. Publishing remains disabled until lawful distribution rights, reliable age verification, and legal compliance review are verified by an administrator.",
      "contentWarnings": ["Adults Only (18+)", "Compliance Lock Active"]
    }
  }'::jsonb)
on conflict (setting_key) do nothing;

-- 4. Restricted Content Classification & Access-Control Metadata (Disabled by default)
create table if not exists public.restricted_content_items (
  id bigint generated always as identity primary key,
  title text not null,
  age_rating text not null default '18+' check (age_rating in ('18+', 'A', 'NC-17')),
  content_advisory text not null default '',
  rights_verified boolean not null default false,
  legal_review_ref text not null default '',
  is_published boolean not null default false,
  storage_object_path text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.restricted_content_items enable row level security;

-- Only admins can view or manage restricted items until compliance & publishing are active
create policy "Only admins can access restricted_content_items"
  on public.restricted_content_items for all
  using (public.is_admin())
  with check (public.is_admin());

-- 5. Admin Audit Logs (immutable append-only log for admin actions)
create table if not exists public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_user_id uuid references auth.users(id),
  actor_email text not null default '',
  action text not null,
  target_resource text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs enable row level security;

create policy "Only admins can read audit logs"
  on public.admin_audit_logs for select
  using (public.is_admin());

create policy "Only admins can insert audit logs"
  on public.admin_audit_logs for insert
  with check (public.is_admin());

-- 6. Private Storage Bucket for Restricted Media (never public)
insert into storage.buckets (id, name, public)
values ('restricted-media', 'restricted-media', false)
on conflict (id) do nothing;

create policy "Only admins can access restricted-media bucket"
  on storage.objects for all
  using (bucket_id = 'restricted-media' and public.is_admin())
  with check (bucket_id = 'restricted-media' and public.is_admin());
