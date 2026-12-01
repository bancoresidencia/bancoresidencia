import React from 'react';
import { cn } from './cn';

export type PageContainerWidth = 'default' | 'wide' | 'narrow';

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: PageContainerWidth;
}

const widthStyles: Record<PageContainerWidth, string> = {
  default: 'max-w-7xl px-3 sm:px-6 py-3.5 sm:py-6 space-y-4 sm:space-y-5',
  wide: 'max-w-[1600px] px-3 sm:px-6 py-3.5 sm:py-5 space-y-3.5 sm:space-y-4',
  narrow: 'max-w-4xl px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5'
};

export const PageContainer: React.FC<PageContainerProps> = ({
  width = 'default',
  className,
  children,
  ...props
}) => {
  return (
    <div className={cn('w-full min-w-0 max-w-full mx-auto', widthStyles[width], className)} {...props}>
      {children}
    </div>
  );
};
