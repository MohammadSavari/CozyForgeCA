-- The shop's own settings: at most one row, and only the values that were changed.
create table settings (
  only_row boolean primary key default true check (only_row),
  data jsonb not null default '{}'
);

-- Kinds of lamp. Each has a design page and may have settings of its own.
create table products (
  id bigint generated always as identity primary key,
  name text not null,
  studio text not null, -- folder name in studios/, or 'upload'
  options jsonb not null default '{}', -- starting values for the design page
  settings jsonb not null default '{}',
  etsy_listing_ids text[] not null default '{}',
  hidden boolean not null default false,
  position int not null default 0
);

create table orders (
  id bigint generated always as identity primary key,
  product_id bigint references products on delete set null,
  source text not null default 'manual' check (source in ('manual', 'etsy')),
  etsy_receipt_id text,
  etsy_transaction_id text unique, -- one order per item sold, never imported twice
  quantity int not null default 1,
  customer_name text not null,
  item text not null default '', -- what was sold, as named on Etsy
  personalization text not null default '',
  note text not null default '', -- only the owner sees this
  settings jsonb not null default '{}',
  step text, -- after approval: engraved, packed, shipped or the owner's own steps
  code_hash bytea not null unique, -- keyed hash, to look a code up
  code_sealed bytea not null, -- encrypted, so the owner can copy the message again
  created_at timestamptz not null default now()
);

-- Every save is a new row. "sent_number" is the version number the customer sees.
create table designs (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders on delete cascade,
  studio text not null,
  state jsonb, -- the design page's own settings, to open it again
  width_mm real,
  height_mm real,
  texts text[] not null default '{}', -- the engraved texts, for the customer to check
  message text not null default '', -- the owner's words to the customer about this version
  preview_key text not null,
  svg_key text,
  pdf_key text,
  created_at timestamptz not null default now(),
  sent_number int,
  sent_at timestamptz,
  rules jsonb, -- the rules in force when it was sent
  limit_ms bigint, -- the time the customer gets
  deadline timestamptz, -- empty until it starts, and while paused
  left_ms bigint, -- time left when paused or stopped
  paused text check (paused in ('comment', 'changes', 'owner')),
  opened_at timestamptz,
  extended boolean not null default false,
  decision text check (decision in ('approved', 'changes', 'expired')),
  decided_at timestamptz,
  decided_by text check (decided_by in ('customer', 'auto', 'owner')),
  unique (order_id, sent_number),
  check ((sent_number is null) = (sent_at is null)),
  check ((sent_at is null) = (rules is null)),
  check (deadline is null or paused is null),
  check ((decision is null) = (decided_at is null))
);
create index designs_order_id on designs (order_id, id);

create table comments (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders on delete cascade,
  design_id bigint references designs on delete set null,
  author text not null check (author in ('customer', 'owner')),
  kind text not null default 'comment' check (kind in ('comment', 'change')),
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz -- when the other side saw it
);
create index comments_order_id on comments (order_id, id);

-- What happened to an order, and who did it.
create table events (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders on delete cascade,
  design_id bigint references designs on delete set null,
  kind text not null,
  who text not null check (who in ('customer', 'owner', 'auto')),
  detail text not null default '',
  at timestamptz not null default now()
);
create index events_order_id on events (order_id, id);

-- One row per signed-in device. A session belongs to the owner, or to one order only.
create table sessions (
  token_hash bytea primary key,
  is_owner boolean not null default false,
  order_id bigint references orders on delete cascade,
  expires_at timestamptz not null,
  check (is_owner = (order_id is null))
);
create index sessions_order_id on sessions (order_id);

-- Wrong codes of the last hour, to limit guessing.
create table attempts (
  id bigint generated always as identity primary key,
  network bytea not null, -- keyed hash of the network address
  at timestamptz not null default now()
);
create index attempts_network on attempts (network, at);

create table etsy_connection (
  only_row boolean primary key default true check (only_row),
  shop_id text not null,
  shop_name text not null default '',
  tokens_sealed bytea not null,
  synced_at timestamptz,
  sync_from timestamptz not null default now(),
  problem text
);

insert into products (name, studio, options, position) values
  ('Street map', 'map', '{}', 1),
  ('Night sky', 'sky', '{}', 2),
  ('Name lamp', 'name-lamp', '{}', 3),
  ('Other design', 'upload', '{}', 4);
