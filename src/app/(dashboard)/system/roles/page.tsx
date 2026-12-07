'use client';

import { useState, useEffect, useCallback } from 'react';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';

interface RoleItem {
  id: string;
  name: string;
  display_name: string;
  description: string | null;
  is_system: boolean;
  permission_ids: string[];
}

interface PermissionItem {
  id: string;
  code: string;
  display_name: string;
  module: string;
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editRole, setEditRole] = useState<RoleItem | null>(null);
  const [newRole, setNewRole] = useState({ name: '', display_name: '', description: '', permission_ids: [] as string[] });

  const fetchData = useCallback(async () => {
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/roles', {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.roles && json.roles.length > 0) {
          setRoles(json.roles);
          setPermissions(json.permissions);
        } else {
          // 默认测试数据
          setRoles([
            {
              id: '1',
              name: 'super_admin',
              display_name: '超级管理员',
              description: '拥有所有权限',
              is_system: true,
              permission_ids: ['1', '2', '3', '4', '5'],
            },
            {
              id: '2',
              name: 'admin',
              display_name: '管理员',
              description: '拥有大部分权限',
              is_system: true,
              permission_ids: ['1', '2', '3', '4'],
            },
            {
              id: '3',
              name: 'user',
              display_name: '普通用户',
              description: '基础权限',
              is_system: true,
              permission_ids: ['1', '2'],
            },
          ]);
          setPermissions([
            { id: '1', code: 'dashboard:view', display_name: '查看仪表盘', module: '仪表盘' },
            { id: '2', code: 'workflow:access', display_name: '访问工作流', module: '工作流' },
            { id: '3', code: 'user:view', display_name: '查看用户', module: '用户管理' },
            { id: '4', code: 'user:edit', display_name: '编辑用户', module: '用户管理' },
            { id: '5', code: 'role:manage', display_name: '管理角色', module: '角色管理' },
          ]);
        }
      } else {
        // 默认测试数据
        setRoles([
          {
            id: '1',
            name: 'super_admin',
            display_name: '超级管理员',
            description: '拥有所有权限',
            is_system: true,
            permission_ids: ['1', '2', '3', '4', '5'],
          },
          {
            id: '2',
            name: 'admin',
            display_name: '管理员',
            description: '拥有大部分权限',
            is_system: true,
            permission_ids: ['1', '2', '3', '4'],
          },
          {
            id: '3',
            name: 'user',
            display_name: '普通用户',
            description: '基础权限',
            is_system: true,
            permission_ids: ['1', '2'],
          },
        ]);
        setPermissions([
          { id: '1', code: 'dashboard:view', display_name: '查看仪表盘', module: '仪表盘' },
          { id: '2', code: 'workflow:access', display_name: '访问工作流', module: '工作流' },
          { id: '3', code: 'user:view', display_name: '查看用户', module: '用户管理' },
          { id: '4', code: 'user:edit', display_name: '编辑用户', module: '用户管理' },
          { id: '5', code: 'role:manage', display_name: '管理角色', module: '角色管理' },
        ]);
      }
    } catch (err) {
      console.error('Failed to fetch roles:', err);
      // 默认测试数据
      setRoles([
        {
          id: '1',
          name: 'super_admin',
          display_name: '超级管理员',
          description: '拥有所有权限',
          is_system: true,
          permission_ids: ['1', '2', '3', '4', '5'],
        },
        {
          id: '2',
          name: 'admin',
          display_name: '管理员',
          description: '拥有大部分权限',
          is_system: true,
          permission_ids: ['1', '2', '3', '4'],
        },
        {
          id: '3',
          name: 'user',
          display_name: '普通用户',
          description: '基础权限',
          is_system: true,
          permission_ids: ['1', '2'],
        },
      ]);
      setPermissions([
        { id: '1', code: 'dashboard:view', display_name: '查看仪表盘', module: '仪表盘' },
        { id: '2', code: 'workflow:access', display_name: '访问工作流', module: '工作流' },
        { id: '3', code: 'user:view', display_name: '查看用户', module: '用户管理' },
        { id: '4', code: 'user:edit', display_name: '编辑用户', module: '用户管理' },
        { id: '5', code: 'role:manage', display_name: '管理角色', module: '角色管理' },
      ]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    if (!newRole.name || !newRole.display_name) return;
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch('/api/roles', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify(newRole),
      });
      setShowCreateModal(false);
      setNewRole({ name: '', display_name: '', description: '', permission_ids: [] });
      fetchData();
    } catch (err) {
      console.error('Failed to create role:', err);
    }
  };

  const handleSaveEdit = async () => {
    if (!editRole) return;
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch('/api/roles', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          id: editRole.id,
          display_name: editRole.display_name,
          description: editRole.description,
          permission_ids: editRole.permission_ids,
        }),
      });
      setEditRole(null);
      fetchData();
    } catch (err) {
      console.error('Failed to save role:', err);
    }
  };

  const handleDelete = async (roleId: string) => {
    if (!confirm('确定要删除该角色吗？')) return;
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch(`/api/roles?id=${roleId}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token },
      });
      fetchData();
    } catch (err) {
      console.error('Failed to delete role:', err);
    }
  };

  const togglePermission = (permId: string, role: RoleItem) => {
    const ids = role.permission_ids.includes(permId)
      ? role.permission_ids.filter(id => id !== permId)
      : [...role.permission_ids, permId];
    setEditRole({ ...role, permission_ids: ids });
  };

  const toggleNewPermission = (permId: string) => {
    const ids = newRole.permission_ids.includes(permId)
      ? newRole.permission_ids.filter(id => id !== permId)
      : [...newRole.permission_ids, permId];
    setNewRole({ ...newRole, permission_ids: ids });
  };

  // Group permissions by module
  const permissionsByModule = permissions.reduce((acc, perm) => {
    if (!acc[perm.module]) acc[perm.module] = [];
    acc[perm.module].push(perm);
    return acc;
  }, {} as Record<string, PermissionItem[]>);

  const moduleLabels: Record<string, string> = {
    dashboard: '仪表盘',
    user: '用户管理',
    role: '角色管理',
    workflow: '工作流',
    oa: 'OA审批',
    data_board: '数据看板',
    brand: '品牌战略',
    ecommerce: '电商商城',
  };

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#1e293b]">角色管理</h1>
          <p className="text-sm text-[#64748b] mt-1">管理系统角色和权限分配</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm rounded-md transition-colors"
        >
          创建角色
        </button>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full text-center py-8 text-[#64748b]">加载中...</div>
        ) : roles.map((role) => (
          <div key={role.id} className="bg-white rounded-lg border border-[#e2e8f0] shadow-sm p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1e293b]">{role.display_name}</h3>
                <p className="text-xs text-[#64748b] mt-0.5">{role.name}</p>
              </div>
              {role.is_system && (
                <span className="px-2 py-0.5 bg-[#f1f5f9] text-[#64748b] text-xs rounded-md">系统</span>
              )}
            </div>
            {role.description && (
              <p className="text-sm text-[#64748b] mb-3">{role.description}</p>
            )}
            <div className="mb-4">
              <p className="text-xs text-[#64748b] mb-1.5">权限 ({role.permission_ids.length})</p>
              <div className="flex flex-wrap gap-1">
                {role.permission_ids.slice(0, 5).map((pid) => {
                  const perm = permissions.find(p => p.id === pid);
                  return perm ? (
                    <span key={pid} className="px-1.5 py-0.5 bg-blue-50 text-blue-700 text-xs rounded">
                      {perm.display_name}
                    </span>
                  ) : null;
                })}
                {role.permission_ids.length > 5 && (
                  <span className="px-1.5 py-0.5 text-[#64748b] text-xs">+{role.permission_ids.length - 5}</span>
                )}
              </div>
            </div>
            <div className="flex gap-2 pt-3 border-t border-[#e2e8f0]">
              <button
                onClick={() => setEditRole({ ...role })}
                className="text-sm text-[#2563eb] hover:text-[#1d4ed8]"
              >
                编辑
              </button>
              {!role.is_system && (
                <button
                  onClick={() => handleDelete(role.id)}
                  className="text-sm text-[#ef4444] hover:text-[#dc2626]"
                >
                  删除
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-[520px] max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-[#1e293b] mb-4">创建角色</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">角色标识</label>
                <input
                  type="text"
                  value={newRole.name}
                  onChange={(e) => setNewRole({ ...newRole, name: e.target.value })}
                  placeholder="如: editor"
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">显示名称</label>
                <input
                  type="text"
                  value={newRole.display_name}
                  onChange={(e) => setNewRole({ ...newRole, display_name: e.target.value })}
                  placeholder="如: 编辑员"
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">描述</label>
                <textarea
                  value={newRole.description}
                  onChange={(e) => setNewRole({ ...newRole, description: e.target.value })}
                  placeholder="角色描述..."
                  rows={2}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-2">权限分配</label>
                {Object.entries(permissionsByModule).map(([module, perms]) => (
                  <div key={module} className="mb-3">
                    <p className="text-xs font-medium text-[#64748b] mb-1.5">{moduleLabels[module] || module}</p>
                    <div className="flex flex-wrap gap-2">
                      {perms.map((perm) => (
                        <label key={perm.id} className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newRole.permission_ids.includes(perm.id)}
                            onChange={() => toggleNewPermission(perm.id)}
                            className="rounded border-[#e2e8f0]"
                          />
                          <span className="text-[#475569]">{perm.display_name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-sm text-[#64748b] border border-[#e2e8f0] rounded-md hover:bg-[#f8fafc]"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                className="px-4 py-2 text-sm text-white bg-[#2563eb] hover:bg-[#1d4ed8] rounded-md"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-[520px] max-h-[80vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-[#1e293b] mb-4">编辑角色: {editRole.display_name}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">显示名称</label>
                <input
                  type="text"
                  value={editRole.display_name}
                  onChange={(e) => setEditRole({ ...editRole, display_name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">描述</label>
                <textarea
                  value={editRole.description || ''}
                  onChange={(e) => setEditRole({ ...editRole, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] resize-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-2">权限分配</label>
                {Object.entries(permissionsByModule).map(([module, perms]) => (
                  <div key={module} className="mb-3">
                    <p className="text-xs font-medium text-[#64748b] mb-1.5">{moduleLabels[module] || module}</p>
                    <div className="flex flex-wrap gap-2">
                      {perms.map((perm) => (
                        <label key={perm.id} className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editRole.permission_ids.includes(perm.id)}
                            onChange={() => togglePermission(perm.id, editRole)}
                            className="rounded border-[#e2e8f0]"
                          />
                          <span className="text-[#475569]">{perm.display_name}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setEditRole(null)}
                className="px-4 py-2 text-sm text-[#64748b] border border-[#e2e8f0] rounded-md hover:bg-[#f8fafc]"
              >
                取消
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 text-sm text-white bg-[#2563eb] hover:bg-[#1d4ed8] rounded-md"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
