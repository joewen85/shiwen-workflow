'use client';

import { useState, useEffect, useCallback } from 'react';
import { getSupabaseBrowserClientWithRetry } from '@/lib/supabase-browser';

interface DashboardData {
  total_users: number;
  active_users: number;
  total_roles: number;
  total_permissions: number;
  recent_users: Array<{
    id: string;
    username: string | null;
    display_name: string | null;
    is_active: boolean;
    created_at: string;
    roles: { display_name: string } | null;
  }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    try {
      const supabase = await getSupabaseBrowserClientWithRetry();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      const res = await fetch('/api/dashboard', {
        headers: { 'x-session': session.access_token },
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-pulse text-[#64748b]">加载中...</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="text-[#64748b] mb-2">暂无数据</div>
          <button
            onClick={fetchData}
            className="px-4 py-2 bg-[#2563eb] text-white rounded-md text-sm hover:bg-[#1d4ed8] transition-colors"
          >
            重新加载
          </button>
        </div>
      </div>
    );
  }

  const stats = [
    { label: '总用户数', value: data?.total_users || 0, color: 'bg-[#2563eb]', icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" />
      </svg>
    )},
    { label: '活跃用户', value: data?.active_users || 0, color: 'bg-[#10b981]', icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    )},
    { label: '角色数量', value: data?.total_roles || 0, color: 'bg-[#8b5cf6]', icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
      </svg>
    )},
    { label: '权限数量', value: data?.total_permissions || 0, color: 'bg-[#f59e0b]', icon: (
      <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
      </svg>
    )},
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-[#1e293b]">系统概览</h1>
        <p className="text-sm text-[#64748b] mt-1">欢迎使用企业工作流管理平台</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-lg border border-[#e2e8f0] p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-[#64748b]">{stat.label}</p>
                <p className="text-2xl font-bold text-[#1e293b] mt-1">{stat.value}</p>
              </div>
              <div className={`w-12 h-12 ${stat.color} rounded-lg flex items-center justify-center text-white`}>
                {stat.icon}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Recent Users */}
      <div className="bg-white rounded-lg border border-[#e2e8f0] shadow-sm">
        <div className="px-6 py-4 border-b border-[#e2e8f0]">
          <h2 className="text-base font-semibold text-[#1e293b]">最近注册用户</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-[#e2e8f0]">
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">用户</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">角色</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">状态</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-[#64748b] uppercase tracking-wider">注册时间</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {(data?.recent_users || []).map((u) => (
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
                  <td className="px-6 py-3 text-sm text-[#64748b]">
                    {u.roles?.display_name || '普通用户'}
                  </td>
                  <td className="px-6 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                      u.is_active ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                    }`}>
                      {u.is_active ? '启用' : '禁用'}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-sm text-[#64748b]">
                    {new Date(u.created_at).toLocaleDateString('zh-CN')}
                  </td>
                </tr>
              ))}
              {(!data?.recent_users || data.recent_users.length === 0) && (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-sm text-[#64748b]">
                    暂无用户数据
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
