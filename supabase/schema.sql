-- ============================================================================
-- Nayab Collection — Supabase schema
-- Run this ONCE in the Supabase Dashboard: SQL Editor -> New query -> paste
-- -> Run. Then run supabase/seed.sql in a second query.
--
-- What it creates:
--   products  - the shop catalogue (public can read active products only)
--   profiles  - one row per auth user (name/phone/banned/is_admin)
--   orders    - customer orders (customers see only their own; admins see all)
--   promos    - promo codes (e.g. WELCOME10)
--   settings  - single store-settings row (announcement, phone, delivery,
--               JazzCash / EasyPaisa / bank details)
--   Storage bucket "product-images" - admin product photo uploads
--
-- Payments: ONLY 'JazzCash / EasyPaisa' and 'Bank Transfer' are allowed.
-- There is NO Cash on Delivery anywhere - the database itself rejects it
-- (see the payment_method CHECK constraint on orders).
-- ============================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.products (
  id          text primary key,
  name        text not null,
  category    text not null check (category in ('suits', 'shoes', 'jewellery', 'more')),
  price       integer not null check (price >= 0),
  sale_price  integer check (sale_price is null or sale_price >= 0),
  stock       integer not null default 0 check (stock >= 0),
  rating      numeric(2,1) not null default 0 check (rating >= 0 and rating <= 5),
  reviews     integer not null default 0 check (reviews >= 0),
  badge       text not null default '',
  sizes       text[] not null default array['One Size'],
  description text not null default '',
  image_url   text not null default '',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  name       text not null default '',
  phone      text not null default '',
  banned     boolean not null default false,
  ban_reason text not null default '',
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

create sequence if not exists public.order_seq start with 1003;

create table if not exists public.orders (
  id             uuid primary key default gen_random_uuid(),
  order_number   text not null unique default ('NC-' || nextval('public.order_seq')::text),
  user_id        uuid not null references auth.users (id) on delete cascade,
  customer_name  text not null,
  email          text not null default '',
  phone          text not null,
  city           text not null default '',
  address        text not null default '',
  items          jsonb not null default '[]'::jsonb,
  subtotal       integer not null default 0 check (subtotal >= 0),
  discount       integer not null default 0 check (discount >= 0),
  delivery       integer not null default 0 check (delivery >= 0),
  total          integer not null default 0 check (total >= 0),
  -- NO Cash on Delivery: only advance-payment methods are accepted.
  payment_method text not null check (payment_method in ('JazzCash / EasyPaisa', 'Bank Transfer')),
  payment_status text not null default 'Unpaid'
                 check (payment_status in ('Unpaid', 'Paid', 'Refunded')),
  status         text not null default 'Pending'
                 check (status in ('Pending', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled')),
  note           text not null default '',
  created_at     timestamptz not null default now()
);

create table if not exists public.promos (
  code        text primary key,
  off_percent integer not null check (off_percent >= 1 and off_percent <= 100),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create table if not exists public.settings (
  id              integer primary key,
  announce        text not null default '',
  phone           text not null default '',
  delivery_fee    integer not null default 300 check (delivery_fee >= 0),
  free_over       integer not null default 10000 check (free_over >= 0),
  jazzcash_number text not null default '',
  easypaisa_number text not null default '',
  bank_details    text not null default '',
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so RLS policies can use them safely)
-- ---------------------------------------------------------------------------

-- Is the currently signed-in user an admin?
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and is_admin = true
  );
$$;

-- First-admin claim: the FIRST signed-in user who calls this becomes admin,
-- but ONLY if no admin exists yet. After that it always returns false.
-- This is how the shop owner (passcode nayab786 in the old file version)
-- becomes the first admin on the hosted site. It can never create a
-- second admin and it can never be used to take over an existing admin.
-- Use it once, then forget it exists.
create or replace function public.claim_first_admin()
returns boolean
language plpgsql
security definer
as $$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to claim the admin role.';
  end if;
  select count(*) into v_count from public.profiles where is_admin = true;
  if v_count > 0 then
    return false;
  end if;
  update public.profiles set is_admin = true where id = auth.uid();
  return found;
end;
$$;

-- Reduce a product's stock after an order (called by the website).
-- Runs as the database owner so customers never get direct write access
-- to the products table.
create or replace function public.decrement_stock(p_product_id text, p_qty integer)
returns integer
language sql
security definer
as $$
  update public.products
     set stock = greatest(0, stock - greatest(0, p_qty))
   where id = p_product_id
  returning stock;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Create a profile row automatically whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
as $$
begin
  insert into public.profiles (id, email, name, phone)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.raw_user_meta_data ->> 'phone', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Customers may edit their own name/phone, but may NEVER make themselves
-- an admin or unban themselves. Only an admin may change is_admin/banned.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
as $$
begin
  if (old.is_admin is distinct from new.is_admin)
     or (old.banned is distinct from new.banned)
     or (old.ban_reason is distinct from new.ban_reason) then
    if not public.is_admin() then
      raise exception 'Only an admin can change admin or ban status.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_fields on public.profiles;
create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- Keep settings.updated_at fresh.
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_settings_updated_at on public.settings;
create trigger touch_settings_updated_at
  before update on public.settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.products  enable row level security;
alter table public.profiles  enable row level security;
alter table public.orders    enable row level security;
alter table public.promos    enable row level security;
alter table public.settings  enable row level security;

-- PRODUCTS: everyone can see active products; only admins can change them.
drop policy if exists "Public can view active products" on public.products;
create policy "Public can view active products"
  on public.products for select using (active = true);

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products"
  on public.products for all using (public.is_admin());

-- PROFILES: users see/edit their own row; admins see/edit everyone.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles for select using (auth.uid() = id);

drop policy if exists "Admins can view all profiles" on public.profiles;
create policy "Admins can view all profiles"
  on public.profiles for select using (public.is_admin());

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

drop policy if exists "Admins can update all profiles" on public.profiles;
create policy "Admins can update all profiles"
  on public.profiles for update using (public.is_admin());

-- ORDERS: customers create orders for themselves and read only their own.
-- Banned users cannot create orders at all (checked here, not just in the UI).
drop policy if exists "Customers can create orders" on public.orders;
create policy "Customers can create orders"
  on public.orders for insert
  with check (
    auth.uid() = user_id
    and not coalesce((select banned from public.profiles where id = auth.uid()), false)
  );

drop policy if exists "Customers can view own orders" on public.orders;
create policy "Customers can view own orders"
  on public.orders for select using (auth.uid() = user_id);

drop policy if exists "Admins can view all orders" on public.orders;
create policy "Admins can view all orders"
  on public.orders for select using (public.is_admin());

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update using (public.is_admin());

drop policy if exists "Admins can delete orders" on public.orders;
create policy "Admins can delete orders"
  on public.orders for delete using (public.is_admin());

-- PROMOS: everyone can see active codes; only admins can change them.
drop policy if exists "Public can view active promos" on public.promos;
create policy "Public can view active promos"
  on public.promos for select using (active = true);

drop policy if exists "Admins manage promos" on public.promos;
create policy "Admins manage promos"
  on public.promos for all using (public.is_admin());

-- SETTINGS: everyone can read the store settings; only admins can change them.
drop policy if exists "Public can view settings" on public.settings;
create policy "Public can view settings"
  on public.settings for select using (true);

drop policy if exists "Admins manage settings" on public.settings;
create policy "Admins manage settings"
  on public.settings for all using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage: product-images bucket (public read, admin upload only)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects for select using (bucket_id = 'product-images');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects for insert
  with check (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects for update
  using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects for delete
  using (bucket_id = 'product-images' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Grants (so the website's anon/authenticated roles can call the functions)
-- ---------------------------------------------------------------------------

grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.claim_first_admin() to authenticated;
grant execute on function public.decrement_stock(text, integer) to authenticated;
