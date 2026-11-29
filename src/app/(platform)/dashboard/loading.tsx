import React from 'react';
import { DeferredSkeleton } from '@/components/ui';
import { DashboardSkeleton } from '@/components/dashboard/DashboardSkeleton';

export default function DashboardLoading() {
  return (
    <div data-hippo-startup-pending className="px-4 sm:px-6 py-4 sm:py-6 max-w-7xl mx-auto min-w-0 overflow-x-clip">
      <DeferredSkeleton delayMs={150}>
        <DashboardSkeleton />
      </DeferredSkeleton>
    </div>
  );
}
