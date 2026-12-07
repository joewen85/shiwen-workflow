# Supabase 初始化说明

本说明用于把 Workflow Platform 连接到一个全新的 Supabase 项目。数据库结构来自当前应用源码实际访问的表和字段。

## 1. 执行数据库迁移

1. 登录 Supabase Dashboard，进入你的项目。
2. 打开 **SQL Editor**，点击 **New query**。
3. 打开仓库中的 `supabase/migrations/202609040001_initial_schema.sql`，复制全部内容到编辑器。
4. 点击 **Run**，等待事务执行完成。
5. 不要重复手工修改表字段；后续结构变更统一新增迁移文件。

这个迁移会：

- 创建应用源码使用的业务表、索引和外键；
- 初始化 `super_admin`、`admin`、`user` 三个角色及权限；
- 开启行级安全策略（RLS），拒绝匿名用户直接读写数据；
- 为新注册用户自动建立 `profiles` 记录；
- 把第一位注册用户设为超级管理员，后续用户默认为普通用户；
- 如果执行迁移前已在 Supabase Auth 建过账号，会自动补建用户资料，最早账号成为超级管理员。

## 2. 创建第一个登录账号

推荐在执行迁移后创建账号：

1. Supabase Dashboard -> **Authentication** -> **Users**。
2. 点击 **Add user** -> **Create new user**。
3. 填写邮箱和临时密码，并启用自动确认（Auto Confirm User）。
4. 创建成功后，到 **Table Editor** -> `profiles` 检查该账号的 `role_id` 是否为 `role-super-admin`。

如果你已经建过 Auth 账号，迁移执行完成后直接检查 `profiles` 即可。

## 3. 获取连接参数

Supabase Dashboard -> **Project Settings** -> **API**，记录：

- Project URL
- `anon` / publishable key
- `service_role` / secret key

不要把真实密钥提交到 GitHub，也不要发到聊天、截图或工单。部署到 ECS 时，只写入服务器上的 `.env`：

```dotenv
COZE_SUPABASE_URL=https://你的项目编号.supabase.co
COZE_SUPABASE_ANON_KEY=你的匿名公钥
COZE_SUPABASE_SERVICE_ROLE_KEY=你的服务端密钥
```

`COZE_SUPABASE_SERVICE_ROLE_KEY` 权限很高，只能存在 ECS 服务端环境中，不能写进前端代码或以 `NEXT_PUBLIC_` 开头。

## 4. 验证数据库

在 SQL Editor 中运行：

```sql
select count(*) as table_count
from information_schema.tables
where table_schema = 'public'
  and table_type = 'BASE TABLE';

select id, name, display_name
from public.roles
order by id;

select p.id, p.email, p.display_name, p.role_id, p.is_active
from public.profiles p
order by p.created_at;
```

预期结果：

- `table_count` 至少为 45；
- `roles` 返回 3 行；
- 创建登录账号后，`profiles` 中出现对应记录；
- 第一位账号的 `role_id` 为 `role-super-admin`。

## 5. 当前兼容性说明

- 这是给新 Supabase 项目的“空库建模”，不会自动复制扣子旧项目中的历史数据。
- 如果需要旧数据，必须从旧 Supabase 导出后按表迁移，并单独处理 Auth 用户；不要直接复制密码哈希。
- 为兼容现有源码，共享业务表允许所有已登录用户通过 Supabase API 读写；后台管理操作仍由服务端 `service_role` 完成。系统正式对公网开放前，应再按角色细化 RLS 权限。
- `public.audit_log_entries` 是应用现有登录日志页面的兼容表。Supabase 自带的 `auth.audit_log_entries` 位于受保护的 `auth` schema，当前应用不会自动把其内容同步到兼容表。
- AI 建议接口还依赖扣子 SDK。数据库和普通工作流可先部署，但“AI 生成建议”需要后续替换为独立模型接口，才能完全脱离扣子。

## 6. 下一步

数据库迁移成功后，再进行 ECS 部署：把三项 Supabase 参数写入 ECS 的 `.env`，执行 Docker Compose，并在 Supabase Authentication URL Configuration 中加入正式域名的回调地址。

