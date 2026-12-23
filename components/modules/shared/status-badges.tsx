'use client';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type {
  ManifestStage,
  OpsFlightStatus,
  VarianceRuleCode,
  VarianceStatus,
} from '@/lib/domain/types';

const MANIFEST_STAGE_STYLE: Record<
  ManifestStage,
  { label: string; className: string }
> = {
  PENDING_MANIFEST: {
    label: 'Waiting for Upload',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  OVERDUE_MISSING: {
    label: 'Missing Manifest (Overdue)',
    className: 'border-red-200 bg-red-100 text-red-700',
  },
  STATION_PROVISIONAL: {
    label: 'Provisional (Station)',
    className: 'border-sky-200 bg-sky-100 text-sky-700',
  },
  MAIN_AIRLINE_LOCKED: {
    label: 'Locked by Main HQ',
    className: 'border-emerald-200 bg-emerald-100 text-emerald-700',
  },
  AMENDMENT_PENDING: {
    label: 'Correction Pending',
    className: 'border-amber-200 bg-amber-100 text-amber-800',
  },
  FROZEN_FOR_SOA: {
    label: 'Frozen for Billing',
    className: 'border-navy/25 bg-navy/10 text-navy',
  },
};

const OPS_STATUS_STYLE: Record<
  OpsFlightStatus,
  { label: string; className: string }
> = {
  SCHEDULED: {
    label: 'Scheduled',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  BOARDING: {
    label: 'Boarding',
    className: 'border-blue-200 bg-blue-100 text-blue-700',
  },
  DEPARTED: {
    label: 'Departed',
    className: 'border-emerald-200 bg-emerald-100 text-emerald-700',
  },
  DIVERTED: {
    label: 'Diverted',
    className: 'border-orange-200 bg-orange-100 text-orange-800',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'border-red-200 bg-red-100 text-red-700',
  },
  RETURN_TO_BAY: {
    label: 'Return to Bay',
    className: 'border-amber-200 bg-amber-100 text-amber-800',
  },
};

const VARIANCE_RULE_STYLE: Record<
  VarianceRuleCode,
  { label: string; className: string }
> = {
  TOTAL_MISMATCH: {
    label: 'Total Pax Mismatch',
    className: 'border-red-200 bg-red-100 text-red-700',
  },
  BREAKDOWN_MISMATCH: {
    label: 'Adult / Infant Split Mismatch',
    className: 'border-orange-200 bg-orange-100 text-orange-800',
  },
  MISSING_MANIFEST: {
    label: 'Missing Manifest (Overdue)',
    className: 'border-red-300 bg-red-100 text-red-800',
  },
  STATUS_CONFLICT: {
    label: 'Diverted vs. Cancelled Dispute',
    className: 'border-violet-200 bg-violet-100 text-violet-800',
  },
  CROSSOVER_FLAG: {
    label: 'Midnight Crossover Verified',
    className: 'border-navy/25 bg-navy/10 text-navy',
  },
};

const VARIANCE_STATUS_STYLE: Record<
  VarianceStatus,
  { label: string; className: string }
> = {
  OPEN: {
    label: 'Needs PSC Review',
    className: 'border-red-200 bg-red-50 text-red-700',
  },
  DISPUTE_PENDING_FINANCE: {
    label: 'For Finance Decision',
    className: 'border-orange-300 bg-orange-100 text-orange-900',
  },
  RESOLVED: {
    label: 'Resolved',
    className: 'border-emerald-200 bg-emerald-100 text-emerald-700',
  },
  WAIVED: {
    label: 'Waived',
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

export function ManifestStageBadge({ stage }: { stage: ManifestStage }) {
  const cfg = MANIFEST_STAGE_STYLE[stage];
  return (
    <Badge
      variant="secondary"
      className={cn('border text-[11px] font-medium', cfg.className)}
    >
      {cfg.label}
    </Badge>
  );
}

export function OpsStatusBadge({ status }: { status: OpsFlightStatus }) {
  const cfg = OPS_STATUS_STYLE[status];
  return (
    <Badge
      variant="secondary"
      className={cn('border text-[11px] font-medium', cfg.className)}
    >
      {cfg.label}
    </Badge>
  );
}

export function VarianceRuleBadge({ rule }: { rule: VarianceRuleCode }) {
  const cfg = VARIANCE_RULE_STYLE[rule];
  return (
    <Badge
      variant="secondary"
      className={cn('border text-[11px] font-semibold', cfg.className)}
    >
      {cfg.label}
    </Badge>
  );
}

export function VarianceStatusBadge({ status }: { status: VarianceStatus }) {
  const cfg = VARIANCE_STATUS_STYLE[status];
  return (
    <Badge
      variant="secondary"
      className={cn('border text-[11px] font-medium', cfg.className)}
    >
      {cfg.label}
    </Badge>
  );
}
