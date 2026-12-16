import * as React from 'react';
import { cn } from '@/lib/utils';

function Card({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card" className={cn('panel text-card-foreground flex min-w-0 flex-col', className)} {...props} />;
}
function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-header" className={cn('flex flex-wrap items-start justify-between gap-3 px-3.5 pt-3.5 sm:px-4', className)} {...props} />;
}
function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-title" className={cn('flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[17px] leading-tight font-semibold tracking-tight sm:flex-nowrap [&>svg]:shrink-0', className)} {...props} />;
}
function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-description" className={cn('text-muted-foreground text-[12.5px] mt-1', className)} {...props} />;
}
function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return <div data-slot="card-content" className={cn('px-3.5 pb-3.5 sm:px-4 sm:pb-4', className)} {...props} />;
}

export { Card, CardHeader, CardTitle, CardDescription, CardContent };
