'use client';

import type React from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

interface KpiCardProps {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ElementType;
  accent?: 'default' | 'orange' | 'danger' | 'success';
  delay?: number;
}

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = 'default',
  delay = 0,
}: KpiCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className="rounded-xl border bg-card p-4 shadow-2xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p
            className={cn(
              'mt-1 text-2xl font-bold tabular-nums lg:text-3xl',
              accent === 'orange' && 'text-orange',
              accent === 'danger' && 'text-destructive',
              accent === 'success' && 'text-navy dark:text-sky-400',
              accent === 'default' && 'text-foreground'
            )}
          >
            {value}
          </p>
          {sub ? (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
              {sub}
            </p>
          ) : null}
        </div>
        <div
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            accent === 'orange' && 'bg-orange/10 text-orange',
            accent === 'danger' && 'bg-destructive/10 text-destructive',
            accent === 'success' &&
              'bg-navy/10 text-navy dark:bg-sky-500/15 dark:text-sky-300',
            accent === 'default' &&
              'bg-navy/10 text-navy dark:bg-white/10 dark:text-white'
          )}
        >
          <Icon className="size-4" />
        </div>
      </div>
    </motion.div>
  );
}
