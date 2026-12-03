import { permanentRedirect } from 'next/navigation';

interface LegacyResumosPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LegacyResumosPage({ searchParams }: LegacyResumosPageProps) {
  const resolved = await searchParams;
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(resolved)) {
    if (typeof value === 'string' && value.trim()) {
      params.set(key, value);
    } else if (Array.isArray(value) && value[0]) {
      params.set(key, value[0]);
    }
  }

  const qs = params.toString();
  permanentRedirect(qs ? `/materiais?${qs}` : '/materiais');
}
