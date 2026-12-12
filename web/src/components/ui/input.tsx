import * as React from 'react';
import { cn } from '@/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input type={type} data-slot="input" className={cn(
      'placeholder:text-muted-foreground border-input h-9 w-full min-w-0 rounded-md border bg-background/60 px-3 py-1 text-sm outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-ring/40 focus-visible:ring-[3px]',
      className)} {...props} />
  );
}

export { Input };
