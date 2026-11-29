import type { Metadata } from 'next';
import { DesignSystemStudio } from '@/components/design-system/DesignSystemStudio';

export const metadata: Metadata = {
  title: 'Design System Studio | Hippocampus',
  description: 'Ambiente local ao vivo para inspeção e evolução dos tokens (tokens.css) e dos 22 primitivos em src/components/ui/.'
};

export default function DesignSystemPage() {
  return <DesignSystemStudio />;
}
