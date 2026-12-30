-- Full refunds reported by Stripe. A refund can arrive before its payment, which must then not unlock anything.
create table public.stripe_refunds (
  payment_intent_id text primary key,
  created_at timestamptz not null default now()
);

-- Only the stripe-webhook function uses this table, as service_role. No policies: nobody else gets in.
revoke all on public.stripe_refunds from anon, authenticated, service_role;
grant select, insert on public.stripe_refunds to service_role;

alter table public.stripe_refunds enable row level security;
