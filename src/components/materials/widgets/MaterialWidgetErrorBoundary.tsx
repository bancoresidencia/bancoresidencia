'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface MaterialWidgetErrorBoundaryProps {
  widgetLang: string;
  canInspectErrors?: boolean;
  children: React.ReactNode;
}

interface MaterialWidgetErrorBoundaryState {
  hasError: boolean;
}

export class MaterialWidgetErrorBoundary extends React.Component<
  MaterialWidgetErrorBoundaryProps,
  MaterialWidgetErrorBoundaryState
> {
  state: MaterialWidgetErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): MaterialWidgetErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Isolado para não derrubar o leitor; sem log de PII
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    if (!this.props.canInspectErrors) return null;

    return (
      <div
        data-no-ink="true"
        data-no-highlight="true"
        className="my-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" />
        <span>Erro inesperado ao renderizar widget ({this.props.widgetLang}).</span>
      </div>
    );
  }
}
