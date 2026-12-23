'use client';

import { useCallback, useRef, useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { flushSync } from 'react-dom';

import { cn } from '@/lib/utils';

interface ThemeToggleProps extends React.ComponentPropsWithoutRef<'button'> {
  duration?: number;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  noBorder?: boolean;
}

export const ThemeToggle = ({
  className,
  duration = 400,
  size = 'md',
  noBorder = false,
  ...props
}: ThemeToggleProps) => {
  const { resolvedTheme, setTheme } = useTheme();
  const isMounted = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false
  );
  const isDark = resolvedTheme === 'dark';
  const buttonRef = useRef<HTMLButtonElement>(null);

  const toggleTheme = useCallback(async () => {
    if (!buttonRef.current) {
      return;
    }

    const nextIsDark = !isDark;
    const applyTheme = () => {
      flushSync(() => {
        setTheme(nextIsDark ? 'dark' : 'light');
      });
    };

    if (typeof document.startViewTransition !== 'function') {
      applyTheme();
      return;
    }

    await document.startViewTransition(applyTheme).ready;

    const { top, left, width, height } =
      buttonRef.current.getBoundingClientRect();
    const x = left + width / 2;
    const y = top + height / 2;
    const maxRadius = Math.hypot(
      Math.max(left, window.innerWidth - left),
      Math.max(top, window.innerHeight - top)
    );

    document.documentElement.animate(
      {
        clipPath: [
          `circle(0px at ${x}px ${y}px)`,
          `circle(${maxRadius}px at ${x}px ${y}px)`,
        ],
      },
      {
        duration,
        easing: 'ease-in-out',
        pseudoElement: '::view-transition-new(root)',
      }
    );
  }, [isDark, duration, setTheme]);

  const sizeClasses = {
    xs: 'h-6 w-6 [&_svg]:h-3.5 [&_svg]:w-3.5',
    sm: 'h-8 w-8 [&_svg]:h-4 [&_svg]:w-4',
    md: 'h-9 w-9 [&_svg]:h-5 [&_svg]:w-5',
    lg: 'h-10 w-10 [&_svg]:h-6 [&_svg]:w-6',
  };

  return (
    <button
      ref={buttonRef}
      onClick={toggleTheme}
      className={cn(
        'inline-flex items-center justify-center rounded-md bg-background transition-colors hover:bg-accent hover:text-accent-foreground',
        !noBorder && 'border border-input',
        sizeClasses[size],
        className
      )}
      {...props}
    >
      {isMounted && isDark ? <Sun /> : <Moon />}
      <span className="sr-only">Toggle theme</span>
    </button>
  );
};
