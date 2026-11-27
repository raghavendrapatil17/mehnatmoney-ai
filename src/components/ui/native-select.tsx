import * as React from 'react';
import { cn } from '@/lib/utils';

/** A styled native select: the phone's own picker is the easiest control for low-literacy users. */
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return <select data-slot="native-select" className={cn(
    'min-h-12 w-full rounded-lg border-2 border-input bg-background px-3 py-2 text-lg focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
    className)} {...props} />;
}

export { NativeSelect };
