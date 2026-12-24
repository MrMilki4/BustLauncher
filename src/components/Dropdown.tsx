import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search } from 'lucide-react';
import { ReactNode } from 'react';
import { cn } from '../utils/cn';

export interface DropdownOption {
  value: string;
  label: string;
  icon?: ReactNode;
  description?: string;
  disabled?: boolean;
}

interface DropdownProps {
  options: DropdownOption[];
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  searchable?: boolean;
  maxHeight?: number;
}

export function Dropdown({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  disabled,
  className,
  searchable = false,
  maxHeight = 300,
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [rect, setRect] = useState<{ top: number; left: number; width: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value);
  const filtered = query
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          o.value.toLowerCase().includes(query.toLowerCase())
      )
    : options;

  const openMenu = () => {
    const r = triggerRef.current?.getBoundingClientRect();
    if (!r) return;
    const estimated = Math.min(maxHeight, filtered.length * 46 + (searchable ? 54 : 8));
    const spaceBelow = window.innerHeight - r.bottom - 12;
    const top = spaceBelow >= estimated || spaceBelow >= r.top ? r.bottom + 6 : Math.max(8, r.top - estimated - 6);
    setRect({ top, left: r.left, width: r.width });
    setQuery('');
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    const onScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setIsOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => (isOpen ? setIsOpen(false) : openMenu())}
        className={cn(
          'w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 text-left',
          'bg-[#1a1a2e] border border-[#2a2a4a] text-white',
          'hover:border-[#3a3a5a] hover:bg-[#16213e]',
          'focus:outline-none focus:ring-2 focus:ring-[#e94560]/40 focus:border-[#e94560]',
          disabled && 'opacity-50 cursor-not-allowed',
          className
        )}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        {selected?.icon && <span className="shrink-0 flex items-center">{selected.icon}</span>}
        <span className={cn('flex-1 truncate', !selected && 'text-[#6b6b80]')}>
          {selected?.label || value || placeholder}
        </span>
        <ChevronDown className={cn('w-4 h-4 text-[#a0a0b0] shrink-0 transition-transform', isOpen && 'rotate-180')} />
      </button>

      {isOpen &&
        rect &&
        createPortal(
          <div
            ref={menuRef}
            style={{ position: 'fixed', top: rect.top, left: rect.left, width: rect.width, maxHeight, zIndex: 90 }}
            className="animate-in flex flex-col overflow-hidden rounded-xl border border-[#2a2a4a] bg-[#16213e]/95 backdrop-blur-xl shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
            role="listbox"
          >
            {searchable && (
              <div className="p-2 border-b border-[#2a2a4a] relative shrink-0">
                <Search className="w-4 h-4 text-[#6b6b80] absolute left-5 top-1/2 -translate-y-1/2" />
                <input
                  autoFocus
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search…"
                  className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#1a1a2e] border border-[#2a2a4a] text-sm text-white placeholder-[#6b6b80] focus:outline-none focus:border-[#e94560]"
                />
              </div>
            )}
            <div className="overflow-y-auto py-1">
              {filtered.length === 0 && (
                <div className="px-4 py-5 text-center text-sm text-[#6b6b80]">No options found</div>
              )}
              {filtered.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="option"
                  aria-selected={option.value === value}
                  disabled={option.disabled}
                  onClick={() => {
                    onChange?.(option.value);
                    setIsOpen(false);
                  }}
                  className={cn(
                    'w-full flex items-center gap-3 px-3 py-2.5 text-left text-sm transition-colors',
                    'hover:bg-white/5',
                    option.value === value ? 'text-[#e94560]' : 'text-white',
                    option.disabled && 'opacity-40 cursor-not-allowed'
                  )}
                >
                  {option.icon && <span className="shrink-0 flex items-center">{option.icon}</span>}
                  <span className="flex-1 min-w-0">
                    <span className="block truncate font-medium">{option.label}</span>
                    {option.description && (
                      <span className="block text-xs text-[#6b6b80] truncate">{option.description}</span>
                    )}
                  </span>
                  {option.value === value && <Check className="w-4 h-4 shrink-0" />}
                </button>
              ))}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}