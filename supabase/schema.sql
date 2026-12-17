-- SiteTrack schema for Supabase (Postgres).
-- Run once in Supabase Dashboard > SQL Editor > New query > paste > Run.
-- After this file, run every file in supabase/migrations/ in order.

-- ============ Types ============
create type public.user_role as enum ('admin', 'pm', 'site_engineer', 'foreman');
create type public.report_status as enum ('submitted', 'reviewed');

-- ============ Profiles ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  phone text,
  role public.user_role not null default 'foreman',
  active boolean not null default true,
  email_notifications boolean not null default true,
  locale text not null default 'en' check (locale in ('en', 'ar')),
  created_at timestamptz not null default now()
);

-- Create a profile for every new auth user. The very first user becomes admin.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  first_user boolean;
begin
  select not exists (select 1 from public.profiles) into first_user;
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    -- Role is never taken from sign-up data; admins set it in the app.
    case when first_user then 'admin'::public.user_role else 'foreman'::public.user_role end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============ Helper functions (used by security policies) ============
create or replace function public.my_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() = 'admin', false)
$$;

create or replace function public.is_manager()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.my_role() in ('admin', 'pm'), false)
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select public.my_role() is not null
$$;

-- ============ Sites ============
create table public.sites (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  location text,
  client text,
  status text not null default 'active' check (status in ('active', 'on_hold', 'closed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.site_members (
  site_id uuid not null references public.sites(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (site_id, user_id)
);

create or replace function public.is_site_member(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.site_members m
    where m.site_id = sid and m.user_id = auth.uid() and public.is_active_user()
  )
$$;

-- ============ Material catalogue ============
create table public.materials (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null,
  unit text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ============ Daily reports ============
create table public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites(id) on delete cascade,
  report_date date not null default current_date,
  submitted_by uuid not null references public.profiles(id),
  manpower integer check (manpower >= 0),
  work_done text,
  notes text,
  status public.report_status not null default 'submitted',
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (site_id, report_date, submitted_by)
);

create table public.daily_report_items (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  material_id uuid not null references public.materials(id),
  qty_received numeric(14,2) not null default 0 check (qty_received >= 0),
  qty_consumed numeric(14,2) not null default 0 check (qty_consumed >= 0),
  qty_required numeric(14,2) not null default 0 check (qty_required >= 0),
  required_by date,
  location text,           -- e.g. "Block A, Level 4, East elevation"
  remarks text
);

create index on public.daily_reports (site_id, report_date);
create index on public.daily_report_items (report_id);
create index on public.daily_report_items (material_id);

-- Item rows flattened with their report, for dashboards.
create or replace view public.report_lines
with (security_invoker = true) as
select
  i.id, i.report_id, r.site_id, r.report_date, r.submitted_by,
  i.material_id, m.code as material_code, m.name as material_name,
  m.category, m.unit,
  i.qty_received, i.qty_consumed, i.qty_required, i.required_by,
  i.location, i.remarks
from public.daily_report_items i
join public.daily_reports r on r.id = i.report_id
join public.materials m on m.id = i.material_id;

-- ============ Chat ============
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  name text,
  is_group boolean not null default true,
  site_id uuid references public.sites(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  is_owner boolean not null default false,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  body text not null check (length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages (conversation_id, created_at);

create or replace function public.is_conversation_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = auth.uid()
  )
$$;

create or replace function public.is_conversation_owner(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from public.conversation_members
    where conversation_id = cid and user_id = auth.uid() and is_owner
  )
$$;

create or replace function public.touch_conversation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.conversations set last_message_at = new.created_at where id = new.conversation_id;
  return new;
end $$;

create trigger on_message_created
  after insert on public.messages
  for each row execute function public.touch_conversation();

-- Live chat updates
alter publication supabase_realtime add table public.messages;

-- ============ Row level security ============
alter table public.profiles enable row level security;
alter table public.sites enable row level security;
alter table public.site_members enable row level security;
alter table public.materials enable row level security;
alter table public.daily_reports enable row level security;
alter table public.daily_report_items enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;

-- Profiles: every active user can see the team directory; users edit their own
-- name/phone/preferences; only admins change roles and active status.
create policy "profiles read" on public.profiles for select using (public.is_active_user() or id = auth.uid());
create policy "profiles self update" on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = (select role from public.profiles p where p.id = auth.uid())
              and active = (select active from public.profiles p where p.id = auth.uid()));
create policy "profiles admin update" on public.profiles for update using (public.is_admin());

-- Sites
create policy "sites read" on public.sites for select using (public.is_site_member(id) or public.is_manager());
create policy "sites manage" on public.sites for all using (public.is_manager()) with check (public.is_manager());

create policy "site members read" on public.site_members for select using (public.is_active_user());
create policy "site members manage" on public.site_members for all using (public.is_manager()) with check (public.is_manager());

-- Materials: everyone reads, managers maintain the catalogue
create policy "materials read" on public.materials for select using (public.is_active_user());
create policy "materials manage" on public.materials for all using (public.is_manager()) with check (public.is_manager());

-- Daily reports: members of the site read; anyone on the site submits their own;
-- the author edits until reviewed; managers review.
create policy "reports read" on public.daily_reports for select using (public.is_site_member(site_id) or public.is_manager());
create policy "reports insert" on public.daily_reports for insert
  with check (submitted_by = auth.uid() and public.is_site_member(site_id));
create policy "reports author update" on public.daily_reports for update
  using (submitted_by = auth.uid() and status = 'submitted')
  with check (submitted_by = auth.uid() and status = 'submitted');
create policy "reports manager update" on public.daily_reports for update using (public.is_manager());
create policy "reports delete" on public.daily_reports for delete
  using (public.is_admin() or (submitted_by = auth.uid() and status = 'submitted'));

create policy "items read" on public.daily_report_items for select using (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and (public.is_site_member(r.site_id) or public.is_manager())));
create policy "items write" on public.daily_report_items for all using (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())))
  with check (
  exists (select 1 from public.daily_reports r where r.id = report_id
          and ((r.submitted_by = auth.uid() and r.status = 'submitted') or public.is_admin())));

-- Chat
create policy "conversations read" on public.conversations for select
  using (public.is_conversation_member(id) or created_by = auth.uid());
create policy "conversations create" on public.conversations for insert
  with check (created_by = auth.uid() and public.is_active_user());
create policy "conversations update" on public.conversations for update using (public.is_conversation_owner(id));
create policy "conversations delete" on public.conversations for delete using (public.is_conversation_owner(id));

create policy "members read" on public.conversation_members for select
  using (public.is_conversation_member(conversation_id));
create policy "members add" on public.conversation_members for insert with check (
  public.is_conversation_owner(conversation_id)
  or exists (select 1 from public.conversations c where c.id = conversation_id and c.created_by = auth.uid()));
create policy "members update self" on public.conversation_members for update using (user_id = auth.uid());
create policy "members remove" on public.conversation_members for delete
  using (user_id = auth.uid() or public.is_conversation_owner(conversation_id));

create policy "messages read" on public.messages for select using (public.is_conversation_member(conversation_id));
create policy "messages send" on public.messages for insert
  with check (sender_id = auth.uid() and public.is_conversation_member(conversation_id));

-- ============ Starter material catalogue (edit freely) ============
insert into public.materials (code, name, category, unit) values
  ('AL-MUL-150', 'Curtain wall mullion 150mm', 'Aluminium profiles', 'm'),
  ('AL-TRN-150', 'Curtain wall transom 150mm', 'Aluminium profiles', 'm'),
  ('AL-WIN-FR',  'Window frame profile', 'Aluminium profiles', 'm'),
  ('AL-WIN-SH',  'Window sash profile', 'Aluminium profiles', 'm'),
  ('AL-CAP',     'Pressure plate & cover cap', 'Aluminium profiles', 'm'),
  ('GL-DGU-28',  'Double glazed unit 28mm (6+16+6)', 'Glass', 'm²'),
  ('GL-SPN-8',   'Tempered spandrel glass 8mm', 'Glass', 'm²'),
  ('ACP-4-PVDF', 'ACP panel 4mm PVDF, fire rated', 'Cladding panels', 'm²'),
  ('BR-ANC-L',   'Anchor bracket L-type (galvanised)', 'Brackets & anchors', 'pcs'),
  ('FX-ANC-M12', 'Chemical anchor M12', 'Brackets & anchors', 'pcs'),
  ('FX-SCR-SS',  'Stainless steel self-drilling screw', 'Fixings', 'box'),
  ('GS-EPDM-W',  'EPDM wedge gasket', 'Gaskets', 'm'),
  ('SL-SIL-ST',  'Structural silicone', 'Sealants', 'tube'),
  ('SL-SIL-WS',  'Weather sealant silicone', 'Sealants', 'tube'),
  ('IN-RW-50',   'Rockwool insulation 50mm', 'Insulation', 'm²'),
  ('HW-HNDL',    'Window handle set', 'Hardware', 'set'),
  ('HW-HNG',     'Friction stay hinge', 'Hardware', 'pair'),
  ('CN-BKR',     'Backer rod', 'Consumables', 'm');
