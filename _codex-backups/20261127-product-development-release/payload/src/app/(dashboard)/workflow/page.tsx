'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ActivityWorkbenchFrame } from '@/components/activity-workbench-frame';
import { WorkflowTaskPage } from './workflow-registration';

export default function WorkflowPage() {
  return (
    <Suspense fallback={<WorkflowTaskPage />}>
      <WorkflowPageContent />
    </Suspense>
  );
}

function WorkflowPageContent() {
  const searchParams = useSearchParams();
  if (searchParams.get('view') === 'fixed') {
    const requestedView = searchParams.get('fixedFlowView');
    const fixedFlowView = requestedView === 'templates' ? 'templates' : 'flows';
    return (
      <ActivityWorkbenchFrame
        workspace="daily"
        fixedFlowView={fixedFlowView}
        enableFixedFlow
        className="-m-6 h-[calc(100vh-64px)]"
      />
    );
  }
  return <WorkflowTaskPage />;
}
