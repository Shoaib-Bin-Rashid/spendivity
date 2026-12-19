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
