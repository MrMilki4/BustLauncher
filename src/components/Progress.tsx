import { HTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs: any[]) => twMerge(clsx(inputs));

interface ProgressProps extends HTMLAttributes<HTMLDivElement> {
  value: number;
  max?: number;
  showLabel?: boolean;
  label?: string;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'success' | 'warning' | 'error';
  animated?: boolean;
  striped?: boolean;
}

export function Progress({ className, value, max = 100, showLabel = false, label, size = 'md', variant = 'default', animated = false, striped = false, ...props }: ProgressProps) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
  const sizes = { sm: 'h-1.5', md: 'h-2.5', lg: 'h-4' };
  const variants = { default: 'bg-[#e94560]', success: 'bg-[#4ade80]', warning: 'bg-[#fbbf24]', error: 'bg-[#f87171]' };

  return (
    <div className={cn('w-full', className)} {...props}>
      {(showLabel || label) && <div className='flex items-center justify-between mb-1.5'><span className='text-sm font-medium text-[#a0a0b0]'>{label || 'Progress'}</span>{showLabel && <span className='text-sm font-mono text-white'>{percentage.toFixed(0)}%</span>}</div>}
      <div className={cn('relative overflow-hidden rounded-full bg-[#1a1a2e] border border-[#2a2a4a]', sizes[size])} role='progressbar' aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
        <div className={cn('h-full rounded-full transition-all duration-300 ease-out', variants[variant], animated && 'animate-pulse', striped && 'animate-stripes')} style={{ width: percentage + '%' }} />
      </div>
    </div>
  );
}

export function CircularProgress({ value, max = 100, size = 48, strokeWidth = 4, showLabel = true, variant = 'default', className, label }: { value: number; max?: number; size?: number; strokeWidth?: number; showLabel?: boolean; variant?: 'default' | 'success' | 'warning' | 'error'; className?: string; label?: string }) {
  const percentage = Math.min(Math.max((value / max) * 100, 0), 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percentage / 100) * circumference;
  const variants = { default: 'text-[#e94560]', success: 'text-[#4ade80]', warning: 'text-[#fbbf24]', error: 'text-[#f87171]' };

  return (
    <div className={cn('relative inline-flex items-center justify-center', className)} style={{ width: size, height: size }}>
      <svg className='transform -rotate-90' width={size} height={size}>
        <circle className='text-[#2a2a4a]' strokeWidth={strokeWidth} stroke='currentColor' fill='transparent' r={radius} cx={size / 2} cy={size / 2} />
        <circle className={cn('transition-all duration-500 ease-out', variants[variant])} strokeWidth={strokeWidth} strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap='round' stroke='currentColor' fill='transparent' r={radius} cx={size / 2} cy={size / 2} />
      </svg>
      {(showLabel || label) && <div className='absolute inset-0 flex flex-col items-center justify-center'>{showLabel && <span className='font-mono font-semibold text-white'>{percentage.toFixed(0)}%</span>}{label && <span className='text-xs text-[#6b6b80]'>{label}</span>}</div>}
    </div>
  );
}
