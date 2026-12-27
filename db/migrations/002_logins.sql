-- When someone came to the site. Without an order it was the owner.
create table logins (
  id bigint generated always as identity primary key,
  order_id bigint references orders on delete cascade,
  kind text not null check (kind in ('sign-in', 'visit')), -- entered the code, or came back while still signed in
  at timestamptz not null default now()
);
create index logins_order_id on logins (order_id, at);
create index logins_at on logins (at);
