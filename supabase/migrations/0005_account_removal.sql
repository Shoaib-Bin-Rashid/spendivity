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
