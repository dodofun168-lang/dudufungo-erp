-- 嘟嘟FUN購 LINE 團購 AI 自動化進銷存系統 — Supabase PostgreSQL Schema (v8.3 定案規格)
-- 取貨付款模式、月份已取貨獲利統計、支援同客戶手動多品項現場加購

create extension if not exists "pgcrypto";

-- 1. 供應商
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact_info text default '',
  note text default '',
  created_at timestamptz not null default now()
);

-- 2. 商品
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text default '',
  thumb text default 'box',
  show_image boolean not null default true,
  image_url text,
  cost_price integer not null default 0,
  sell_price integer not null default 0,
  status text not null default 'open' check (status in ('draft', 'open', 'closed', 'arrived', 'completed')),
  created_via text not null default 'admin' check (created_via in ('admin', 'ai_group')),
  ai_confidence numeric(4, 2),
  supplier_id uuid references public.suppliers(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_status on public.products(status);
create index if not exists idx_products_code on public.products(code);

-- 3. LINE 訊息與商品映射（60 秒圖文聚合，供客戶回覆圖片/文字 +1 100% 命中商品）
create table if not exists public.line_message_mappings (
  line_message_id text primary key,
  product_id uuid references public.products(id) on delete cascade,
  message_type text not null check (message_type in ('text', 'image')),
  seller_line_user_id text not null,
  image_storage_path text,
  created_at timestamptz not null default now()
);

create index if not exists idx_line_mappings_seller_time
  on public.line_message_mappings(seller_line_user_id, created_at desc);

-- 4. 客戶（以不可變 line_user_id 為主鍵；手動建單客戶以 manual_xxx 識別）
create table if not exists public.customers (
  line_user_id text primary key,
  display_name text not null,
  picture_url text,
  note text default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_customers_display_name on public.customers(display_name);

-- 5. 訂單（統一管理「團購喊單」與「手動現場加購」，支援按成立月份統計已取貨獲利）
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  custom_name text, -- 手動現場加購品名（product_id 為 null 時使用）
  customer_line_user_id text not null references public.customers(line_user_id) on delete cascade,
  quantity integer not null check (quantity > 0),
  unit_price integer not null default 0,
  unit_cost integer not null default 0,
  fulfillment_status text not null default 'pending' check (fulfillment_status in ('pending', 'ready', 'picked_up')),
  seller_note text default '',
  source_type text not null default 'line_chat' check (source_type in ('line_chat', 'liff_order', 'note_ai_import', 'manual')),
  source_message_id text,
  raw_message text default '',
  ai_confidence numeric(4, 2),
  order_month text not null default to_char(now(), 'YYYY-MM'),
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_customer on public.orders(customer_line_user_id);
create index if not exists idx_orders_product on public.orders(product_id);
create index if not exists idx_orders_month_status on public.orders(order_month, fulfillment_status);

-- 6. AI 待人工確認佇列
create table if not exists public.ai_review_queue (
  id uuid primary key default gen_random_uuid(),
  line_message_id text unique,
  line_user_id text not null,
  display_name text not null,
  raw_message text not null,
  quoted_message_id text,
  suggested_product_id uuid references public.products(id) on delete set null,
  suggested_qty integer not null default 1,
  reason text not null default 'low_confidence',
  reason_label text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_review_queue_unresolved on public.ai_review_queue(resolved, created_at desc);

-- 7. LINE Webhook 冪等去重紀錄
create table if not exists public.webhook_events_log (
  webhook_event_id text primary key,
  received_at timestamptz not null default now()
);

-- 8. 系統設定（單列）
create table if not exists public.settings (
  id integer primary key default 1 check (id = 1),
  group_name text not null default '✨ 嘟嘟FUN購 200人好物團購群',
  target_group_id text default '',
  seller_line_user_ids text[] not null default '{}',
  binding_detect_mode boolean not null default false,
  store_name text not null default '嘟嘟FUN購',
  receipt_footer text not null default '嘟嘟FUN購歡迎您再次光臨！',
  receipt_phone text not null default '嘟媽：0922-207-533',
  pickup_note text not null default '每週三、五 14:00-20:00 門市自取；現場取貨付款。',
  updated_at timestamptz not null default now()
);

insert into public.settings (id) values (1) on conflict (id) do nothing;
