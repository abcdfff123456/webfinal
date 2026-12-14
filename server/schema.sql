-- 在 Supabase 控制台的 SQL Editor 里整体执行一次即可建表。
-- 说明：JWT 鉴权由后端自行完成，表需禁用 RLS 或使用 service_role 访问。
-- 本应用通过 service_role key 直连数据库，建议表启用 RLS 并只允许 service_role。

-- 用户表
create table if not exists public.users (
  id text primary key,
  username text not null unique,
  password text not null,
  created_at timestamptz not null default now()
);

-- 账单表
create table if not exists public.transactions (
  id text primary key,
  user_id text not null references public.users(id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  amount numeric(12, 2) not null check (amount > 0),
  category text not null,
  note text not null default '',
  date text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user_date
  on public.transactions (user_id, date desc);

-- 预算表：一个用户一个月只有一条，用 (user_id, month) 联合唯一约束
create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references public.users(id) on delete cascade,
  month text not null,
  budget_limit numeric(12, 2) not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, month)
);

-- 授权：允许 service_role 访问三张表（新版 Supabase 需显式授权）
grant usage on schema public to service_role;
grant all on public.users to service_role;
grant all on public.transactions to service_role;
grant all on public.budgets to service_role;

-- 若表由 service_role 访问，关闭 RLS 最省事（仅用于课程演示）。
-- 如需开启 RLS，请保留 service_role 的 bypass 权限并另建策略。
alter table public.users enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

-- service_role 默认绕过 RLS；若你只用 anon 访问再按需添加策略。
