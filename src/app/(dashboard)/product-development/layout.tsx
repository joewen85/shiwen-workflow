'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/lib/auth-context';

export default function ProductDevelopmentLayout({ children }: { children: ReactNode }) {
  const { profile } = useAuth();

  if (!profile?.is_active || !profile.permissions.includes('workflow:access')) {
    return <p role="alert" className="p-6 text-slate-300">当前账号无权访问产品研发系统。</p>;
  }

  return children;
}
