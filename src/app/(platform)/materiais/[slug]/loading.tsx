import { Skeleton } from '@/components/ui';

export default function MaterialDetailLoading() {
  return (
    <div className="w-full min-w-0 max-w-full px-3 sm:px-6 pb-10">
      <div className="max-w-7xl mx-auto py-2.5 border-b border-zinc-200/80 dark:border-zinc-800/80 flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-36 rounded-xl" />
        <Skeleton className="h-8 w-44 rounded-xl" />
        <Skeleton className="h-8 w-32 rounded-xl" />
      </div>
      <div className="max-w-7xl mx-auto pt-5 sm:pt-6">
        <div className="w-full max-w-5xl mx-auto space-y-6">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-[420px] w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
