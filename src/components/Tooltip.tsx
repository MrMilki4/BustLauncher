import { ReactNode, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../utils/cn';

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  position?: 'top' | 'bottom' | 'left' | 'right';
  delay?: number;
  className?: string;
}

export function Tooltip({ content, children, position = 'top', delay = 250, className }: TooltipProps) {
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const show = () => {
    timerRef.current = setTimeout(() => {
      const r = wrapRef.current?.getBoundingClientRect();
      if (!r) return;
      const map = {
        top: { x: r.left + r.width / 2, y: r.top - 8 },
        bottom: { x: r.left + r.width / 2, y: r.bottom + 8 },
        left: { x: r.left - 8, y: r.top + r.height / 2 },
        right: { x: r.right + 8, y: r.top + r.height / 2 },
      };
      setCoords(map[position]);
    }, delay);
  };

  const hide = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setCoords(null);
  };

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  const transforms = {
    top: 'translate(-50%, -100%)',
    bottom: 'translate(-50%, 0)',
    left: 'translate(-100%, -50%)',
    right: 'translate(0, -50%)',
  };

  return (
    <>
      <span ref={wrapRef} className="inline-flex" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>
        {children}
      </span>
      {coords &&
        createPortal(
          <div
            style={{ position: 'fixed', left: coords.x, top: coords.y, transform: transforms[position], zIndex: 95 }}
            className={cn(
              'animate-fade-in pointer-events-none px-2.5 py-1.5 rounded-lg text-xs font-medium text-white whitespace-nowrap',
              'bg-[#0f3460] border border-[#2a2a4a] shadow-[0_4px_20px_rgba(0,0,0,0.4)]',
              className
            )}
            role="tooltip"
          >
            {content}
          </div>,
          document.body
        )}
    </>
  );
}