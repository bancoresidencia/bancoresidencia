import type { Metadata } from 'next';
import { PageContainer } from '@/components/ui';
import { MaterialsCatalogView } from '@/components/materials/MaterialsCatalogView';
import { getMaterialsCatalog } from '@/services/materialsCatalogService';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Materiais | Hippocampus',
  description: 'Materiais teóricos organizados por especialidade, tema e foco.'
};

interface MateriaisPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function readSingleParam(value: string | string[] | undefined): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value) && value[0]) return value[0].trim() || undefined;
  return undefined;
}

export default async function MateriaisPage({ searchParams }: MateriaisPageProps) {
  const [catalog, resolvedParams] = await Promise.all([
    getMaterialsCatalog(),
    searchParams
  ]);

  return (
    <PageContainer>
      <MaterialsCatalogView
        catalog={catalog}
        initialSpecialty={readSingleParam(resolvedParams.especialidade)}
        initialTema={readSingleParam(resolvedParams.tema)}
        initialFoco={readSingleParam(resolvedParams.foco)}
        initialQuery={readSingleParam(resolvedParams.q)}
      />
    </PageContainer>
  );
}
