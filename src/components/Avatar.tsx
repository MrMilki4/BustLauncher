import { forwardRef, ImgHTMLAttributes, useEffect, useState } from 'react';
import { cn } from '../utils/cn';

interface AvatarProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null;
  alt?: string;
  fallback?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  shape?: 'circle' | 'square' | 'rounded';
  status?: 'online' | 'offline' | 'busy' | 'away';
}

const sizes = {
  xs: 'w-6 h-6 text-xs',
  sm: 'w-8 h-8 text-sm',
  md: 'w-10 h-10 text-base',
  lg: 'w-12 h-12 text-lg',
  xl: 'w-16 h-16 text-xl',
  '2xl': 'w-24 h-24 text-2xl',
};

const shapes = { circle: 'rounded-full', square: 'rounded-none', rounded: 'rounded-xl' };

const statusColors = {
  online: 'bg-[#4ade80]',
  offline: 'bg-[#6b6b80]',
  busy: 'bg-[#f87171]',
  away: 'bg-[#fbbf24]',
};

/**
 * Ely.by serves full skin textures; crop the head (base + hat layers)
 * onto a canvas so it looks like a proper avatar.
 */
function useElyHead(src?: string | null): string | undefined {
  const [head, setHead] = useState<string | undefined>(undefined);
  useEffect(() => {
    setHead(undefined);
    if (!src || !src.includes('skinsystem.ely.by')) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 8, 8, 8, 8, 0, 0, 64, 64);
        ctx.drawImage(img, 40, 8, 8, 8, 0, 0, 64, 64);
        if (!cancelled) setHead(canvas.toDataURL());
      } catch {
        // canvas tainted (no CORS) — fall back to initials
      }
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [src]);
  return head;
}

export const Avatar = forwardRef<HTMLImageElement, AvatarProps>(
  ({ src, alt, fallback, size = 'md', shape = 'circle', status, className, ...props }, ref) => {
    const [failed, setFailed] = useState(false);
    const elyHead = useElyHead(src);

    useEffect(() => setFailed(false), [src]);

    const initials = fallback
      ? fallback
          .split(/[\s_]+/)
          .map((n) => n[0])
          .join('')
          .toUpperCase()
          .slice(0, 2)
      : '?';

    const isEly = !!src && src.includes('skinsystem.ely.by');
    const imageSrc = isEly ? elyHead : failed ? undefined : src || undefined;

    return (
      <div className={cn('relative inline-flex shrink-0', className)}>
        {imageSrc ? (
          <img
            ref={ref}
            src={imageSrc}
            alt={alt || fallback || 'Avatar'}
            onError={() => setFailed(true)}
            className={cn(sizes[size], shapes[shape], 'object-cover bg-[#0f3460]', className)}
            style={{ imageRendering: isEly ? 'pixelated' : undefined }}
            {...props}
          />
        ) : (
          <div
            className={cn(
              sizes[size],
              shapes[shape],
              'flex items-center justify-center font-semibold bg-gradient-to-br from-[#e94560] to-[#ff6b6b] text-white select-none'
            )}
            aria-label={alt || fallback || 'Avatar'}
          >
            {initials}
          </div>
        )}
        {status && (
          <span
            className={cn(
              'absolute bottom-0 right-0 rounded-full border-2 border-[#1a1a2e]',
              size === 'xs' || size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3',
              statusColors[status]
            )}
            aria-label={status}
          />
        )}
      </div>
    );
  }
);

Avatar.displayName = 'Avatar';