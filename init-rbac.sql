-- =====================================================
-- 企业工作流管理平台 - 数据库初始化脚本
-- 执行此脚本初始化 RBAC 角色、权限和关联数据
-- =====================================================

-- 1. 初始化角色
INSERT INTO roles (id, name, display_name, description, is_system) VALUES
  ('role-super-admin', 'super_admin', '超级管理员', '拥有所有权限', true),
  ('role-admin', 'admin', '管理员', '拥有大部分权限', true),
  ('role-user', 'user', '普通用户', '基础权限', true)
ON CONFLICT (id) DO NOTHING;

-- 2. 初始化权限
INSERT INTO permissions (id, code, display_name, module) VALUES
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
ON CONFLICT (id) DO NOTHING;

-- 3. 初始化角色 - 权限关联
-- 超级管理员 - 所有权限
INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('role-super-admin', 'perm-dashboard'),
  ('role-super-admin', 'perm-user-view'),
  ('role-super-admin', 'perm-user-manage'),
  ('role-super-admin', 'perm-role-view'),
  ('role-super-admin', 'perm-role-manage'),
  ('role-super-admin', 'perm-workflow'),
  ('role-super-admin', 'perm-workflow-manage'),
  ('role-super-admin', 'perm-oa'),
  ('role-super-admin', 'perm-data-board'),
  ('role-super-admin', 'perm-brand'),
  ('role-super-admin', 'perm-ecommerce')
ON CONFLICT DO NOTHING;

-- 管理员 - 除角色管理外的权限
INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('role-admin', 'perm-dashboard'),
  ('role-admin', 'perm-user-view'),
  ('role-admin', 'perm-user-manage'),
  ('role-admin', 'perm-role-view'),
  ('role-admin', 'perm-workflow'),
  ('role-admin', 'perm-workflow-manage'),
  ('role-admin', 'perm-oa'),
  ('role-admin', 'perm-data-board'),
  ('role-admin', 'perm-brand'),
  ('role-admin', 'perm-ecommerce')
ON CONFLICT DO NOTHING;

-- 普通用户 - 基础权限
INSERT INTO role_permissions (role_id, permission_id) VALUES
  ('role-user', 'perm-dashboard'),
  ('role-user', 'perm-workflow')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 验证初始化结果
-- =====================================================
-- SELECT * FROM roles ORDER BY id;
-- SELECT * FROM permissions ORDER BY module, code;
-- SELECT rp.role_id, r.name as role_name, p.code as permission_code 
-- FROM role_permissions rp 
-- JOIN roles r ON rp.role_id = r.id 
-- JOIN permissions p ON rp.permission_id = p.id 
-- ORDER BY r.name, p.code;
