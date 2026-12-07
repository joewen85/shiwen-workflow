'use client';

import { useEffect } from 'react';
import { useAuth } from '@/lib/auth-context';

/**
 * 数据初始化组件
 * 在用户登录后自动初始化默认数据
 */
export function DataInitializer() {
  const { session } = useAuth();

  useEffect(() => {
    if (!session?.access_token) return;

    // 初始化默认数据
    const initDefaultData = async () => {
      try {
        // 调用数据初始化 API
        const res = await fetch('/api/init-default-data', {
          headers: { 'x-session': session.access_token },
        });
        
        if (res.ok) {
          const data = await res.json();
          console.log('默认数据初始化完成:', data);
        }
      } catch (error) {
        console.error('初始化默认数据失败:', error);
      }
    };

    // 延迟执行，确保用户已登录
    const timer = setTimeout(initDefaultData, 1000);
    return () => clearTimeout(timer);
  }, [session]);

  return null;
}
