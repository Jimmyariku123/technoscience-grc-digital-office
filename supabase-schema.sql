
-- =====================================================
-- TECHNOSCIENCE GRC DIGITAL OFFICE
-- MUNI UNIVERSITY
-- Database and Security Structure
-- =====================================================

create extension if not exists pgcrypto;

-- =====================================================
-- 1. STUDENT PROFILES
-- =====================================================

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    registration_number text,
    role text not null default 'student'
        check (role in ('student', 'admin')),
    created_at timestamptz default now()
);

-- Automatically create student profile after registration.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, full_name, role)
    values (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'full_name', ''),
        'student'
    );

    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- =====================================================
-- 2. ADMINISTRATOR SECURITY FUNCTION
-- =====================================================

create or replace function public.is_grc_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
        and role = 'admin'
    );
$$;

-- =====================================================
-- 3. STUDENT CONCERNS
-- =====================================================

create table if not exists public.concerns (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null,
    category text not null,
    priority text not null default 'Normal',
    description text not null,
    allow_contact boolean default true,
    status text not null default 'Submitted',
    created_at timestamptz default now()
);

-- =====================================================
-- 4. STUDENT SUPPORT INITIATIVE
-- =====================================================

create table if not exists public.support_requests (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    support_type text not null,
    description text not null,
    amount_requested numeric(12,2) default 0,
    status text not null default 'Pending',
    created_at timestamptz default now()
);

-- =====================================================
-- 5. ANNOUNCEMENTS
-- =====================================================

create table if not exists public.announcements (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    category text default 'General',
    body text not null,
    created_by uuid references auth.users(id),
    published boolean default false,
    created_at timestamptz default now()
);

-- =====================================================
-- 6. MEETINGS AND REPRESENTATION
-- =====================================================

create table if not exists public.meetings (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    meeting_date date not null,
    agenda text,
    minutes text,
    action_points text,
    created_by uuid references auth.users(id),
    created_at timestamptz default now()
);

-- =====================================================
-- 7. STUDENT ENGAGEMENT AND CONSULTATIONS
-- =====================================================

create table if not exists public.surveys (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    question text not null,
    options jsonb default '[]'::jsonb,
    published boolean default false,
    created_by uuid references auth.users(id),
    created_at timestamptz default now()
);

create table if not exists public.survey_responses (
    id uuid primary key default gen_random_uuid(),
    survey_id uuid not null references public.surveys(id) on delete cascade,
    user_id uuid not null references auth.users(id) on delete cascade,
    response text not null,
    created_at timestamptz default now(),
    unique (survey_id, user_id)
);

-- =====================================================
-- 8. LEADERSHIP COMMITMENTS
-- =====================================================

create table if not exists public.commitments (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    target_date date,
    status text not null default 'Not started',
    created_by uuid references auth.users(id),
    created_at timestamptz default now()
);

-- =====================================================
-- 9. ENABLE ROW LEVEL SECURITY
-- =====================================================

alter table public.profiles enable row level security;
alter table public.concerns enable row level security;
alter table public.support_requests enable row level security;
alter table public.announcements enable row level security;
alter table public.meetings enable row level security;
alter table public.surveys enable row level security;
alter table public.survey_responses enable row level security;
alter table public.commitments enable row level security;

-- =====================================================
-- 10. PROFILE POLICIES
-- =====================================================

create policy "Users view own profile or admin views all"
on public.profiles for select
to authenticated
using (
    id = (select auth.uid())
    or (select public.is_grc_admin())
);

create policy "Users update own profile"
on public.profiles for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- =====================================================
-- 11. CONCERN POLICIES
-- =====================================================

create policy "Students submit own concerns"
on public.concerns for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Students view own concerns and admins view all"
on public.concerns for select
to authenticated
using (
    user_id = (select auth.uid())
    or (select public.is_grc_admin())
);

create policy "Admins update concerns"
on public.concerns for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 12. SUPPORT REQUEST POLICIES
-- =====================================================

create policy "Students submit own support requests"
on public.support_requests for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Students view own requests and admins view all"
on public.support_requests for select
to authenticated
using (
    user_id = (select auth.uid())
    or (select public.is_grc_admin())
);

create policy "Admins update support requests"
on public.support_requests for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 13. ANNOUNCEMENT POLICIES
-- =====================================================

create policy "Anyone views published announcements"
on public.announcements for select
to anon, authenticated
using (
    published = true
    or (select public.is_grc_admin())
);

create policy "Admins create announcements"
on public.announcements for insert
to authenticated
with check ((select public.is_grc_admin()));

create policy "Admins update announcements"
on public.announcements for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 14. MEETING POLICIES
-- =====================================================

create policy "Signed in users view meetings"
on public.meetings for select
to authenticated
using (true);

create policy "Admins create meetings"
on public.meetings for insert
to authenticated
with check ((select public.is_grc_admin()));

create policy "Admins update meetings"
on public.meetings for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 15. SURVEY POLICIES
-- =====================================================

create policy "Users view published surveys"
on public.surveys for select
to authenticated
using (
    published = true
    or (select public.is_grc_admin())
);

create policy "Admins create surveys"
on public.surveys for insert
to authenticated
with check ((select public.is_grc_admin()));

create policy "Admins update surveys"
on public.surveys for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 16. SURVEY RESPONSE POLICIES
-- =====================================================

create policy "Students submit own survey responses"
on public.survey_responses for insert
to authenticated
with check (
    user_id = (select auth.uid())
    and exists (
        select 1
        from public.surveys
        where id = survey_id
        and published = true
    )
);

create policy "Admins view survey responses"
on public.survey_responses for select
to authenticated
using ((select public.is_grc_admin()));

-- =====================================================
-- 17. COMMITMENT POLICIES
-- =====================================================

create policy "Signed in users view commitments"
on public.commitments for select
to authenticated
using (true);

create policy "Admins create commitments"
on public.commitments for insert
to authenticated
with check ((select public.is_grc_admin()));

create policy "Admins update commitments"
on public.commitments for update
to authenticated
using ((select public.is_grc_admin()))
with check ((select public.is_grc_admin()));

-- =====================================================
-- 18. DATABASE INDEXES
-- =====================================================

create index if not exists concerns_user_id_idx
on public.concerns(user_id);

create index if not exists support_user_id_idx
on public.support_requests(user_id);

create index if not exists announcements_created_idx
on public.announcements(created_at desc);

create index if not exists meetings_date_idx
on public.meetings(meeting_date desc);

create index if not exists surveys_created_idx
on public.surveys(created_at desc);

create index if not exists commitments_created_idx
on public.commitments(created_at desc);

-- =====================================================
-- END OF DATABASE STRUCTURE
-- =====================================================
