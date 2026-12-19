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
