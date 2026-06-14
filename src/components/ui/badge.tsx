import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Swiss International badge system — rectangular, uppercase, functional
const badgeVariants = cva(
  'inline-flex items-center gap-1 border-2 px-2 py-1 text-[10px] font-bold leading-none uppercase tracking-widest transition-all duration-150',
  {
    variants: {
      variant: {
        default: 'border-[#CBD5E1] bg-[#F1F5F9] text-[#1E293B]',
        outline: 'border-[#CBD5E1] bg-white text-[#1E293B]',
        solid: 'border-[#1E293B] bg-[#1E293B] text-white',
        muted: 'border-transparent bg-[#F1F5F9] text-[#64748B]',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
