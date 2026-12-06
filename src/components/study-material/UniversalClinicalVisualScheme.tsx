'use client';

import React, { useMemo } from 'react';
import { validateClinicalSchemeWidget } from '@/utils/materialWidgetSchemas';
import { MaterialClinicalSchemeWidget } from '@/components/materials/widgets/MaterialClinicalSchemeWidget';

export interface VisualSchemeData {
  type?: string;
  title?: string;
  subtitle?: string;
  badge?: string;
  [key: string]: unknown;
}

export interface VisualSchemeProps {
  type: 'bipolar' | 'pipeline' | 'scenarios' | 'matrix-4q' | 'timeline' | 'step-up' | string;
  title?: string;
  subtitle?: string;
  badge?: string;
  data: VisualSchemeData;
}

/**
 * Fachada fina retrocompatível para o leitor legado (`StudyMaterialReader.tsx`).
 * Toda a renderização e validação canônica vivem em `MaterialClinicalSchemeWidget` + `materialWidgetSchemas.ts`.
 */
export const UniversalClinicalVisualScheme: React.FC<VisualSchemeProps> = React.memo(
  function UniversalClinicalVisualScheme({ type, title, subtitle, badge, data }) {
    const validated = useMemo(() => {
      const merged = {
        ...(data || {}),
        type: type || data?.type || 'bipolar',
        ...(title ? { title } : {}),
        ...(subtitle ? { subtitle } : {}),
        ...(badge ? { badge } : {})
      };
      return validateClinicalSchemeWidget(JSON.stringify(merged));
    }, [type, title, subtitle, badge, data]);

    if (!validated.ok) return null;
    return <MaterialClinicalSchemeWidget data={validated.data} />;
  }
);
