import { createContext, useContext, useState, ReactNode, useEffect, useRef } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

const cn = (...inputs: any[]) => twMerge(clsx(inputs));

interface TabsContextType {
  value: string;
  onChange: (value: string) => void;
  variant: 'line' | 'pills' | 'underline';
}

const TabsContext = createContext<TabsContextType | null>(null);

function useTabsContext() {
  const context = useContext(TabsContext);
  if (!context) throw new Error('Tabs components must be used within Tabs');
  return context;
}

export function Tabs({ defaultValue, onChange, children, className, variant = 'line' }: { defaultValue: string; onChange?: (value: string) => void; children: ReactNode; className?: string; variant?: 'line' | 'pills' | 'underline' }) {
  const [value, setValue] = useState(defaultValue);
  const handleChange = (newValue: string) => { setValue(newValue); onChange?.(newValue); };
  return <TabsContext.Provider value={{ value, onChange: handleChange, variant }}><div className={cn('space-y-4', className)}>{children}</div></TabsContext.Provider>;
}

export function TabsList({ children, className, ...props }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useTabsContext();
  const variants = { line: 'flex gap-1 bg-[#0f3460]/50 rounded-lg p-1', pills: 'flex gap-2', underline: 'flex gap-6 border-b border-[#2a2a4a]' };
  return <div role='tablist' className={cn(variants[variant], className)} {...props}>{children}</div>;
}

interface TabTriggerProps { value: string; children: ReactNode; className?: string; disabled?: boolean; }

export function TabTrigger({ value, children, className, disabled }: TabTriggerProps) {
  const { value: currentValue, onChange, variant } = useTabsContext();
  const isActive = currentValue === value;
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (isActive && ref.current) ref.current.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }, [isActive]);
  const variants = {
    line: `px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 ${isActive ? 'bg-[#1a1a2e] text-white shadow-sm' : 'text-[#a0a0b0] hover:text-white hover:bg-white/5'}`,
    pills: `px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${isActive ? 'bg-[#e94560] text-white shadow-[0_0_20px_rgba(233,69,96,0.3)]' : 'text-[#a0a0b0] hover:text-white hover:bg-white/5'}`,
    underline: `pb-3 pt-1 text-sm font-medium transition-all duration-200 border-b-2 -mb-px ${isActive ? 'border-[#e94560] text-white' : 'border-transparent text-[#a0a0b0] hover:text-white hover:border-[#3a3a5a]'}`,
  };
  return <button ref={ref} role='tab' aria-selected={isActive} aria-controls={`tabpanel-${value}`} id={`tab-${value}`} onClick={() => !disabled && onChange(value)} disabled={disabled} className={cn(variants[variant], 'whitespace-nowrap', disabled && 'opacity-50 cursor-not-allowed', className)}>{children}</button>;
}

interface TabContentProps { value: string; children: ReactNode; className?: string; }

export function TabContent({ value, children, className }: TabContentProps) {
  const { value: currentValue } = useTabsContext();
  if (currentValue !== value) return null;
  return <div role='tabpanel' id={`tabpanel-${value}`} aria-labelledby={`tab-${value}`} className={cn('animate-in fade-in duration-200', className)}>{children}</div>;
}
