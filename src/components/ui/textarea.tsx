import * as React from 'react';
import { cn } from '@/lib/utils';

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        'flex min-h-[80px] w-full border-2 border-[#CBD5E1] bg-white px-4 py-3 text-[15px] transition-all duration-150 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:border-[#2563EB] focus-visible:shadow-[inset_0_-4px_0_#2563EB] disabled:cursor-not-allowed disabled:opacity-40 disabled:bg-[#F1F5F9]',
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = 'Textarea';

export { Textarea };
