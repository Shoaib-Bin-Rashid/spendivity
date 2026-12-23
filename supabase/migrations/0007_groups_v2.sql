-- Spendly V2.0 Connected Groups Schema (Hardened EGM Revision)
-- Additive migration: preserves all personal tables (0001..0006) untouched.

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  discoverable boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references auth.users(id) on delete cascade,
  to_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(),
  unique (from_user_id, to_user_id),
  check (from_user_id <> to_user_id)
);

create table if not exists public.friendships (
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table if not exists public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 50),
  template text not null default 'trip',
  currency_code text not null default 'BDT' check (char_length(currency_code) = 3),
  currency_locked boolean not null default false,
  budget_minor bigint check (budget_minor is null or budget_minor > 0),
  join_code text unique check (join_code is null or join_code ~ '^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$'),
  join_code_enabled boolean not null default true,
  join_code_expires_at timestamptz,
  status text not null default 'active' check (status in ('active','review','settling','settled','archived','archived_unresolved')),
  manager_user_id uuid references auth.users(id) on delete set null,
  manager_epoch integer not null default 1,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 40),
  role text not null check (role in ('manager','member','guest')),
  include_in_expenses boolean not null default true,
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (group_id, user_id)
);

create table if not exists public.group_entries (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  operation_id uuid not null unique,
  type text not null check (type in ('personal_expense','fund_expense','mixed_expense','deposit','reimbursement','refund','settlement','external_income','correction','reversal')),
  title text not null check (char_length(title) between 1 and 80),
  category text not null default 'General',
  note text not null default '' check (char_length(note) <= 240),
  amount_minor bigint not null check (amount_minor > 0),
  currency_code text not null check (char_length(currency_code) = 3),
  split_method text not null default 'equal',
  from_member_id uuid references public.group_members(id),
  to_member_id uuid references public.group_members(id),
  reverses_entry_id uuid references public.group_entries(id),
  effective_date date not null default current_date,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revision integer not null default 1,
  reversed boolean not null default false,
  check (reverses_entry_id is null or reverses_entry_id <> id),
  check (type <> 'settlement' or (from_member_id is not null and to_member_id is not null and from_member_id <> to_member_id))
);

create table if not exists public.group_entry_payers (
  entry_id uuid not null references public.group_entries(id) on delete cascade,
  payer_key text not null,
  amount_minor bigint not null check (amount_minor > 0),
  primary key (entry_id, payer_key)
);

create table if not exists public.group_entry_splits (
  entry_id uuid not null references public.group_entries(id) on delete cascade,
  member_id uuid not null references public.group_members(id),
  amount_minor bigint not null check (amount_minor >= 0),
  primary key (entry_id, member_id)
);

create table if not exists public.group_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  requested_by_user_id uuid references auth.users(id) on delete set null,
  type text not null check (type in ('personal_expense','deposit','settlement')),
  title text not null check (char_length(title) between 1 and 80),
  amount_minor bigint not null check (amount_minor > 0),
  note text not null default '' check (char_length(note) <= 240),
  status text not null default 'pending' check (status in ('pending','approved','rejected','cancelled','needs_clarification')),
  linked_entry_id uuid unique references public.group_entries(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.group_issues (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  entry_id uuid references public.group_entries(id),
  case_number integer not null,
  type text not null,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  created_by_user_id uuid references auth.users(id) on delete set null,
  status text not null default 'open' check (status in ('open','awaiting_creator','resolved')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (group_id, case_number)
);

create table if not exists public.group_issue_comments (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.group_issues(id) on delete cascade,
  author_user_id uuid references auth.users(id) on delete set null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);

create table if not exists public.group_audit_log (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Hardened membership helper (fixed search_path prevents hijacking)
create or replace function public.is_group_member(target_group uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.group_members
    where group_id = target_group and user_id = auth.uid() and active = true
  );
$$;

-- Enable strict RLS on EVERY table
alter table public.profiles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_entries enable row level security;
alter table public.group_entry_payers enable row level security;
alter table public.group_entry_splits enable row level security;
alter table public.group_requests enable row level security;
alter table public.group_issues enable row level security;
alter table public.group_issue_comments enable row level security;
alter table public.group_audit_log enable row level security;

-- Profiles (authenticated opt-in discovery only)
create policy "profiles_self_manage" on public.profiles
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "profiles_discoverable_read" on public.profiles
  for select to authenticated using (discoverable = true or auth.uid() = user_id);

-- Friends
create policy "friend_requests_participant_read" on public.friend_requests
  for select to authenticated using (auth.uid() = from_user_id or auth.uid() = to_user_id);
create policy "friend_requests_sender_insert" on public.friend_requests
  for insert to authenticated with check (auth.uid() = from_user_id);
create policy "friendships_participant_read" on public.friendships
  for select to authenticated using (auth.uid() = user_a or auth.uid() = user_b);

-- Groups & Members
create policy "groups_member_read" on public.groups
  for select to authenticated using (public.is_group_member(id));
create policy "group_members_read" on public.group_members
  for select to authenticated using (public.is_group_member(group_id));

-- Entries, Payers & Splits (read-only to members; writes go via atomic RPCs)
create policy "group_entries_read" on public.group_entries
  for select to authenticated using (public.is_group_member(group_id));
create policy "group_entry_payers_read" on public.group_entry_payers
  for select to authenticated using (
    exists (select 1 from public.group_entries e where e.id = entry_id and public.is_group_member(e.group_id))
  );
create policy "group_entry_splits_read" on public.group_entry_splits
  for select to authenticated using (
    exists (select 1 from public.group_entries e where e.id = entry_id and public.is_group_member(e.group_id))
  );

-- Requests, Issues, Comments, Audit
create policy "group_requests_read" on public.group_requests
  for select to authenticated using (public.is_group_member(group_id));
create policy "group_requests_member_insert" on public.group_requests
  for insert to authenticated with check (public.is_group_member(group_id) and auth.uid() = requested_by_user_id);

create policy "group_issues_read" on public.group_issues
  for select to authenticated using (public.is_group_member(group_id));
create policy "group_issues_member_insert" on public.group_issues
  for insert to authenticated with check (public.is_group_member(group_id) and auth.uid() = created_by_user_id);

create policy "group_issue_comments_read" on public.group_issue_comments
  for select to authenticated using (
    exists (select 1 from public.group_issues i where i.id = issue_id and public.is_group_member(i.group_id))
  );
create policy "group_issue_comments_insert" on public.group_issue_comments
  for insert to authenticated with check (
    auth.uid() = author_user_id and
    exists (select 1 from public.group_issues i where i.id = issue_id and public.is_group_member(i.group_id))
  );

create policy "group_audit_read" on public.group_audit_log
  for select to authenticated using (public.is_group_member(group_id));

-- Atomic Group Creation RPC (prevents creator lockout!)
create or replace function public.create_group_atomic(
  p_name text,
  p_template text,
  p_currency text,
  p_creator_name text,
  p_join_code text
)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  new_group_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required.';
  end if;
  insert into public.groups (name, template, currency_code, manager_user_id, join_code)
  values (trim(p_name), coalesce(p_template, 'trip'), upper(trim(p_currency)), auth.uid(), upper(trim(p_join_code)))
  returning id into new_group_id;

  insert into public.group_members (group_id, user_id, display_name, role, include_in_expenses, active)
  values (new_group_id, auth.uid(), coalesce(nullif(trim(p_creator_name), ''), 'Manager'), 'manager', true, true);

  return new_group_id;
end;
$$;

-- Creator-only issue resolution RPC
create or replace function public.resolve_group_issue(target_issue uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.group_issues
  set status = 'resolved', resolved_at = now(), updated_at = now()
  where id = target_issue and created_by_user_id = auth.uid();
  if not found then
    raise exception 'Only the issue creator can resolve this issue.';
  end if;
end;
$$;

-- Hardened Join-by-Code RPC (enforces enabled, not expired, not archived, and never auto-reactivates removed members)
create or replace function public.join_group_by_code(code text, member_name text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  g_id uuid;
  clean_code text := upper(trim(code));
  existing_active boolean;
begin
  if auth.uid() is null then
    raise exception 'Authentication required to join an online group.';
  end if;
  select id into g_id
  from public.groups
  where join_code = clean_code
    and join_code_enabled = true
    and (join_code_expires_at is null or join_code_expires_at > now())
    and status not in ('archived','archived_unresolved');
  if g_id is null then
    raise exception 'Group code is invalid, disabled, expired, or closed.';
  end if;
  select active into existing_active from public.group_members where group_id = g_id and user_id = auth.uid();
  if found and existing_active = false then
    raise exception 'Removed members require manager approval to rejoin.';
  end if;
  if not found then
    insert into public.group_members (group_id, user_id, display_name, role, include_in_expenses, active)
    values (g_id, auth.uid(), coalesce(nullif(trim(member_name), ''), 'Member'), 'member', true, true);
  end if;
  return g_id;
end;
$$;
