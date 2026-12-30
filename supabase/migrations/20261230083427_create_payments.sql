-- One row per completed Stripe checkout. An account has access while it has a row with status 'paid'.
create table public.payments (
  checkout_session_id text primary key,
  -- Null when the payment could not be matched. Kept when the account is deleted.
  user_id uuid references auth.users (id) on delete set null,
  payment_intent_id text unique,
  amount_total integer not null,
  currency text not null,
  livemode boolean not null,
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  created_at timestamptz not null default now(),
  refunded_at timestamptz
);

create index payments_user_id_idx on public.payments (user_id);

-- Only the stripe-webhook function writes here, as service_role.
revoke all on public.payments from anon, authenticated, service_role;
grant select on public.payments to authenticated;
grant select, insert, update on public.payments to service_role;

alter table public.payments enable row level security;

create policy "Users can view their own payments"
on public.payments for select to authenticated
using ((select auth.uid()) = user_id);
