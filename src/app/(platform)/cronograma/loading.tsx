import React from 'react';
import { DeferredSkeleton } from '@/components/ui';
import { CronogramaSkeleton } from '@/components/layout/PlatformTabSkeletons';

export default function CronogramaLoading() {
  return (
    <div className="px-4 sm:px-6 py-4 sm:py-5 max-w-[1600px] mx-auto">
      <DeferredSkeleton delayMs={150}>
        <CronogramaSkeleton />
      </DeferredSkeleton>
    </div>
  );
}
