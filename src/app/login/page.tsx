'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { useSupabaseConfig } from '@/lib/supabase-config-inject';
import { usernameToInternalEmail } from '@/lib/internal-account';
import { FirstPasswordForm } from './first-password-form';

export default function LoginPage() {
  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [passwordChanged, setPasswordChanged] = useState(false);
  const { signIn, signOut, session, isAuthenticated, isLoading: authLoading } = useAuth();
  const mustChangePassword = session?.user.app_metadata?.must_change_password === true;
  const { config, isLoading: configLoading } = useSupabaseConfig();
  const router = useRouter();

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('password_changed') === '1') {
      setPasswordChanged(true);
      url.searchParams.delete('password_changed');
      window.history.replaceState(window.history.state, '', url);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated && !mustChangePassword) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, authLoading, mustChangePassword, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPasswordChanged(false);
    setLoading(true);

    const identifier = loginName.trim();
    const login = identifier.includes('@') || (config && 'provider' in config)
      ? identifier : usernameToInternalEmail(identifier);
    const result = await signIn(login, password);
    if (result.error) {
      if (result.error.includes('Invalid login credentials')) {
        setError('用户名或密码错误');
      } else {
        setError(result.error);
      }
    } else {
      setPassword('');
    }
    setLoading(false);
  };

  if (authLoading || configLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
        <div className="animate-pulse text-[#64748b]">加载中...</div>
      </div>
    );
  }

  if (session && mustChangePassword) {
    return <FirstPasswordForm token={session.access_token} onSignOut={signOut} />;
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] px-4">
      <div className="w-full max-w-[400px]">
        {/* Logo & App Name */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-[#1e3a5f] rounded-2xl flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-[#1e293b]">企业工作流平台</h1>
          <p className="text-[#64748b] mt-1 text-sm">高效协作，智能管理</p>
        </div>

        {/* Login Form */}
        <div className="bg-white rounded-lg shadow-sm border border-[#e2e8f0] p-8">
          <h2 className="text-lg font-semibold text-[#1e293b] mb-6">登录</h2>
          
          {passwordChanged && <p role="status" className="mb-4 text-sm text-green-700">密码已修改，请使用新密码登录。</p>}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-600">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#1e293b] mb-1.5">用户名</label>
              <input
                type="text"
                value={loginName}
                onChange={(e) => setLoginName(e.target.value)}
                placeholder="请输入用户名"
                required
                className="w-full bg-white px-3 py-2.5 border border-[#e2e8f0] rounded-md text-sm text-[#111827] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] transition-colors"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#1e293b] mb-1.5">密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入密码"
                  required
                  className="w-full bg-white px-3 py-2.5 border border-[#e2e8f0] rounded-md text-sm text-[#111827] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#2563eb]/20 focus:border-[#2563eb] transition-colors pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748b] hover:text-[#1e293b]"
                >
                  {showPassword ? (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878L21 21" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#2563eb] hover:bg-[#1d4ed8] text-white rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? '登录中...' : '登录'}
            </button>
          </form>

          <div className="mt-4 text-center text-sm text-[#64748b]">
            新账号请联系超级管理员创建
          </div>
        </div>
      </div>
    </div>
  );
}
