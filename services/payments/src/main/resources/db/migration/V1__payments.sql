-- Every Razorpay payment event, saved once however often it is delivered.
-- Holds no customer details: only what is needed to match and record the money.
create table webhook_event (
  id                bigint generated always as identity primary key,
  event             text not null,
  payment_id        text not null,
  razorpay_order_id text,
  order_id          uuid,
  amount_paise      bigint not null check (amount_paise > 0),
  received_at       timestamptz not null default now(),
  due_at            timestamptz not null default now(),
  attempts          int not null default 0,
  done_at           timestamptz,
  result            text,
  constraint webhook_event_once unique (event, payment_id)
);
create index webhook_event_waiting on webhook_event (id) where done_at is null;

-- Double entry: money into the gateway (+) and who it belongs to (-).
create table ledger_entry (
  id           bigint generated always as identity primary key,
  payment_id   text not null,
  account      text not null check (account in ('gateway', 'stall', 'refund_due', 'review')),
  tenant_id    uuid,
  order_id     uuid,
  amount_paise bigint not null check (amount_paise <> 0),
  created_at   timestamptz not null default now(),
  constraint ledger_entry_once unique (payment_id, account)
);

create function ledger_must_balance() returns trigger language plpgsql as $$
begin
  if (select sum(amount_paise) from payments.ledger_entry where payment_id = new.payment_id) <> 0 then
    raise exception 'ledger entries for % do not add up to zero', new.payment_id;
  end if;
  return null;
end $$;
create constraint trigger ledger_balanced after insert on ledger_entry
  deferrable initially deferred for each row execute function ledger_must_balance();

create function ledger_is_final() returns trigger language plpgsql as $$
begin
  raise exception 'ledger entries cannot be changed';
end $$;
create trigger ledger_final before update or delete or truncate on ledger_entry
  for each statement execute function ledger_is_final();

-- Messages saved in the same transaction as the payment, removed once Kafka has them.
create table outbox (
  id      bigint generated always as identity primary key,
  key     text not null,
  payload text not null
);

-- What each stall is owed per day, built from Kafka.
create table settled_payment (
  payment_id text primary key
);
create table daily_total (
  tenant_id    uuid not null,
  day          date not null,
  orders       int not null,
  amount_paise bigint not null,
  primary key (tenant_id, day)
);

-- One row. Every problem column must be zero once nothing is waiting.
create view audit as
select
  (select count(*) from webhook_event where done_at is null) as events_waiting,
  (select count(*) from outbox) as messages_waiting,
  (select count(*) from webhook_event e
    where e.event = 'payment.captured' and e.done_at is not null
      and not exists (select 1 from ledger_entry l
        where l.payment_id = e.payment_id and l.account = 'gateway' and l.amount_paise = e.amount_paise)
  ) as lost_payments,
  (select count(*) from (
    select 1 from ledger_entry where account = 'stall' group by order_id having count(*) > 1) d
  ) as duplicate_charges,
  (select count(*) from (
    select 1 from ledger_entry group by payment_id having sum(amount_paise) <> 0) u
  ) as unbalanced_payments,
  (select count(*) from ledger_entry l
    where l.account = 'refund_due'
      and not exists (select 1 from public.payments p
        where p.razorpay_payment_id = l.payment_id and p.amount_paise = -l.amount_paise)
  ) as refunds_missing_in_tray,
  (select coalesce(sum(abs(owed + settled)), 0) from (
    select sum(ledger) as owed, sum(total) as settled from (
      select tenant_id, amount_paise as ledger, 0 as total from ledger_entry where account = 'stall'
      union all
      select tenant_id, 0, amount_paise from daily_total) both_sides
    group by tenant_id) by_stall
  ) as settlement_difference_paise,
  (select count(*) from ledger_entry where account = 'review') as needs_review;
