import { useRef, useEffect, useState } from 'react';
import { Terminal, Trash2, Copy, ArrowDownToLine } from 'lucide-react';
import { cn } from '../utils/cn';
import { useI18n } from '../i18n';

interface ConsoleProps {
  lines: string[];
  onClear: () => void;
  className?: string;
}

export function Console({ lines, onClear, className }: ConsoleProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const { t } = useI18n();

  useEffect(() => {
    if (autoScroll && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines, autoScroll]);

  const copyLog = async () => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // clipboard unavailable
    }
  };

  return (
    <div className={cn('rounded-xl border border-[#2a2a4a] bg-[#0d0d1a] overflow-hidden', className)}>
      <div className="flex items-center justify-between px-3 py-2 border-b border-[#2a2a4a] bg-[#16213e]/60">
        <span className="flex items-center gap-2 text-xs font-medium text-[#a0a0b0]">
          <Terminal className="w-3.5 h-3.5" />
          {t('play.console')}
          <span className="text-[#6b6b80]">· {lines.length}</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={cn(
              'p-1.5 rounded-md transition-colors',
              autoScroll ? 'text-[#e94560] bg-[#e94560]/10' : 'text-[#6b6b80] hover:text-white hover:bg-white/5'
            )}
            title="Auto-scroll"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={copyLog}
            className="p-1.5 rounded-md text-[#6b6b80] hover:text-white hover:bg-white/5 transition-colors"
            title={t('play.copyLog')}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClear}
            className="p-1.5 rounded-md text-[#6b6b80] hover:text-white hover:bg-white/5 transition-colors"
            title={t('play.clearConsole')}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div ref={scrollRef} className="console-panel h-56 overflow-y-auto px-3 py-2 text-[#a0a0b0]">
        {lines.length === 0 ? (
          <span className="text-[#6b6b80]">—</span>
        ) : (
          lines.map((line, i) => (
            <div
              key={i}
              className={cn(
                'whitespace-pre-wrap break-all',
                /error|exception|fatal|failed/i.test(line) && 'text-[#f87171]',
                /warn/i.test(line) && 'text-[#fbbf24]'
              )}
            >
              {line}
            </div>
          ))
        )}
      </div>
    </div>
  );
}