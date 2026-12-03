import { PageContainer, Skeleton } from '@/components/ui';

export default function MateriaisLoading() {
  return (
    <PageContainer>
      <div className="space-y-4">
        <Skeleton className="h-9 w-44 rounded-xl" />
        <Skeleton className="h-11 w-full rounded-xl" />
        <div className="space-y-3 pt-1">
          {Array.from({ length: 6 }).map((_, idx) => (
            <Skeleton key={idx} className="h-20 w-full rounded-2xl" />
          ))}
        </div>
      </div>
    </PageContainer>
  );
}
