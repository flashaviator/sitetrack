-- SiteTrack update 2: crews and work activities, level/elevation dropdowns,
-- per-user report email preference, site organization chart.
-- Run once in Supabase Dashboard > SQL Editor > New query > paste > Run.
-- Safe on an existing database: it only adds columns, tables and views.

-- ============ Sites: dropdown sizes ============
alter table public.sites add column if not exists level_count integer not null default 30
  check (level_count between 1 and 200);
alter table public.sites add column if not exists elevation_count integer not null default 4
  check (elevation_count between 1 and 26);

-- ============ Report email preference ============
-- instant: one email per report; digest: one combined site report a day at digest_hour (Dubai time); off.
alter table public.profiles add column if not exists report_email text not null default 'instant'
  check (report_email in ('instant', 'digest', 'off'));
alter table public.profiles add column if not exists digest_hour integer not null default 19
  check (digest_hour between 0 and 23);
update public.profiles set report_email = 'off' where not email_notifications;

-- Digests already sent, so an hourly run never sends twice.
create table if not exists public.digest_log (
  user_id uuid not null references public.profiles(id) on delete cascade,
  digest_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, digest_date)
);
alter table public.digest_log enable row level security; -- server only, no policies

-- ============ Organization: who reports to whom on a site ============
alter table public.site_members add column if not exists reports_to uuid
  references public.profiles(id) on delete set null;

-- ============ Work activities catalogue ============
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  unit text not null,
  active boolean not null default true,
  sort integer not null default 100,
  created_at timestamptz not null default now()
);
alter table public.activities enable row level security;
create policy "activities read" on public.activities for select using (public.is_active_user());
create policy "activities manage" on public.activities for all using (public.is_manager()) with check (public.is_manager());

insert into public.activities (name, unit, sort) values
  ('Fascia Panel Fixed', 'Nos', 10),
  ('Adaptor', 'Meters', 20),
  ('U Clip', 'Nos', 30),
  ('Silicone Application', 'Meters', 40),
  ('Backpan Silicone Application', 'Panels', 50),
  ('Gypsum Board Fixing', 'Panels', 60)
on conflict (name) do nothing;

-- ============ Crews and their activities in a daily report ============
create table if not exists public.report_crews (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  position integer not null default 1,
  workers integer not null default 0 check (workers between 0 and 500),
  level text,
  elevation text
);
create index if not exists report_crews_report_idx on public.report_crews (report_id);

create table if not exists public.report_activities (
  id uuid primary key default gen_random_uuid(),
  crew_id uuid not null references public.report_crews(id) on delete cascade,
  activity_id uuid not null references public.activities(id),
  qty numeric(14,2) not null default 0 check (qty >= 0),
  level text,      -- overrides the crew's level when the crew worked in several places
  elevation text,
  remarks text
);
create index if not exists report_activities_crew_idx on public.report_activities (crew_id);

alter table public.report_crews enable row level security;
alter table public.report_activities enable row level security;

create policy "crews read" on public.report_crews for select using (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and (public.is_site_member(r.site_id) or public.is_manager())));
create policy "crews write" on public.report_crews for all using (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())))
  with check (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())));

create policy "crew activities read" on public.report_activities for select using (
  exists (select 1 from public.report_crews c join public.daily_reports r on r.id = c.report_id
          where c.id = crew_id and (public.is_site_member(r.site_id) or public.is_manager())));
create policy "crew activities write" on public.report_activities for all using (
  exists (select 1 from public.report_crews c join public.daily_reports r on r.id = c.report_id
          where c.id = crew_id and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())))
  with check (
  exists (select 1 from public.report_crews c join public.daily_reports r on r.id = c.report_id
          where c.id = crew_id and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())));

-- ============ Material lines get level and elevation too ============
alter table public.daily_report_items add column if not exists level text;
alter table public.daily_report_items add column if not exists elevation text;

create or replace view public.report_lines
with (security_invoker = true) as
select
  i.id, i.report_id, r.site_id, r.report_date, r.submitted_by,
  i.material_id, m.code as material_code, m.name as material_name,
  m.category, m.unit,
  i.qty_received, i.qty_consumed, i.qty_required, i.required_by,
  i.location, i.remarks, i.level, i.elevation
from public.daily_report_items i
join public.daily_reports r on r.id = i.report_id
join public.materials m on m.id = i.material_id;

-- Activity rows flattened with crew and report, for dashboards and exports.
create or replace view public.activity_lines
with (security_invoker = true) as
select
  a.id, c.report_id, r.site_id, r.report_date, r.submitted_by,
  c.id as crew_id, c.position as crew_position, c.workers,
  a.activity_id, act.name as activity_name, act.unit,
  a.qty, coalesce(a.level, c.level) as level, coalesce(a.elevation, c.elevation) as elevation, a.remarks
from public.report_activities a
join public.report_crews c on c.id = a.crew_id
join public.daily_reports r on r.id = c.report_id
join public.activities act on act.id = a.activity_id;
