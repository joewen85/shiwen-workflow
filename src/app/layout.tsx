import type { Metadata } from 'next';
import './globals.css';
import { SupabaseConfigProvider } from '@/lib/supabase-config-inject';
import { AuthProvider } from '@/lib/auth-context';
import { DevInspector } from '@/components/dev-inspector';

export const metadata: Metadata = {
  title: {
    default: '企业工作流平台',
    template: '%s | 企业工作流平台',
  },
  description: '企业级工作流管理平台 - 高效协作，智能管理',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="antialiased font-sans">
        <DevInspector />
        <SupabaseConfigProvider>
          <AuthProvider>
            {children}
          </AuthProvider>
        </SupabaseConfigProvider>
      </body>
    </html>
  );
}
