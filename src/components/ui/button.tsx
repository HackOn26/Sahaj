import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-bold uppercase tracking-widest transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40 border-2',
  {
    variants: {
      variant: {
        default: 'bg-[#2563EB] text-white border-[#2563EB] hover:bg-[#1D4ED8] hover:border-[#1D4ED8]',
        outline: 'border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB]',
        secondary: 'bg-[#F1F5F9] text-[#1E293B] border-transparent hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB]',
        ghost: 'border-transparent hover:bg-[#F1F5F9] hover:text-[#1E293B]',
        link: 'border-transparent text-[#1E293B] underline-offset-4 hover:underline hover:text-[#2563EB]',
        destructive: 'bg-[#DC2626] text-white border-[#DC2626] hover:bg-[#B91C1C] hover:border-[#B91C1C]',
      },
      size: {
        default: 'h-11 px-6 py-3',
        sm: 'h-9 px-4 text-[10px]',
        lg: 'h-14 px-8 text-sm',
        icon: 'h-11 w-11',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

export { Button, buttonVariants };
