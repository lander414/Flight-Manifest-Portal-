'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Code2, FlaskConical } from 'lucide-react';
import {
  getEnvironmentBadgeKind,
  type EnvironmentBadgeKind,
} from '@/lib/environment';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'fmp-env-badge-position';

type BadgePosition = { readonly left: number; readonly top: number };

const BADGE_VARIANTS: Record<
  EnvironmentBadgeKind,
  {
    readonly label: string;
    readonly ariaLabel: string;
    readonly Icon: typeof FlaskConical;
    readonly className: string;
  }
> = {
  test: {
    label: 'Test',
    ariaLabel: 'Test environment — not production',
    Icon: FlaskConical,
    className: cn(
      'border-amber-600/90 text-white shadow-lg shadow-amber-900/40',
      'bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700'
    ),
  },
  development: {
    label: 'Preview / Dev',
    ariaLabel: 'Development preview environment — offline mock mode',
    Icon: Code2,
    className: cn(
      'border-sky-600/90 text-white shadow-lg shadow-sky-900/40',
      'bg-gradient-to-r from-sky-600 via-cyan-600 to-sky-700'
    ),
  },
};

let cachedRaw: string | null | undefined;
let cachedPos: BadgePosition | null = null;

function getStoredSnapshot(): BadgePosition | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === cachedRaw) return cachedPos;
  cachedRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<BadgePosition>) : null;
    cachedPos =
      parsed &&
      typeof parsed.left === 'number' &&
      typeof parsed.top === 'number'
        ? { left: parsed.left, top: parsed.top }
        : null;
  } catch {
    cachedPos = null;
  }
  return cachedPos;
}

function subscribeStorage(cb: () => void): () => void {
  window.addEventListener('storage', cb);
  window.addEventListener('fmp-env-badge-position', cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener('fmp-env-badge-position', cb);
  };
}

export function EnvironmentFloatingBadge() {
  const kind = getEnvironmentBadgeKind();
  const badgeRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef({ x: 0, y: 0 });
  const posRef = useRef<BadgePosition | null>(null);
  const stored = useSyncExternalStore(
    subscribeStorage,
    getStoredSnapshot,
    () => null
  );
  const [dragPos, setDragPos] = useState<BadgePosition | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const position = dragPos ?? stored;

  const clamp = useCallback((left: number, top: number): BadgePosition => {
    const el = badgeRef.current;
    const maxLeft = Math.max(0, window.innerWidth - (el?.offsetWidth ?? 0));
    const maxTop = Math.max(0, window.innerHeight - (el?.offsetHeight ?? 0));
    return {
      left: Math.min(Math.max(0, left), maxLeft),
      top: Math.min(Math.max(0, top), maxTop),
    };
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e: PointerEvent) => {
      const next = clamp(
        e.clientX - offsetRef.current.x,
        e.clientY - offsetRef.current.y
      );
      posRef.current = next;
      setDragPos(next);
    };
    const onUp = (e: PointerEvent) => {
      const next =
        posRef.current ??
        clamp(e.clientX - offsetRef.current.x, e.clientY - offsetRef.current.y);
      setIsDragging(false);
      setDragPos(next);
      try {
        const raw = JSON.stringify(next);
        window.localStorage.setItem(STORAGE_KEY, raw);
        cachedRaw = raw;
        cachedPos = next;
        window.dispatchEvent(new Event('fmp-env-badge-position'));
      } catch {
        // ignore storage errors
      }
      if (badgeRef.current?.hasPointerCapture(e.pointerId)) {
        badgeRef.current.releasePointerCapture(e.pointerId);
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [clamp, isDragging]);

  if (!kind) return null;
  const variant = BADGE_VARIANTS[kind];
  const { Icon } = variant;

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = badgeRef.current;
    if (!el) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    offsetRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    posRef.current = { left: rect.left, top: rect.top };
    setDragPos(posRef.current);
    setIsDragging(true);
  };

  return (
    <div
      ref={badgeRef}
      role="status"
      aria-label={`${variant.ariaLabel}. Drag to move.`}
      data-env-floating-badge={kind}
      onPointerDown={onPointerDown}
      style={
        position
          ? { left: position.left, top: position.top, right: 'auto' }
          : undefined
      }
      className={cn(
        'fixed z-[100] cursor-grab touch-none select-none active:cursor-grabbing',
        position ? null : 'right-3 bottom-3'
      )}
    >
      <div
        className={cn(
          'relative inline-flex items-center gap-1 overflow-hidden rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase',
          variant.className
        )}
      >
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-2/3 animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent"
        />
        <Icon aria-hidden className="relative size-2.5 shrink-0" />
        <span className="relative">{variant.label}</span>
        <span aria-hidden className="relative ml-0.5 flex size-1.5 shrink-0">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-300 opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-emerald-300" />
        </span>
      </div>
    </div>
  );
}
