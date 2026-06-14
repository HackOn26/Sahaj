import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-bold uppercase tracking-widest transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40 border-2',
  {
    variants: {
      variant: {
        default: 'bg-black text-white border-black hover:bg-[#FF3000] hover:border-[#FF3000]',
        outline: 'border-black bg-white text-black hover:bg-black hover:text-white',
        secondary: 'bg-[#F2F2F2] text-black border-transparent hover:bg-black hover:text-white hover:border-black',
        ghost: 'border-transparent hover:bg-[#F2F2F2] hover:text-black',
        link: 'border-transparent text-black underline-offset-4 hover:underline hover:text-[#FF3000]',
        destructive: 'bg-[#FF3000] text-white border-[#FF3000] hover:bg-[#E02A00] hover:border-[#E02A00]',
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
