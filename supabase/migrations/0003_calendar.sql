begin;
alter table public.wallets add column time_zone text check (char_length(time_zone) between 1 and 80);
alter table public.transactions add column effective_date date;
create index transactions_owner_effective_day on public.transactions(user_id,wallet_id,effective_date) where deleted_at is null;
commit;
