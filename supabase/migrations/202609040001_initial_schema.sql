-- Workflow Platform / Supabase initial schema
-- Generated from the tables and columns used by the application source.
-- Run once in a NEW Supabase project: SQL Editor -> New query -> Run.

begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Authentication and RBAC
-- ---------------------------------------------------------------------------

create table if not exists public.roles (
  id text primary key,
  name text not null unique,
  display_name text not null,
  description text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.permissions (
  id text primary key,
  code text not null unique,
  display_name text not null,
  module text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.role_permissions (
  id text primary key default extensions.gen_random_uuid()::text,
  role_id text not null references public.roles(id) on delete cascade,
  permission_id text not null references public.permissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (role_id, permission_id)
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text,
  display_name text,
  email text,
  phone text,
  avatar_url text,
  is_active boolean not null default true,
  role_id text references public.roles(id) on delete set null,
  priority_weight integer default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists profiles_username_unique
  on public.profiles (lower(username)) where username is not null;
create unique index if not exists profiles_email_unique
  on public.profiles (lower(email)) where email is not null;
create index if not exists profiles_role_id_idx on public.profiles(role_id);

-- ---------------------------------------------------------------------------
-- Base data and weight configuration
-- ---------------------------------------------------------------------------

create table if not exists public.brands (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  priority_weight integer default 0,
  fixed_date_weight integer,
  sequence_weight integer,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.platforms (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  priority_weight integer default 0,
  fixed_date_weight integer,
  sequence_weight integer,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.departments (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  priority_weight integer default 0,
  fixed_date_weight integer,
  sequence_weight integer,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.projects (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  priority_weight integer default 0,
  fixed_date_weight integer,
  sequence_weight integer,
  fixed_date timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.skills (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  priority_weight integer default 0,
  fixed_date_weight integer,
  sequence_weight integer,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists brands_name_unique on public.brands(lower(name));
create unique index if not exists platforms_name_unique on public.platforms(lower(name));
create unique index if not exists departments_name_unique on public.departments(lower(name));
create unique index if not exists projects_name_unique on public.projects(lower(name));
create unique index if not exists skills_name_unique on public.skills(lower(name));

create table if not exists public.priority_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.fixed_date_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sequence_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.registration_date_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.completion_date_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  condition text,
  days_from integer,
  days_to integer,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_cycle_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  condition text,
  days_from integer,
  days_to integer,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.delay_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  condition text,
  days_from integer,
  days_to integer,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.retention_date_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  condition text,
  days_from integer,
  days_to integer,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.dependency_urgency_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  condition text,
  days_from integer,
  days_to integer,
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.estimated_time_weights (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  hours_from numeric(10,2),
  hours_to numeric(10,2),
  weight_value integer not null default 0,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Workflow engine
-- ---------------------------------------------------------------------------

create table if not exists public.workflows (
  id text primary key default extensions.gen_random_uuid()::text,
  name text not null,
  description text,
  status text not null default 'draft',
  category text,
  project text,
  brand text,
  platform text,
  department text,
  assigner_id uuid,
  executor_id uuid,
  executor_ids uuid[] not null default '{}'::uuid[],
  collaborator_ids uuid[] not null default '{}'::uuid[],
  collaborators jsonb not null default '[]'::jsonb,
  start_date timestamptz,
  end_date timestamptz,
  estimated_time integer,
  progress integer not null default 0 check (progress between 0 and 100),
  priority text,
  priority_reason text,
  skill_id text references public.skills(id) on delete set null,
  fixed_date_weight_id text references public.fixed_date_weights(id) on delete set null,
  registration_date_weight_id text references public.registration_date_weights(id) on delete set null,
  notes text,
  canvas_data jsonb not null default '{}'::jsonb,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workflows_status_idx on public.workflows(status);
create index if not exists workflows_created_by_idx on public.workflows(created_by);
create index if not exists workflows_created_at_idx on public.workflows(created_at desc);
create index if not exists workflows_executor_id_idx on public.workflows(executor_id);
create index if not exists workflows_executor_ids_gin_idx on public.workflows using gin(executor_ids);
create index if not exists workflows_collaborator_ids_gin_idx on public.workflows using gin(collaborator_ids);
create index if not exists workflows_end_date_idx on public.workflows(end_date);

create table if not exists public.workflow_nodes (
  id text primary key default extensions.gen_random_uuid()::text,
  workflow_id text not null references public.workflows(id) on delete cascade,
  type text not null,
  name text not null,
  description text,
  position_x numeric(12,2) not null default 0,
  position_y numeric(12,2) not null default 0,
  config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_edges (
  id text primary key default extensions.gen_random_uuid()::text,
  workflow_id text not null references public.workflows(id) on delete cascade,
  source_node_id text not null references public.workflow_nodes(id) on delete cascade,
  target_node_id text not null references public.workflow_nodes(id) on delete cascade,
  source_handle text,
  target_handle text,
  condition jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.workflow_executions (
  id text primary key default extensions.gen_random_uuid()::text,
  workflow_id text not null references public.workflows(id) on delete cascade,
  status text not null default 'pending',
  input_data jsonb,
  output_data jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workflow_node_executions (
  id text primary key default extensions.gen_random_uuid()::text,
  execution_id text not null references public.workflow_executions(id) on delete cascade,
  node_id text not null references public.workflow_nodes(id) on delete cascade,
  status text not null default 'pending',
  input_data jsonb,
  output_data jsonb,
  error_message text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists workflow_nodes_workflow_idx on public.workflow_nodes(workflow_id);
create index if not exists workflow_edges_workflow_idx on public.workflow_edges(workflow_id);
create index if not exists workflow_executions_workflow_idx on public.workflow_executions(workflow_id);
create index if not exists workflow_node_executions_execution_idx on public.workflow_node_executions(execution_id);

-- ---------------------------------------------------------------------------
-- Products, shops and selectable products
-- ---------------------------------------------------------------------------

create table if not exists public.products (
  id uuid primary key default extensions.gen_random_uuid(),
  created_by uuid,
  brand text,
  platform text,
  product_name text,
  manager text,
  name text,
  category text,
  price numeric(12,2),
  status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.selected_products (
  id bigint generated by default as identity primary key,
  user_id uuid not null,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table if not exists public.product_inspection_selected_products (
  id bigint generated by default as identity primary key,
  created_by uuid not null,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (created_by, product_id)
);

create table if not exists public.shops (
  id uuid primary key default extensions.gen_random_uuid(),
  brand text,
  platform text,
  shop_name text not null,
  owner text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_created_by_idx on public.products(created_by);
create index if not exists shops_brand_platform_idx on public.shops(brand, platform);

-- ---------------------------------------------------------------------------
-- Monthly work tables and registrations
-- ---------------------------------------------------------------------------

create table if not exists public.work_plans (
  id bigint generated by default as identity primary key,
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  label3 text,
  remark text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_registrations (
  id bigint generated by default as identity primary key,
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  label3 text,
  remark text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.design_arrangements (
  id bigint generated by default as identity primary key,
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  remark text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.design_arrangements_2 (
  id bigint generated by default as identity primary key,
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  remark text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.design_arrangements_3 (
  id bigint generated by default as identity primary key,
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  remark text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_inspection_work_plans (
  id uuid primary key default extensions.gen_random_uuid(),
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extras text[] not null default '{}'::text[],
  column_labels text[] not null default '{}'::text[],
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_inspection_design_arrangements (
  id uuid primary key default extensions.gen_random_uuid(),
  created_by uuid,
  product_id uuid references public.products(id) on delete set null,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  extras text[] not null default '{}'::text[],
  column_labels text[] not null default '{}'::text[],
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_inspection_product_registrations (
  id uuid primary key default extensions.gen_random_uuid(),
  created_by uuid,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.shift_schedules (
  id bigint generated by default as identity primary key,
  year integer not null,
  month integer not null check (month between 1 and 12),
  employee_name text not null,
  position text,
  day integer not null check (day between 1 and 31),
  shift_type text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (year, month, employee_name, day)
);

create table if not exists public.visual_arrangements (
  id bigint generated by default as identity primary key,
  year integer not null,
  month integer not null check (month between 1 and 12),
  row_index integer not null default 0,
  platform text,
  shop text,
  extra text,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  assignees jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists work_plans_period_idx on public.work_plans(year, month, row_index);
create index if not exists product_registrations_period_idx on public.product_registrations(year, month, row_index);
create index if not exists design_arrangements_period_idx on public.design_arrangements(year, month, row_index);
create index if not exists design_arrangements_2_period_idx on public.design_arrangements_2(year, month, row_index);
create index if not exists design_arrangements_3_period_idx on public.design_arrangements_3(year, month, row_index);
create index if not exists product_inspection_work_plans_period_idx on public.product_inspection_work_plans(year, month, row_index);
create index if not exists product_inspection_design_period_idx on public.product_inspection_design_arrangements(year, month, row_index);
create index if not exists product_inspection_registration_period_idx on public.product_inspection_product_registrations(year, month, row_index);
create index if not exists visual_arrangements_period_idx on public.visual_arrangements(year, month, row_index);
create index if not exists visual_arrangements_assignees_gin_idx on public.visual_arrangements using gin(assignees);

-- ---------------------------------------------------------------------------
-- Fixed work, meeting and task modules
-- ---------------------------------------------------------------------------

create table if not exists public.fixed_works (
  id bigint generated by default as identity primary key,
  project text,
  brand text,
  platform text,
  task_name text,
  work_content text,
  frequency text,
  assigner text,
  executor text,
  day text,
  reminder_date text,
  status text,
  duration text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.meeting_registrations (
  id bigint generated by default as identity primary key,
  project text,
  brand text,
  platform text,
  task_name text,
  work_content text,
  frequency text,
  assigner text,
  executor text,
  day text,
  reminder_date text,
  status text,
  duration text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.meeting_registers (
  id bigint generated by default as identity primary key,
  project text,
  brand text,
  platform text,
  task_name text,
  frequency text,
  assigner text,
  executor text,
  day text,
  reminder_date text,
  meeting_name text,
  meeting_date text,
  meeting_time text,
  location text,
  organizer text,
  participants text,
  meeting_type text,
  duration text,
  estimated_time text,
  work_content text,
  notes text,
  status text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default extensions.gen_random_uuid(),
  date date not null,
  person text,
  project text,
  shop text,
  work text,
  progress integer not null default 0 check (progress between 0 and 100),
  status text,
  actual_date date,
  remark text,
  source text,
  assignees jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_date_idx on public.tasks(date);
create index if not exists tasks_person_idx on public.tasks(person);
create index if not exists tasks_assignees_gin_idx on public.tasks using gin(assignees);

-- ---------------------------------------------------------------------------
-- Work-content tables and AI selection
-- ---------------------------------------------------------------------------

create table if not exists public.work_content_tables (
  id uuid primary key default extensions.gen_random_uuid(),
  shop_id uuid references public.shops(id) on delete cascade,
  table_name text,
  year integer not null,
  month integer not null check (month between 1 and 12),
  fixed_columns jsonb not null default '[]'::jsonb,
  rows_data jsonb not null default '[]'::jsonb,
  day_data jsonb not null default '{}'::jsonb,
  day_colors jsonb not null default '{}'::jsonb,
  day_status jsonb not null default '{}'::jsonb,
  merged_cells jsonb not null default '[]'::jsonb,
  col_widths jsonb not null default '{}'::jsonb,
  table_owner text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists work_content_shop_period_unique
  on public.work_content_tables(shop_id, year, month) where shop_id is not null;
create unique index if not exists work_content_name_period_unique
  on public.work_content_tables(table_name, year, month) where shop_id is null and table_name is not null;

create table if not exists public.ai_selected_tasks (
  id uuid primary key default extensions.gen_random_uuid(),
  task_id text,
  executor_id text not null,
  task_name text,
  project text,
  brand text,
  platform text,
  content text,
  notes text,
  priority text,
  source text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists ai_selected_tasks_executor_idx on public.ai_selected_tasks(executor_id);
create index if not exists ai_selected_tasks_task_idx on public.ai_selected_tasks(task_id);

-- The app reads this public compatibility table for login logs. Supabase Auth's
-- own audit table lives in the protected auth schema and is not exposed via REST.
create table if not exists public.audit_log_entries (
  id uuid primary key default extensions.gen_random_uuid(),
  payload text,
  ip_address text,
  created_at timestamptz not null default now()
);

create table if not exists public.health_check (
  id bigint generated by default as identity primary key,
  status text not null default 'ok',
  checked_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Updated-at triggers
-- ---------------------------------------------------------------------------

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'roles', 'profiles', 'brands', 'platforms', 'departments', 'projects',
    'skills', 'priority_weights', 'fixed_date_weights', 'sequence_weights',
    'registration_date_weights', 'completion_date_weights',
    'task_cycle_weights', 'delay_weights', 'retention_date_weights',
    'dependency_urgency_weights', 'estimated_time_weights', 'workflows',
    'workflow_nodes', 'workflow_executions', 'workflow_node_executions',
    'products', 'shops', 'work_plans', 'product_registrations',
    'design_arrangements', 'design_arrangements_2', 'design_arrangements_3',
    'product_inspection_work_plans', 'product_inspection_design_arrangements',
    'product_inspection_product_registrations', 'shift_schedules',
    'visual_arrangements', 'fixed_works', 'meeting_registrations',
    'meeting_registers', 'tasks', 'work_content_tables'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', table_name);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      table_name
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed built-in roles and permissions
-- ---------------------------------------------------------------------------

insert into public.roles (id, name, display_name, description, is_system) values
  ('role-super-admin', 'super_admin', '超级管理员', '拥有所有权限', true),
  ('role-admin', 'admin', '管理员', '拥有大部分权限', true),
  ('role-user', 'user', '普通用户', '基础权限', true)
on conflict (id) do update set
  name = excluded.name,
  display_name = excluded.display_name,
  description = excluded.description,
  is_system = excluded.is_system;

insert into public.permissions (id, code, display_name, module) values
  ('perm-dashboard', 'dashboard:view', '查看仪表盘', 'dashboard'),
  ('perm-user-view', 'user:view', '查看用户', 'user'),
  ('perm-user-manage', 'user:manage', '管理用户', 'user'),
  ('perm-role-view', 'role:view', '查看角色', 'role'),
  ('perm-role-manage', 'role:manage', '管理角色', 'role'),
  ('perm-workflow', 'workflow:access', '访问工作流', 'workflow'),
  ('perm-workflow-manage', 'workflow:manage', '管理工作流', 'workflow'),
  ('perm-oa', 'oa:access', '访问 OA 审批', 'oa'),
  ('perm-data-board', 'data_board:access', '访问数据看板', 'data_board'),
  ('perm-brand', 'brand:access', '访问品牌战略', 'brand'),
  ('perm-ecommerce', 'ecommerce:access', '访问电商商城', 'ecommerce')
on conflict (id) do update set
  code = excluded.code,
  display_name = excluded.display_name,
  module = excluded.module;

insert into public.role_permissions (role_id, permission_id)
select 'role-super-admin', id from public.permissions
on conflict (role_id, permission_id) do nothing;

insert into public.role_permissions (role_id, permission_id) values
  ('role-admin', 'perm-dashboard'),
  ('role-admin', 'perm-user-view'),
  ('role-admin', 'perm-user-manage'),
  ('role-admin', 'perm-role-view'),
  ('role-admin', 'perm-workflow'),
  ('role-admin', 'perm-workflow-manage'),
  ('role-admin', 'perm-oa'),
  ('role-admin', 'perm-data-board'),
  ('role-admin', 'perm-brand'),
  ('role-admin', 'perm-ecommerce'),
  ('role-user', 'perm-dashboard'),
  ('role-user', 'perm-workflow')
on conflict (role_id, permission_id) do nothing;

-- ---------------------------------------------------------------------------
-- Automatically create profiles. The first account becomes super-admin.
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  initial_role text;
begin
  perform pg_advisory_xact_lock(428051);

  if exists (select 1 from public.profiles) then
    initial_role := 'role-user';
  else
    initial_role := 'role-super-admin';
  end if;

  insert into public.profiles (
    id, username, display_name, email, phone, role_id, is_active
  ) values (
    new.id,
    nullif(new.raw_user_meta_data ->> 'username', ''),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'username', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.email,
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    initial_role,
    true
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles if Auth users were created before this migration.
with ranked_users as (
  select
    id,
    email,
    raw_user_meta_data,
    row_number() over (order by created_at, id) as account_order
  from auth.users
)
insert into public.profiles (id, username, display_name, email, phone, role_id, is_active)
select
  id,
  nullif(raw_user_meta_data ->> 'username', ''),
  coalesce(
    nullif(raw_user_meta_data ->> 'display_name', ''),
    nullif(raw_user_meta_data ->> 'username', ''),
    split_part(coalesce(email, ''), '@', 1)
  ),
  email,
  nullif(raw_user_meta_data ->> 'phone', ''),
  case when account_order = 1 then 'role-super-admin' else 'role-user' end,
  true
from ranked_users
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
drop policy if exists profiles_read_authenticated on public.profiles;
create policy profiles_read_authenticated
  on public.profiles for select to authenticated using (true);
drop policy if exists profiles_insert_self on public.profiles;
create policy profiles_insert_self
  on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self
  on public.profiles for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'roles', 'permissions', 'role_permissions', 'brands', 'platforms',
    'departments', 'projects', 'skills', 'priority_weights',
    'fixed_date_weights', 'sequence_weights', 'registration_date_weights',
    'completion_date_weights', 'task_cycle_weights', 'delay_weights',
    'retention_date_weights', 'dependency_urgency_weights',
    'estimated_time_weights', 'workflows', 'workflow_nodes', 'workflow_edges',
    'workflow_executions', 'workflow_node_executions', 'products',
    'selected_products', 'product_inspection_selected_products', 'shops',
    'work_plans', 'product_registrations', 'design_arrangements',
    'design_arrangements_2', 'design_arrangements_3',
    'product_inspection_work_plans', 'product_inspection_design_arrangements',
    'product_inspection_product_registrations', 'shift_schedules',
    'visual_arrangements', 'fixed_works', 'meeting_registrations',
    'meeting_registers', 'tasks', 'work_content_tables', 'ai_selected_tasks',
    'audit_log_entries', 'health_check'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists authenticated_access on public.%I', table_name);
    execute format(
      'create policy authenticated_access on public.%I for all to authenticated using (true) with check (true)',
      table_name
    );
  end loop;
end;
$$;

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on function public.set_updated_at() to authenticated, service_role;

commit;
