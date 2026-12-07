# ECS 部署说明

本项目由扣子编程导出，现以 GitHub 作为唯一源码来源。ECS 部署应从 `main` 分支拉取，真实密钥只保存在服务器中。

## 当前状态

第一阶段已提供 Docker 部署骨架。正式上线前仍需完成：

1. 在新 Supabase 项目中创建完整数据库结构、索引、触发器和 RLS 策略。
2. 根据需要迁移原系统的账号和业务数据。
3. 设置 Supabase 环境变量。
4. 将 AI 建议接口从 `coze-coding-dev-sdk` 迁移到独立模型 API。
5. 完成登录、权限、保存、导入、导出和 AI 建议的回归测试。

## ECS 准备

建议使用 Ubuntu 22.04 或 24.04，并安装 Git、Docker Engine 和 Docker Compose Plugin。

服务器安全组仅开放：

- 22：SSH，建议限制来源 IP。
- 80：HTTP。
- 443：HTTPS。
- 5000：只用于首次测试；正式上线后应关闭公网访问并由 Nginx 反向代理。

## 拉取代码

```bash
git clone https://github.com/lip666950-hash/workflow-platform.git
cd workflow-platform
cp .env.example .env
chmod 600 .env
```

私有仓库建议使用 GitHub Deploy Key，不要在服务器保存个人 GitHub 密码。

## 环境变量

编辑 `.env` 并填写新 Supabase 项目的真实值：

```env
NODE_ENV=production
COZE_PROJECT_ENV=PROD
HOSTNAME=0.0.0.0
PORT=5000
DEPLOY_RUN_PORT=5000

COZE_SUPABASE_URL=
COZE_SUPABASE_ANON_KEY=
COZE_SUPABASE_SERVICE_ROLE_KEY=
```

`COZE_SUPABASE_SERVICE_ROLE_KEY` 权限很高，只能保存在 ECS 环境中，不得提交到 GitHub 或发送到前端。

## 构建和启动

```bash
docker compose up -d --build
docker compose ps
docker compose logs --tail=200 workflow-platform
```

首次测试地址：

```text
http://ECS公网IP:5000
```

## 更新版本

代码合并到 `main` 后：

```bash
git pull --ff-only origin main
docker compose up -d --build
```

更新数据库结构前必须备份数据库，并为数据库变更单独编写迁移脚本。

## 回滚

部署前记录当前提交：

```bash
git rev-parse HEAD
```

需要回滚时切换到已验证提交，再重新构建容器。原始扣子版本保存在 `archive/coze-final` 分支。
