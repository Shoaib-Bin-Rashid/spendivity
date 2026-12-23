#!/usr/bin/env bash
# Only a freshly initialized, private, socket-only temporary cluster.
set -euo pipefail
if [[ -x /opt/homebrew/opt/postgresql@18/bin/initdb ]]; then
  export PATH="/opt/homebrew/opt/postgresql@18/bin:$PATH"
elif command -v pg_config >/dev/null; then
  export PATH="$(pg_config --bindir):$PATH"
fi
command -v initdb
work=$(mktemp -d /tmp/spendly-pg.XXXXXXXX)
cleanup(){
  if [[ -f "$work/db/postmaster.pid" ]]; then
    pg_ctl -D "$work/db" -m fast -w stop || return 1
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT
unset PGHOST PGHOSTADDR PGSERVICE PGUSER PGDATABASE PGOPTIONS
initdb --no-sync --locale=C -E UTF8 -D "$work/db"
pg_ctl -D "$work/db" -l "$work/log" -o "-k $work -h '' -c wal_level=logical -c max_connections=8 -c shared_buffers=8MB" -w start
psql -X -h "$work" -d postgres -v ON_ERROR_STOP=1 <<'SQL'
create role authenticated;
create role anon;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb
$$;
grant usage on schema auth to authenticated, anon;
create publication supabase_realtime;
insert into auth.users values ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
\i supabase/migrations/0001_init_spendly.sql
insert into wallets(id,user_id,name,kind,budget_start_date,budget_end_date)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','Cash','cash','2026-12-18','2026-12-27');
\i supabase/migrations/0002_versioned_sync.sql
\i supabase/migrations/0003_calendar.sql
\i supabase/migrations/0004_wallet_history.sql
\i supabase/migrations/0005_account_removal.sql
\i supabase/migrations/0006_transfer_wallet_index.sql
\i supabase/migrations/0007_groups_v2.sql
grant select,insert,update,delete on wallets,transactions to authenticated,anon;
grant select,insert,update,delete on profiles,friend_requests,friendships,groups,group_members,group_entries,group_entry_payers,group_entry_splits,group_requests,group_issues,group_issue_comments,group_audit_log to authenticated,anon;
set role authenticated;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$
declare original bigint;
begin
  select revision into strict original from wallets;
  if original is null then raise exception 'Missing upgrade revision'; end if;
  insert into transactions(id,user_id,wallet_id,type,amount_minor)
    select 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',auth.uid(),id,'expense',50000 from wallets;
  update transactions set amount_minor=40000, base_revision=revision;
  begin
    update transactions set amount_minor=10000, base_revision=0;
    raise exception 'Stale write accepted';
  exception when serialization_failure then null;
  end;
  delete from transactions;
  if (select count(*) from transactions where amount_minor=40000)<>1 then raise exception 'Lost or duplicated row';end if;
end $$;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$begin
  if exists(select from transactions) or exists(select from wallets) then raise exception 'Partition mismatch'; end if;
  insert into wallets(id,user_id,name,kind,budget_start_date,budget_end_date)
    values('cccccccc-cccc-4ccc-8ccc-cccccccccccc',auth.uid(),'Bank','bank',current_date,current_date);
  if (select count(*) from wallets)<>1 then raise exception 'Missing wallet'; end if;
  update transactions set deleted_at=now();
  if found then raise exception 'Unexpected update'; end if;
end $$;
-- Groups V2 RLS & RPC boundary verification (User 1 creates, User 2 joins via code, outsider blocked, creator-only issue resolve)
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$
declare gid uuid;
begin
  gid := public.create_group_atomic('Saint Martin Test','trip','BDT','Shoaib','K7M9P2');
  if (select count(*) from groups where id = gid) <> 1 then raise exception 'Creator locked out of group'; end if;
end $$;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$
declare gid uuid; iss_id uuid;
begin
  if exists(select from groups) then raise exception 'Outsider saw private group before joining'; end if;
  gid := public.join_group_by_code('k7m9p2', 'Rakib');
  if (select count(*) from groups where id = gid) <> 1 then raise exception 'Joined member cannot read group'; end if;
  insert into group_issues(group_id, case_number, type, title, created_by_user_id)
    values (gid, 1, 'incorrect_amount', 'Check bill', auth.uid()) returning id into iss_id;
end $$;
set request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
do $$
declare iss_id uuid;
begin
  select id into strict iss_id from group_issues limit 1;
  begin
    perform public.resolve_group_issue(iss_id);
    raise exception 'Manager resolved another members issue';
  exception when others then null;
  end;
end $$;
set request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
do $$
declare iss_id uuid;
begin
  select id into strict iss_id from group_issues limit 1;
  perform public.resolve_group_issue(iss_id);
  if (select status from group_issues where id = iss_id) <> 'resolved' then raise exception 'Creator could not resolve own issue'; end if;
end $$;
do $$begin
  begin
    perform public.delete_spendly_account(auth.uid());
    raise exception 'Deletion without recent confirmation';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims',jsonb_build_object('amr',jsonb_build_array(jsonb_build_object('method','otp','timestamp',extract(epoch from now())::bigint)))::text,true);
  perform public.delete_spendly_account(auth.uid());
  if exists(select from wallets) then raise exception 'Account rows retained'; end if;
end $$;
reset request.jwt.claim.sub;
set role anon;
do $$begin
  if exists(select from wallets) or exists(select from transactions) or exists(select from groups) or exists(select from profiles) then raise exception 'Anonymous visibility'; end if;
end $$;
SQL
