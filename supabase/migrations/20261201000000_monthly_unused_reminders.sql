-- Additive migration: never guess historical receipt dates or consumption history.
alter table public.items add column if not exists purchased_at date;
alter table public.items add column if not exists purchase_date_source text;
alter table public.items add column if not exists is_food boolean;
alter table public.items add column if not exists consumption_started_at timestamptz;
alter table public.items add column if not exists consumption_history_known boolean not null default false;
alter table public.items alter column consumption_history_known set default true;

create or replace function public.track_item_consumption() returns trigger
language plpgsql set search_path = public as $$
begin
  if TG_OP = 'INSERT' and new.purchased_at is null and new.purchase_date_source is null then
    -- A newly created manual pantry entry has no separate receipt timestamp;
    -- its creation time is the best available purchase-date fallback. Receipt
    -- scans explicitly mark a known or unknown receipt date and skip this.
    new.purchased_at := (coalesce(new.created_at, now()))::date;
    new.purchase_date_source := 'created_at_verified';
  end if;
  if TG_OP = 'UPDATE' then
    -- Restocking or editing an item cannot erase earlier consumption.
    new.consumption_history_known := old.consumption_history_known;
    if old.consumption_started_at is not null then
      new.consumption_started_at := old.consumption_started_at;
    elsif new.amount_left < old.amount_left
      or (case when new.quantity::text ~ '^[0-9]+(\.[0-9]+)?$' and old.quantity::text ~ '^[0-9]+(\.[0-9]+)?$'
        then new.quantity::numeric < old.quantity::numeric
        else new.quantity is distinct from old.quantity end)
      or new.status in ('used', 'wasted') then
      new.consumption_started_at := coalesce(new.consumption_started_at, now());
    end if;
  elsif coalesce(new.amount_left, 1) < 1 or new.status in ('used', 'wasted') then
    new.consumption_started_at := coalesce(new.consumption_started_at, now());
  end if;
  if new.is_food is null and new.category in
    ('Produce', 'Dairy', 'Meat & fish', 'Bakery', 'Grains', 'Frozen', 'Snacks', 'Drinks', 'Pantry')
    and new.name !~* '(detergent|shampoo|soap|toothpaste|toilet paper|paper towel|paper bag|plastic bag|gift card|cleaner|bleach|diapers|pet food|dog food|cat food)' then
    new.is_food := true;
  end if;
  return new;
end $$;
drop trigger if exists items_track_consumption on public.items;
create trigger items_track_consumption before insert or update on public.items
for each row execute function public.track_item_consumption();

-- No backfill to true: an old full item might have been consumed and restocked.
create index if not exists items_monthly_unused_owner_purchase
  on public.items(owner_id, purchased_at) where status = 'in_stock';

create table if not exists public.monthly_reminder_runs (
  user_id uuid not null references auth.users(id) on delete cascade,
  purchase_month date not null check (extract(day from purchase_month) = 1),
  item_count integer not null check (item_count >= 0),
  notification_id text not null,
  state text not null check (state in ('claimed', 'empty', 'scheduled', 'failed')),
  processed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, purchase_month)
);
alter table public.monthly_reminder_runs enable row level security;
drop policy if exists "monthly runs own read" on public.monthly_reminder_runs;
create policy "monthly runs own read" on public.monthly_reminder_runs
  for select to authenticated using (user_id = auth.uid());
revoke all on public.monthly_reminder_runs from anon, authenticated;
grant select on public.monthly_reminder_runs to authenticated;

create or replace function public.monthly_unused_items(p_month date, p_timezone text)
returns setof public.items language sql stable security invoker set search_path = public as $$
  select i.* from public.items i
  -- Match the app's existing pantry visibility: personal items plus items
  -- belonging to members who share one of the caller's Jars.
  where auth.uid() is not null
    and (i.owner_id = auth.uid() or i.owner_id in (select public.my_circle_mates()))
    and extract(day from p_month) = 1
    and p_month < date_trunc('month', now() at time zone p_timezone)::date
    and coalesce(i.purchased_at::date,
      case when i.purchase_date_source = 'created_at_verified'
        then (i.created_at at time zone p_timezone)::date end) >= p_month
    and coalesce(i.purchased_at::date,
      case when i.purchase_date_source = 'created_at_verified'
        then (i.created_at at time zone p_timezone)::date end) < (p_month + interval '1 month')::date
    and i.status = 'in_stock' and i.finished_at is null
    and i.amount_left = 1 and i.consumption_history_known
    and i.consumption_started_at is null and i.is_food is true
    and i.name !~* '(detergent|shampoo|soap|toothpaste|toilet paper|paper towel|paper bag|plastic bag|gift card|cleaner|bleach|diapers|pet food|dog food|cat food)'
$$;

create or replace function public.claim_monthly_unused_reminder(p_month date, p_timezone text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  actor uuid := auth.uid();
  eligible integer;
  inserted integer;
  notification_key text;
begin
  if actor is null then raise exception 'Authentication required'; end if;
  if p_month is distinct from
    (date_trunc('month', now() at time zone p_timezone) - interval '1 month')::date then
    raise exception 'Only the previous calendar month can be processed';
  end if;
  if not exists (select 1 from public.profiles where id = actor and notifications is true) then
    return jsonb_build_object('outcome', 'disabled');
  end if;
  select count(*)::integer into eligible from public.monthly_unused_items(p_month, p_timezone);
  notification_key := 'shelflife.monthly-unused.' || actor::text || '.' || to_char(p_month, 'YYYY-MM');
  insert into public.monthly_reminder_runs(user_id, purchase_month, item_count, notification_id, state)
    values(actor, p_month, eligible, notification_key, case when eligible = 0 then 'empty' else 'claimed' end)
    on conflict (user_id, purchase_month) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return jsonb_build_object('outcome', 'already_processed'); end if;
  return jsonb_build_object('outcome', case when eligible = 0 then 'empty' else 'claimed' end,
    'month', to_char(p_month, 'YYYY-MM'), 'count', eligible, 'notificationId', notification_key);
end $$;

create or replace function public.complete_monthly_unused_reminder(p_month date, p_scheduled boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.monthly_reminder_runs set
    state = case when p_scheduled then 'scheduled' else 'failed' end, updated_at = now()
    where user_id = auth.uid() and purchase_month = p_month and state = 'claimed';
end $$;
revoke all on function public.monthly_unused_items(date, text) from public, anon;
revoke all on function public.claim_monthly_unused_reminder(date, text) from public, anon;
revoke all on function public.complete_monthly_unused_reminder(date, boolean) from public, anon;
grant execute on function public.monthly_unused_items(date, text) to authenticated;
grant execute on function public.claim_monthly_unused_reminder(date, text) to authenticated;
grant execute on function public.complete_monthly_unused_reminder(date, boolean) to authenticated;
