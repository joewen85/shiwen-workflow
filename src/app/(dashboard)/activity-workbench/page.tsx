'use client';

import { usePathname } from 'next/navigation';
import { ActivityWorkbenchFrame } from '@/components/activity-workbench-frame';

export default function ActivityWorkbenchPage() {
  const pathname = usePathname();
  const workspace = pathname === '/work-planning' ? 'daily' : 'activity';

  return (
    <ActivityWorkbenchFrame
      workspace={workspace}
      className="-m-6 h-[calc(100vh-64px)]"
    />
  );
}
