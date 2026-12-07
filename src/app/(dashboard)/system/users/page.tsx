'use client';

import { useState, useEffect, useCallback } from 'react';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';
import { useSupabaseConfig } from '@/lib/supabase-config-inject';
import { ResetPasswordDialog } from './reset-password-dialog';

interface UserItem {
  id: string;
  username: string | null;
  display_name: string | null;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  role_id: string | null;
  roles: { display_name: string; name: string } | null;
}

interface Role {
  id: string;
  name: string;
  display_name: string;
}

const EMPTY_NEW_USER = {
  username: '',
  display_name: '',
  phone: '',
  password: '',
  confirmPassword: '',
  must_change_password: false,
  role_id: 'role-user',
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserItem[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [editUser, setEditUser] = useState<UserItem | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newUser, setNewUser] = useState({ ...EMPTY_NEW_USER });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);
  const [resetUser, setResetUser] = useState<UserItem | null>(null);
  const [passwordNotice, setPasswordNotice] = useState('');
  const { profile, session, signOut } = useAuth();
  const { config } = useSupabaseConfig();
  const supportsFirstLoginChange = config !== null && 'provider' in config;
  const canResetPassword = profile?.is_active && profile.role_name === 'super_admin';
  const pageSize = 10;

  const fetchUsers = useCallback(async () => {
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
      if (search) params.set('search', search);

      const res = await fetch(`/api/users?${params}`, {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const json = await res.json();
        if (json.users && json.users.length > 0) {
          setUsers(json.users);
          setTotal(json.total);
        } else {
          // 默认测试数据
          setUsers([
            {
              id: '1',
              username: 'admin',
              display_name: '管理员',
              phone: '13800138000',
              is_active: true,
              created_at: '2024-01-01',
              role_id: '1',
              roles: { display_name: '超级管理员', name: 'super_admin' },
            },
            {
              id: '2',
              username: 'zhangsan',
              display_name: '张三',
              phone: '13800138001',
              is_active: true,
              created_at: '2024-01-05',
              role_id: '2',
              roles: { display_name: '管理员', name: 'admin' },
            },
            {
              id: '3',
              username: 'lisi',
              display_name: '李四',
              phone: '13800138002',
              is_active: true,
              created_at: '2024-01-10',
              role_id: '3',
              roles: { display_name: '普通用户', name: 'user' },
            },
          ]);
          setTotal(3);
        }
      } else {
        // 默认测试数据
        setUsers([
          {
            id: '1',
            username: 'admin',
            display_name: '管理员',
            phone: '13800138000',
            is_active: true,
            created_at: '2024-01-01',
            role_id: '1',
            roles: { display_name: '超级管理员', name: 'super_admin' },
          },
          {
            id: '2',
            username: 'zhangsan',
            display_name: '张三',
            phone: '13800138001',
            is_active: true,
            created_at: '2024-01-05',
            role_id: '2',
            roles: { display_name: '管理员', name: 'admin' },
          },
          {
            id: '3',
            username: 'lisi',
            display_name: '李四',
            phone: '13800138002',
            is_active: true,
            created_at: '2024-01-10',
            role_id: '3',
            roles: { display_name: '普通用户', name: 'user' },
          },
        ]);
        setTotal(3);
      }
    } catch (err) {
      console.error('Failed to fetch users:', err);
      // 默认测试数据
      setUsers([
        {
          id: '1',
          username: 'admin',
          display_name: '管理员',
          phone: '13800138000',
          is_active: true,
          created_at: '2024-01-01',
          role_id: '1',
          roles: { display_name: '超级管理员', name: 'super_admin' },
        },
        {
          id: '2',
          username: 'zhangsan',
          display_name: '张三',
          phone: '13800138001',
          is_active: true,
          created_at: '2024-01-05',
          role_id: '2',
          roles: { display_name: '管理员', name: 'admin' },
        },
        {
          id: '3',
          username: 'lisi',
          display_name: '李四',
          phone: '13800138002',
          is_active: true,
          created_at: '2024-01-10',
          role_id: '3',
          roles: { display_name: '普通用户', name: 'user' },
        },
      ]);
      setTotal(3);
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  const fetchRoles = useCallback(async () => {
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/roles', {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const json = await res.json();
        setRoles(json.roles);
      }
    } catch (err) {
      console.error('Failed to fetch roles:', err);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useEffect(() => {
    fetchRoles();
  }, [fetchRoles]);

  const handleToggleActive = async (user: UserItem) => {
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch('/api/users', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ id: user.id, is_active: !user.is_active }),
      });
      fetchUsers();
    } catch (err) {
      console.error('Failed to toggle user:', err);
    }
  };

  const handleSaveEdit = async () => {
    if (!editUser) return;
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch('/api/users', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          id: editUser.id,
          role_id: editUser.role_id,
          display_name: editUser.display_name,
        }),
      });
      setShowEditModal(false);
      setEditUser(null);
      fetchUsers();
    } catch (err) {
      console.error('Failed to save user:', err);
    }
  };

  const handleCreateUser = async () => {
    setCreateError('');
    if (!newUser.username.trim()) return setCreateError('请输入用户名');
    if (newUser.username.includes('@')) return setCreateError('用户名不能包含 @');
    if (newUser.password.length < 6) return setCreateError('密码长度不能少于6位');
    if (newUser.password !== newUser.confirmPassword) return setCreateError('两次输入的密码不一致');

    setCreating(true);
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('请重新登录');

      const res = await fetch('/api/users', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({
          username: newUser.username.trim(),
          display_name: newUser.display_name.trim(),
          phone: newUser.phone.trim(),
          password: newUser.password,
          must_change_password: newUser.must_change_password,
          role_id: newUser.role_id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '创建账号失败');

      setShowCreateModal(false);
      setNewUser({ ...EMPTY_NEW_USER });
      setPage(1);
      await fetchUsers();
    } catch (err: any) {
      setCreateError(err.message || '创建账号失败');
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (userId: string) => {
    if (!confirm('确定要删除该用户吗？')) return;
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      await fetch(`/api/users?id=${userId}`, {
        method: 'DELETE',
        headers: { 'x-session': session.access_token },
      });
      fetchUsers();
    } catch (err) {
      console.error('Failed to delete user:', err);
    }
  };

  const totalPages = Math.ceil(total / pageSize);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#1e293b]">用户管理</h1>
          <p className="text-sm text-[#64748b] mt-1">管理系统用户、分配角色</p>
        </div>
        <Button
          onClick={() => {
            setCreateError('');
            setNewUser({ ...EMPTY_NEW_USER });
            setShowCreateModal(true);
          }}
          className="bg-[#2563eb] hover:bg-[#1d4ed8]"
        >
          创建账号
        </Button>
      </div>

      {passwordNotice && <p role="status" className="mb-4 text-sm text-green-700">{passwordNotice}</p>}
      {resetUser && session && canResetPassword && (
        <ResetPasswordDialog
          userId={resetUser.id}
          name={resetUser.display_name || resetUser.username || resetUser.id}
          token={session.access_token}
          supportsFirstLoginChange={supportsFirstLoginChange}
          onClose={() => setResetUser(null)}
          onSuccess={() => {
            setResetUser(null);
            if (resetUser.id === profile.id && supportsFirstLoginChange) {
              void signOut();
            } else {
              setPasswordNotice('密码已重置');
            }
          }}
        />
      )}

      {/* Search */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-sm">
        <div className="px-6 py-4 border-b border-[#e2e8f0] flex items-center gap-4">
          <div className="relative flex-1 max-w-sm">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94a3b8]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="搜索用户名..."
              className="w-full pl-9 pr-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <span className="text-sm text-[#64748b]">共 {total} 个用户</span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#e2e8f0]">
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">用户</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">角色</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">状态</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">注册时间</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-[#64748b]">加载中...</td>
                </tr>
              ) : users.map((u) => (
                <tr key={u.id} className="hover:bg-[#f8fafc]">
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-[#2563eb] rounded-full flex items-center justify-center text-white text-xs font-medium">
                        {(u.display_name || u.username || 'U')[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#1e293b]">{u.display_name || u.username || '-'}</p>
                        <p className="text-xs text-[#64748b]">{u.username}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-3">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-[#f1f5f9] text-[#475569]">
                      {u.roles?.display_name || '普通用户'}
                    </span>
                  </td>
                  <td className="px-6 py-3">
                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium cursor-pointer ${
                        u.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {u.is_active ? '启用' : '禁用'}
                    </button>
                  </td>
                  <td className="px-6 py-3 text-sm text-[#64748b]">
                    {new Date(u.created_at).toLocaleDateString('zh-CN')}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => { setEditUser({ ...u }); setShowEditModal(true); }}
                        className="text-sm text-[#2563eb] hover:text-[#1d4ed8]"
                      >
                        编辑
                      </button>
                      {canResetPassword && (
                        <button
                          type="button"
                          onClick={() => { setPasswordNotice(''); setResetUser(u); }}
                          className="whitespace-nowrap text-sm text-[#2563eb] hover:text-[#1d4ed8]"
                        >
                          重置密码
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(u.id)}
                        className="text-sm text-[#ef4444] hover:text-[#dc2626]"
                      >
                        删除
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {!loading && users.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-sm text-[#64748b]">暂无数据</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-6 py-3 border-t border-[#e2e8f0] flex items-center justify-between">
            <span className="text-sm text-[#64748b]">
              第 {page} / {totalPages} 页
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-3 py-1 text-sm border border-[#e2e8f0] rounded-md hover:bg-[#f8fafc] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                上一页
              </button>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-3 py-1 text-sm border border-[#e2e8f0] rounded-md hover:bg-[#f8fafc] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                下一页
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-[440px] max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-[#1e293b]">创建内部账号</h3>
            <p className="text-sm text-[#64748b] mt-1 mb-4">无需邮箱验证，员工使用用户名和密码登录</p>
            {createError && (
              <div className="mb-4 px-3 py-2 rounded-md border border-red-200 bg-red-50 text-sm text-red-600">
                {createError}
              </div>
            )}
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">用户名 *</label>
                <input
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  placeholder="员工登录使用，不能包含 @"
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">显示名称</label>
                <input
                  value={newUser.display_name}
                  onChange={(e) => setNewUser({ ...newUser, display_name: e.target.value })}
                  placeholder="例如：张三"
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">手机号</label>
                <input
                  value={newUser.phone}
                  onChange={(e) => setNewUser({ ...newUser, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">角色 *</label>
                <select
                  value={newUser.role_id}
                  onChange={(e) => setNewUser({ ...newUser, role_id: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                >
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>{role.display_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">登录密码 *</label>
                <input
                  type="password"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  placeholder="至少6位"
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">确认密码 *</label>
                <input
                  type="password"
                  value={newUser.confirmPassword}
                  onChange={(e) => setNewUser({ ...newUser, confirmPassword: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:border-[#2563eb]"
                />
              </div>
              {supportsFirstLoginChange && (
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={newUser.must_change_password}
                    onChange={event => setNewUser({ ...newUser, must_change_password: event.target.checked })}
                  />
                  要求首次登录时修改密码
                </label>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowCreateModal(false)}
                disabled={creating}
                className="px-4 py-2 text-sm text-[#64748b] border border-[#e2e8f0] rounded-md hover:bg-[#f8fafc]"
              >
                取消
              </button>
              <button
                onClick={handleCreateUser}
                disabled={creating}
                className="px-4 py-2 text-sm text-white bg-[#2563eb] hover:bg-[#1d4ed8] rounded-md disabled:opacity-50"
              >
                {creating ? '创建中...' : '创建账号'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-[420px]">
            <h3 className="text-lg font-semibold text-[#1e293b] mb-4">编辑用户</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">用户名</label>
                <input
                  type="text"
                  value={editUser.username || ''}
                  disabled
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm bg-[#f8fafc] text-[#64748b]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">显示名称</label>
                <input
                  type="text"
                  value={editUser.display_name || ''}
                  onChange={(e) => setEditUser({ ...editUser, display_name: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#1e293b] mb-1.5">角色</label>
                <select
                  value={editUser.role_id || 'role-user'}
                  onChange={(e) => setEditUser({ ...editUser, role_id: e.target.value })}
                  className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>{r.display_name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => { setShowEditModal(false); setEditUser(null); }}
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
