import { forwardRef, HTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs: any[]) => twMerge(clsx(inputs));

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'error' | 'info' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  dot?: boolean;
}

export const Badge = forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant = 'default', size = 'md', dot, children, ...props }, ref) => {
    const variants = {
      default: 'bg-[#e94560]/20 text-[#e94560] border-[#e94560]/30',
      success: 'bg-[#4ade80]/20 text-[#4ade80] border-[#4ade80]/30',
      warning: 'bg-[#fbbf24]/20 text-[#fbbf24] border-[#fbbf24]/30',
      error: 'bg-[#f87171]/20 text-[#f87171] border-[#f87171]/30',
      info: 'bg-[#3b82f6]/20 text-[#3b82f6] border-[#3b82f6]/30',
      outline: 'bg-transparent text-[#a0a0b0] border-[#2a2a4a]',
    };

    const sizes = {
      sm: 'px-2 py-0.5 text-xs',
      md: 'px-2.5 py-1 text-sm',
      lg: 'px-3 py-1.5 text-base',
    };

    return (
      <span ref={ref} className={cn('inline-flex items-center gap-1.5 font-medium rounded-full border', variants[variant], sizes[size], className)} {...props}>
        {dot && <span className={cn('w-1.5 h-1.5 rounded-full', variant === 'default' && 'bg-[#e94560]', variant === 'success' && 'bg-[#4ade80]', variant === 'warning' && 'bg-[#fbbf24]', variant === 'error' && 'bg-[#f87171]', variant === 'info' && 'bg-[#3b82f6]', variant === 'outline' && 'bg-[#a0a0b0]')} />}
        {children}
      </span>
    );
  }
);

Badge.displayName = 'Badge';
