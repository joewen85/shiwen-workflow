# AGENTS.md - 企业工作流管理平台

## 项目概览

企业级多租户工作流管理平台（P0 地基阶段），支持用户系统、RBAC 权限、后台管理。

## 技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI**: shadcn/ui + Tailwind CSS 4
- **Database**: PostgreSQL (via Supabase)
- **Auth**: Supabase Auth (邮箱登录)

## 数据库表

### 核心表
- `profiles` - 用户资料（扩展 auth.users）
- `roles` - 角色表
- `permissions` - 权限表
- `role_permissions` - 角色 - 权限关联

### 业务表
- `products` - 产品表
- `brands` - 品牌表
- `platforms` - 平台表
- `projects` - 项目表
- `departments` - 部门表
- `skills` - 技能表
- `work_plans` - 工作计划表
- `fixed_works` - 固定工作表
- `meeting_registers` - 会议登记表
- `design_arrangements` - 设计安排表
- `product_registrations` - 产品登记表
- `product_inspection_work_plans` - 巡店工作计划表
- `product_inspection_design_arrangements` - 巡店设计安排表
- `product_inspection_selected_products` - 巡店选中产品表
- `shift_schedules` - 排班表
- `workflows` - 工作流表
- `workflow_nodes` - 工作流节点表
- `workflow_edges` - 工作流边表
- `workflow_executions` - 工作流执行表
- `workflow_node_executions` - 工作流节点执行表
- `ai_selected_tasks` - AI 选中任务表

### 权重配置表
- `priority_weights` - 优先级权重
- `completion_date_weights` - 完成日期权重
- `task_cycle_weights` - 任务周期权重
- `delay_weights` - 延期权重
- `retention_date_weights` - 保留日期权重
- `dependency_urgency_weights` - 依赖紧急度权重
- `estimated_time_weights` - 预估时间权重
- `fixed_date_weights` - 固定日期权重
- `registration_date_weights` - 登记日期权重
- `sequence_weights` - 顺序权重

## 默认角色

- `super_admin` - 超级管理员（所有权限）
- `admin` - 管理员（除角色管理外的权限）
- `user` - 普通用户（仅仪表盘和工作流权限）

## 数据库初始化

### 方式一：自动初始化（推荐）
首次注册时会自动初始化 RBAC 数据：
1. 第一个注册的用户自动成为超级管理员
2. 后续注册的用户默认为普通用户

### 方式二：手动初始化
执行 `init-rbac.sql` 脚本初始化 RBAC 数据：
```bash
psql -h <host> -U <user> -d <database> -f init-rbac.sql
```

### 方式三：API 初始化
访问 `/api/init-rbac` 接口初始化 RBAC 数据：
```bash
curl https://your-domain.com/api/init-rbac
```

## 开发命令

```bash
pnpm dev          # 启动开发服务
pnpm build        # 构建生产版本
pnpm start        # 启动生产服务
pnpm ts-check     # TypeScript 类型检查
pnpm lint         # ESLint 检查
```

## 关键约束

- 前端通过 `/api/supabase-config` 获取 Supabase 配置，不直接读环境变量
- 鉴权 Header: `x-session`（值为 Supabase access_token）
- 后端 API 使用 `getSupabaseClient()` (service_role_key) 绕过 RLS
- 前端使用 `getSupabaseBrowserClientWithRetry()` 操作 Auth

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **workflow-platform-codex-ecs-migration** (39461 symbols, 88936 relationships, 224 execution flows).

> Index stale? Run `node .gitnexus/run.cjs analyze --index-only` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? Bootstrap with `npx`, `bunx`, or `pnpm dlx` — e.g. `bunx gitnexus@latest analyze` (npm 11 npx crash; #1939).

## Always Do

- **MUST run impact before editing.** Use `impact({target: "symbolName", direction: "upstream"})` or `node .gitnexus/run.cjs impact "symbolName" --direction upstream --repo .`; report callers, processes, and risk. Never substitute grep for graph analysis.
- **MUST analyze graph changes before committing.** Use `detect_changes({scope: "all"})` (MCP) or `node .gitnexus/run.cjs detect-changes --scope all --repo .` (CLI fallback). `partial: true` or `truncated: true` is not a clean check — a zero means unseen, not unaffected; re-run it. For regression review: `detect_changes({scope: "compare", base_ref: "main"})` or `node .gitnexus/run.cjs detect-changes --scope compare --base-ref "main" --repo .`.
- MUST warn on HIGH/CRITICAL `risk` pre-edit; never use `riskSharedAxes` to waive a HIGH/CRITICAL `risk` warning. Compare File/symbol: MCP File omits axes; Graph-RAG expands File.
- **MUST treat `risk: UNKNOWN` as unresolved, not as low.** An empty caller set is not evidence the symbol is unused — it can also mean the callers are not resolvable by the index (plain-object property access, dynamic dispatch, cross-language calls). `impact` pairs `UNKNOWN` with a `riskNote` saying so. Confirm with a text search before treating the symbol as safe to change or delete; do not proceed on the strength of a zero.
- **MUST use `query({search_query: "concept"})` for concepts/flows, `context({name: "symbolName"})` for a named symbol, or `impact` for blast radius, on read-only callers, dependencies, imports, or execution flow.** Graph first; text search only for empty/`UNKNOWN`/literals.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).

## Never Do

- NEVER edit a function, class, or method before MCP/CLI impact analysis.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis, and never read `UNKNOWN` as an all-clear — it means the walk could not answer, which is the one verdict that requires confirming by other means.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit before MCP/CLI graph change analysis.

## Resources

| Resource | Use for |
| --- | --- |
| `gitnexus://repo/workflow-platform-codex-ecs-migration/context` | Codebase overview, check index freshness |
| `gitnexus://repo/workflow-platform-codex-ecs-migration/clusters` | All functional areas |
| `gitnexus://repo/workflow-platform-codex-ecs-migration/processes` | All execution flows |
| `gitnexus://repo/workflow-platform-codex-ecs-migration/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
| --- | --- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus-cli/SKILL.md` |

<!-- gitnexus:end -->
