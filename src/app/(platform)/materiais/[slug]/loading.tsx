import { PageContainer, Skeleton } from '@/components/ui';

export default function MaterialDetailLoading() {
  return (
    <PageContainer width="narrow">
      <div className="space-y-4">
        <Skeleton className="h-9 w-36 rounded-xl" />
        <Skeleton className="h-28 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </PageContainer>
  );
}
