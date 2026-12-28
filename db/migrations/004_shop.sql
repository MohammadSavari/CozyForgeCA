-- What the shop page offers. Hidden until the owner switches it on.
create table listings (
  id bigint generated always as identity primary key,
  product_id bigint references products on delete set null,
  title text not null,
  price_cents int not null check (price_cents >= 0),
  description text not null default '',
  highlights text[] not null default '{}',
  ask text not null default '', -- what to ask the buyer, when the lamp type has no design page
  photos text[] not null default '{}', -- file names in storage; the first is the cover
  active boolean not null default false,
  position int not null default 0
);

-- Orders can now also come from the shop page.
alter table orders drop constraint orders_source_check;
alter table orders add constraint orders_source_check check (source in ('manual', 'etsy', 'shop'));
alter table orders add column contact text not null default ''; -- how to reach the buyer
alter table orders add column drawn jsonb; -- a design that the buyer made: {studio, state}
