import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Styled native select — keeps the dependency surface minimal (no Radix) while
// matching the shadcn look. Chevron via lucide.
const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          'h-11 w-full appearance-none border-2 border-[#CBD5E1] bg-white px-4 pr-10 text-[15px] transition-all duration-150 focus-visible:outline-none focus-visible:border-[#2563EB] focus-visible:shadow-[inset_0_-4px_0_#2563EB] disabled:cursor-not-allowed disabled:opacity-40 disabled:bg-[#F1F5F9]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
    </div>
  ),
);
Select.displayName = 'Select';

export { Select };
