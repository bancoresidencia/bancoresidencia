import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { MaterialReaderShell } from '@/components/materials/MaterialReaderShell';
import { getMaterialDetailBySlug } from '@/services/materialsCatalogService';

export const dynamic = 'force-dynamic';

interface MaterialSlugPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: MaterialSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getMaterialDetailBySlug(decodeURIComponent(slug));
  if (!detail) {
    return { title: 'Material não encontrado | Hippocampus' };
  }
  return {
    title: `${detail.focus.title} | Materiais | Hippocampus`,
    description: `${detail.focus.especialidade} — ${detail.focus.tema} — ${detail.focus.foco}`
  };
}

export default async function MaterialDetailPage({ params }: MaterialSlugPageProps) {
  const { slug } = await params;
  const detail = await getMaterialDetailBySlug(decodeURIComponent(slug));

  if (!detail) {
    notFound();
  }

  return (
    <div className="w-full min-w-0 max-w-full px-3 sm:px-6 pb-10">
      <MaterialReaderShell detail={detail} />
    </div>
  );
}
