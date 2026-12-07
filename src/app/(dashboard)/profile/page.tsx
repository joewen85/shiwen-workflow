'use client';

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';

export default function ProfilePage() {
  const { user, profile, refreshProfile } = useAuth();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) {
      setUsername(profile.username || '');
      setDisplayName(profile.display_name || '');
      setPhone(profile.phone || '');
    }
  }, [profile]);

  const handleSaveInfo = useCallback(async () => {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ username, display_name: displayName, phone }),
      });

      if (res.ok) {
        setMessage('个人信息更新成功');
        await refreshProfile();
      } else {
        const data = await res.json();
        setError(data.error || '更新失败');
      }
    } catch (err) {
      setError('更新失败');
      console.error(err);
    } finally {
      setSaving(false);
    }
  }, [username, displayName, phone, refreshProfile]);

  const handleChangePassword = useCallback(async () => {
    if (newPassword !== confirmPassword) {
      setError('两次输入的密码不一致');
      return;
    }
    if (newPassword.length < 6) {
      setError('密码长度至少6位');
      return;
    }

    setSaving(true);
    setMessage('');
    setError('');
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-session': session.access_token,
        },
        body: JSON.stringify({ password: newPassword }),
      });

      if (res.ok) {
        setMessage('密码修改成功');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        const data = await res.json();
        setError(data.error || '密码修改失败');
      }
    } catch (err) {
      setError('密码修改失败');
      console.error(err);
    } finally {
      setSaving(false);
    }
  }, [newPassword, confirmPassword, refreshProfile]);

  return (
    <div className="max-w-2xl">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-[#1e293b]">个人中心</h1>
        <p className="text-sm text-[#64748b] mt-1">管理您的账户信息</p>
      </div>

      {message && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-md text-sm text-green-700">
          {message}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
          {error}
        </div>
      )}

      {/* Account Info */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-sm p-6 mb-6">
        <h2 className="text-base font-semibold text-[#1e293b] mb-4">基本信息</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">邮箱</label>
            <input
              type="email"
              value={user?.email || ''}
              disabled
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm bg-[#f8fafc] text-[#64748b]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">用户名</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">显示名称</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">手机号</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="请输入手机号"
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">角色</label>
            <input
              type="text"
              value={profile?.role_display_name || '普通用户'}
              disabled
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm bg-[#f8fafc] text-[#64748b]"
            />
          </div>
          <button
            onClick={handleSaveInfo}
            disabled={saving}
            className="px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm rounded-md transition-colors disabled:opacity-50"
          >
            {saving ? '保存中...' : '保存信息'}
          </button>
        </div>
      </div>

      {/* Change Password */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-sm p-6">
        <h2 className="text-base font-semibold text-[#1e293b] mb-4">修改密码</h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">新密码</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="请输入新密码（至少6位）"
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#1e293b] mb-1.5">确认新密码</label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="请再次输入新密码"
              className="w-full px-3 py-2 border border-[#e2e8f0] rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb]"
            />
          </div>
          <button
            onClick={handleChangePassword}
            disabled={saving || !newPassword || !confirmPassword}
            className="px-4 py-2 bg-[#2563eb] hover:bg-[#1d4ed8] text-white text-sm rounded-md transition-colors disabled:opacity-50"
          >
            {saving ? '修改中...' : '修改密码'}
          </button>
        </div>
      </div>
    </div>
  );
}
