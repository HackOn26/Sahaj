import * as React from 'react';
import { cn } from '@/lib/utils';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[80px] w-full border-2 border-black bg-white px-4 py-3 text-[15px] transition-all duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-[#FF3000] focus-visible:shadow-[inset_0_-4px_0_#FF3000] disabled:cursor-not-allowed disabled:opacity-40 disabled:bg-[#F2F2F2]',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export { Textarea };
