begin;
alter table public.wallets add column archived boolean,
 add column sort_rank bigint, add column prior_periods jsonb check (jsonb_typeof(prior_periods)='array');
commit;
