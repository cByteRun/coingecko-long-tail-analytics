import * as React from 'react';
import { Popover, Tooltip as TooltipPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

function TooltipProvider({ delayDuration = 100, ...props }: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delayDuration={delayDuration} {...props} />;
}
function Tooltip(props: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}
function TooltipTrigger(props: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}
function TooltipContent({ className, sideOffset = 4, children, ...props }: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content data-slot="tooltip-content" sideOffset={sideOffset}
        className={cn('bg-popover text-popover-foreground border animate-in fade-in-0 zoom-in-95 z-50 w-fit max-w-xs rounded-md px-3 py-1.5 text-xs text-balance shadow-lg', className)} {...props}>
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

const tapQuery = '(pointer: coarse), (width < 48rem)';

function subscribeToTapMode(callback: () => void) {
  const query = window.matchMedia(tapQuery);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

function Hint({ trigger, children }: { trigger: React.ReactElement; children: React.ReactNode }) {
  const tapMode = React.useSyncExternalStore(subscribeToTapMode, () => window.matchMedia(tapQuery).matches, () => false);

  if (!tapMode) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>{trigger}</TooltipTrigger>
        <TooltipContent className="max-w-sm">{children}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <Popover.Root>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label="Explanation" data-slot="hint-content" sideOffset={6} collisionPadding={12}
          className="bg-popover text-popover-foreground border z-[60] w-max max-w-[min(24rem,var(--radix-popover-content-available-width))] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto overscroll-contain whitespace-normal wrap-anywhere rounded-md px-3 py-2 text-sm font-normal leading-relaxed shadow-lg">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export { Hint, Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
