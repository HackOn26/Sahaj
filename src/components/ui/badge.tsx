import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Swiss International badge system — rectangular, uppercase, functional
const badgeVariants = cva(
  'inline-flex items-center gap-1 border-2 px-2 py-1 text-[10px] font-bold leading-none uppercase tracking-widest transition-all duration-150',
  {
    variants: {
      variant: {
        default: 'border-[#CCCCCC] bg-[#F2F2F2] text-black',
        outline: 'border-black bg-white text-black',
        solid: 'border-black bg-black text-white',
        muted: 'border-transparent bg-[#F2F2F2] text-[#7A7A7A]',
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
