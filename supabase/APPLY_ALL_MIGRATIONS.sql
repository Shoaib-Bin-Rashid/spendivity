-- Spendly Initial Schema & Hardened Row Level Security Migration
-- Run this in Supabase SQL Editor (Project -> SQL Editor -> New Query)

create extension if not exists pgcrypto;

-- 1. Wallets Table
create table if not exists public.wallets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  kind text not null check (kind in ('main', 'cash', 'bank', 'bkash', 'nagad', 'custom')),
  currency_code text not null default 'BDT' check (char_length(currency_code) = 3),
  budget_start_date date not null,
  budget_end_date date not null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  constraint wallets_budget_dates_valid check (budget_end_date >= budget_start_date),
  constraint wallets_id_user_unique unique (id, user_id)
);

-- 2. Transactions Ledger Table (Integer Minor Units + Same-Tenant Composite FKs)
create table if not exists public.transactions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  wallet_id uuid not null,
  transfer_wallet_id uuid null,
  type text not null check (type in ('expense', 'income', 'transfer')),
  amount_minor bigint not null check (amount_minor > 0),
  expression text null check (expression is null or char_length(expression) <= 120),
  category text not null default 'General' check (char_length(trim(category)) between 1 and 40),
  note text not null default '' check (char_length(note) <= 240),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz null,
  constraint transactions_wallet_owner_fk
    foreign key (wallet_id, user_id) references public.wallets(id, user_id) on delete restrict,
  constraint transactions_transfer_wallet_owner_fk
    foreign key (transfer_wallet_id, user_id) references public.wallets(id, user_id) on delete restrict,
  constraint transactions_transfer_target_valid check (
    (type = 'transfer' and transfer_wallet_id is not null and transfer_wallet_id <> wallet_id)
    or (type <> 'transfer' and transfer_wallet_id is null)
  )
);

-- 3. Indexes for fast sync & queries
create index if not exists idx_wallets_user_updated
  on public.wallets (user_id, updated_at desc);

create index if not exists idx_transactions_user_updated
  on public.transactions (user_id, updated_at desc);

create index if not exists idx_transactions_wallet_occurred
  on public.transactions (wallet_id, occurred_at desc)
  where deleted_at is null;

-- 4. Automatic updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_wallets_updated_at on public.wallets;
create trigger trg_wallets_updated_at
  before update on public.wallets
  for each row execute function public.set_updated_at();

drop trigger if exists trg_transactions_updated_at on public.transactions;
create trigger trg_transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- 5. Row Level Security (Strict User Isolation + Soft-Delete Only)
alter table public.wallets enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "wallets_select_own" on public.wallets;
create policy "wallets_select_own" on public.wallets
  for select using (auth.uid() = user_id);

drop policy if exists "wallets_insert_own" on public.wallets;
create policy "wallets_insert_own" on public.wallets
  for insert with check (auth.uid() = user_id);

drop policy if exists "wallets_update_own" on public.wallets;
create policy "wallets_update_own" on public.wallets
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Hard DELETE is intentionally disallowed on wallets/transactions so offline devices
-- always receive soft-delete tombstones (deleted_at) via incremental sync.
drop policy if exists "wallets_delete_own" on public.wallets;

drop policy if exists "transactions_select_own" on public.transactions;
create policy "transactions_select_own" on public.transactions
  for select using (auth.uid() = user_id);

drop policy if exists "transactions_insert_own" on public.transactions;
create policy "transactions_insert_own" on public.transactions
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.user_id = auth.uid()
    )
    and (
      transfer_wallet_id is null
      or exists (
        select 1 from public.wallets tw
        where tw.id = transfer_wallet_id and tw.user_id = auth.uid()
      )
    )
  );

drop policy if exists "transactions_update_own" on public.transactions;
create policy "transactions_update_own" on public.transactions
  for update using (auth.uid() = user_id) with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.wallets w
      where w.id = wallet_id and w.user_id = auth.uid()
    )
    and (
      transfer_wallet_id is null
      or exists (
        select 1 from public.wallets tw
        where tw.id = transfer_wallet_id and tw.user_id = auth.uid()
      )
    )
  );

drop policy if exists "transactions_delete_own" on public.transactions;

-- 6. Enable Realtime on both tables for multi-device sync
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'wallets'
  ) then
    alter publication supabase_realtime add table public.wallets;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'transactions'
  ) then
    alter publication supabase_realtime add table public.transactions;
  end if;
end $$;

-- ============================================

-- Apply after 0001 in an isolated project. Clients must upgrade together.
begin;
lock table public.wallets, public.transactions in access exclusive mode;
create sequence public.spendly_revision;
grant usage on sequence public.spendly_revision to authenticated;
alter table public.wallets add column revision bigint, add column base_revision bigint not null default 0;
alter table public.transactions add column revision bigint, add column base_revision bigint not null default 0;
-- Backfill without altering existing client-facing timestamps.
alter table public.wallets disable trigger trg_wallets_updated_at;
alter table public.transactions disable trigger trg_transactions_updated_at;
update public.wallets set revision = nextval('public.spendly_revision');
update public.transactions set revision = nextval('public.spendly_revision');
alter table public.wallets enable trigger trg_wallets_updated_at;
alter table public.transactions enable trigger trg_transactions_updated_at;
alter table public.wallets alter column revision set not null;
alter table public.transactions alter column revision set not null;

create index wallets_owner_revision on public.wallets(user_id, revision);
create index transactions_owner_revision on public.transactions(user_id, revision);
create index transactions_owner_category on public.transactions(user_id, category);

create function public.spendly_revision_guard() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  source_code text;
  destination_code text;
begin
  if auth.uid() is distinct from new.user_id then
    raise exception 'Wrong owner' using errcode = '42501';
  end if;
  -- Serialize writers per account so revisions follow commit order.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 42));
  if tg_op = 'UPDATE' then
    if old.user_id <> new.user_id or old.id <> new.id or new.base_revision <> old.revision then
      raise exception 'Refresh and resolve the conflicting edit' using errcode = '40001';
    end if;
    if tg_table_name = 'wallets' then
      if (old.currency_code <> new.currency_code or new.deleted_at is not null)
        and exists (select 1 from public.transactions t where t.user_id = new.user_id
          and (t.wallet_id = new.id or t.transfer_wallet_id = new.id)) then
        raise exception 'Wallet has history' using errcode = '23514';
      end if;
    end if;
  end if;
  if tg_table_name = 'transactions' then
    if new.amount_minor > 9000000000000000 then
      raise exception 'Amount out of range' using errcode = '23514';
    end if;
    if new.deleted_at is null then
      select currency_code into source_code from public.wallets
        where id = new.wallet_id and user_id = new.user_id and deleted_at is null;
      if new.type = 'transfer' then
        select currency_code into destination_code from public.wallets
          where id = new.transfer_wallet_id and user_id = new.user_id and deleted_at is null;
      end if;
      if source_code is null or (new.type = 'transfer' and destination_code is distinct from source_code) then
        raise exception 'Invalid wallet' using errcode = '23514';
      end if;
    end if;
  end if;
  new.revision := nextval('public.spendly_revision');
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger wallets_version before insert or update on public.wallets
  for each row execute function public.spendly_revision_guard();
create trigger transactions_version before insert or update on public.transactions
  for each row execute function public.spendly_revision_guard();
commit;

-- ============================================

begin;
alter table public.wallets add column time_zone text check (char_length(time_zone) between 1 and 80);
alter table public.transactions add column effective_date date;
create index transactions_owner_effective_day on public.transactions(user_id,wallet_id,effective_date) where deleted_at is null;
commit;

-- ============================================

begin;
alter table public.wallets add column archived boolean,
 add column sort_rank bigint, add column prior_periods jsonb check (jsonb_typeof(prior_periods)='array');
commit;

-- ============================================

begin;
create or replace function public.delete_spendly_account(expected_owner uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or actor is distinct from expected_owner or not exists (
    select 1 from jsonb_array_elements(auth.jwt()->'amr') as methods(item)
    where item->>'method' in ('otp', 'oauth', 'sso/saml')
      and (item->>'timestamp')::bigint between extract(epoch from now())::bigint-300 and extract(epoch from now())::bigint+60
  ) then
    raise exception 'Confirm your email again' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,42));
  delete from public.transactions where user_id=actor;
  delete from public.wallets where user_id=actor;
  delete from auth.users where id=actor;
  if not found then raise exception 'Account unavailable';end if;
  return true;
end;
$$;
revoke all on function public.delete_spendly_account(uuid) from public,anon;
grant execute on function public.delete_spendly_account(uuid) to authenticated;
commit;

-- ============================================

-- Burst-scale performance index for wallet update/delete transfer checks
CREATE INDEX IF NOT EXISTS transactions_owner_transfer_wallet
  ON public.transactions (user_id, transfer_wallet_id)
  WHERE transfer_wallet_id IS NOT NULL;
