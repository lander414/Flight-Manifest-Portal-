'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Gavel,
  MoonStar,
  Scale,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { KpiCard } from '@/components/modules/shared/kpi-card';
import {
  VarianceRuleBadge,
  VarianceStatusBadge,
} from '@/components/modules/shared/status-badges';
import { useFmpData } from '@/hooks/use-fmp-data';
import { canResolveVariance, canRuleFinanceDispute } from '@/lib/domain/rbac';
import type { EnrichedFlight, VarianceRecord } from '@/lib/domain/types';

interface VarianceRow {
  variance: VarianceRecord;
  flight: EnrichedFlight;
}

export function VariancesModule() {
  const { data, isLoading, refresh } = useFmpData();
  const [tab, setTab] = useState<'ALL' | 'OPEN' | 'FINANCE' | 'RESOLVED'>(
    'ALL'
  );
  const [selected, setSelected] = useState<VarianceRow | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rows = useMemo<VarianceRow[]>(() => {
    if (!data) return [];
    const list: VarianceRow[] = [];
    for (const flight of data.flights) {
      for (const variance of flight.variances) {
        list.push({ variance, flight });
      }
    }
    return list;
  }, [data]);

  const filtered = useMemo(() => {
    return rows.filter(({ variance }) => {
      if (tab === 'OPEN') return variance.status === 'OPEN';
      if (tab === 'FINANCE')
        return variance.status === 'DISPUTE_PENDING_FINANCE';
      if (tab === 'RESOLVED')
        return variance.status === 'RESOLVED' || variance.status === 'WAIVED';
      return true;
    });
  }, [rows, tab]);

  const handleResolve = async (status: 'RESOLVED' | 'WAIVED') => {
    if (!selected) return;
    if (notes.trim().length < 3) {
      toast.error('Please enter a short note explaining your decision.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/variances/${selected.variance.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status, resolutionNotes: notes }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not save decision');

      toast.success(
        selected.variance.status === 'DISPUTE_PENDING_FINANCE'
          ? 'Finance Manager decision saved and logged in activity history.'
          : status === 'RESOLVED'
            ? 'Discrepancy marked resolved.'
            : 'Discrepancy waived.'
      );
      setSelected(null);
      setNotes('');
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading || !data) {
    return (
      <div className="container mx-auto space-y-5 px-4 py-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    );
  }

  const openCount = rows.filter((r) => r.variance.status === 'OPEN').length;
  const breakdownCount = rows.filter(
    (r) =>
      r.variance.ruleCode === 'BREAKDOWN_MISMATCH' &&
      r.variance.status === 'OPEN'
  ).length;
  const missingCount = rows.filter(
    (r) =>
      r.variance.ruleCode === 'MISSING_MANIFEST' && r.variance.status === 'OPEN'
  ).length;
  const financeDisputeCount = rows.filter(
    (r) => r.variance.status === 'DISPUTE_PENDING_FINANCE'
  ).length;
  const crossoverCount = rows.filter(
    (r) => r.variance.ruleCode === 'CROSSOVER_FLAG'
  ).length;

  const allowResolve = canResolveVariance(data.user.role);
  const allowFinanceRule = canRuleFinanceDispute(data.user.role);

  return (
    <div className="container mx-auto space-y-5 px-4 py-6">
      <div>
        <h1 className="text-xl font-bold text-navy dark:text-white">
          Same-Day Discrepancies &amp; Finance Disputes
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Automatically compares Operations counts against Airline Manifest PDFs
          so PSC and Finance catch mismatches the same day instead of at
          month-end.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Open PSC Checks"
          value={openCount}
          sub={`Target resolution: ${data.masterData.settings.variance_dispute_sla_days} working days`}
          icon={AlertTriangle}
          accent={openCount > 0 ? 'danger' : 'success'}
          delay={0}
        />
        <KpiCard
          label="Adult / Infant Split"
          value={breakdownCount}
          sub="Caught even when totals match"
          icon={Users}
          accent={breakdownCount > 0 ? 'orange' : 'success'}
          delay={0.04}
        />
        <KpiCard
          label="Missing Manifests"
          value={missingCount}
          sub={`Past ${data.masterData.settings.portal_upload_grace_minutes}-min grace window`}
          icon={AlertOctagon}
          accent={missingCount > 0 ? 'danger' : 'success'}
          delay={0.08}
        />
        <KpiCard
          label="For Finance Decision"
          value={financeDisputeCount}
          sub="Diverted vs. Cancelled flights"
          icon={Gavel}
          accent={financeDisputeCount > 0 ? 'orange' : 'success'}
          delay={0.12}
        />
        <KpiCard
          label="Crossover Verified"
          value={crossoverCount}
          sub="Marked inline on billing report"
          icon={MoonStar}
          accent="default"
          delay={0.16}
        />
      </div>

      {/* Filter Tabs */}
      <Tabs
        value={tab}
        onValueChange={(v) =>
          setTab(v as 'ALL' | 'OPEN' | 'FINANCE' | 'RESOLVED')
        }
      >
        <TabsList>
          <TabsTrigger value="ALL">All Alerts ({rows.length})</TabsTrigger>
          <TabsTrigger value="OPEN">PSC Review ({openCount})</TabsTrigger>
          <TabsTrigger value="FINANCE">
            Finance Disputes ({financeDisputeCount})
          </TabsTrigger>
          <TabsTrigger value="RESOLVED">
            Resolved &amp; Verified (
            {rows.length - openCount - financeDisputeCount})
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Side-by-Side Comparison Cards */}
      <div className="space-y-3.5">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card p-10 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="mx-auto mb-2 size-6 text-emerald-600" />
            All clear—no items in this queue.
          </div>
        ) : (
          filtered.map(({ variance, flight }) => {
            const opsTotal = flight.opsAdultPax + flight.opsInfantPax;
            const m = flight.currentManifest;
            const airTotal = m ? m.adultPax + m.infantPax : null;
            const isFinanceDispute =
              variance.status === 'DISPUTE_PENDING_FINANCE';
            const isActionable = variance.status === 'OPEN' || isFinanceDispute;

            return (
              <div
                key={variance.id}
                className="rounded-xl border bg-card p-4 shadow-2xs transition-colors hover:border-navy/30"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-base font-bold text-navy dark:text-sky-300">
                        {flight.flightNumber}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {flight.airline.name} · {flight.originIata}→
                        {flight.destinationIata} · Takeoff {flight.fmDate}
                      </span>
                      <VarianceRuleBadge rule={variance.ruleCode} />
                      <VarianceStatusBadge status={variance.status} />
                    </div>
                    <p className="text-sm text-foreground">
                      {variance.summary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {variance.ruleCode === 'MISSING_MANIFEST' &&
                    variance.status === 'OPEN' ? (
                      <Button
                        asChild
                        size="sm"
                        className="h-8 gap-1 bg-orange text-xs text-white hover:bg-orange/90"
                      >
                        <Link href="/portal/airline">
                          Upload Emailed PDF
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    ) : null}

                    {isActionable ? (
                      <Button
                        size="sm"
                        variant={isFinanceDispute ? 'default' : 'outline'}
                        disabled={
                          isFinanceDispute ? !allowFinanceRule : !allowResolve
                        }
                        onClick={() => {
                          setSelected({ variance, flight });
                          setNotes(
                            isFinanceDispute
                              ? 'Finance Decision: Flight departed and used terminal facilities before diversion; treat as PSC-billable.'
                              : 'Verified against boarding gate headcount and attached Final Manifest PDF.'
                          );
                        }}
                        className={
                          isFinanceDispute
                            ? 'h-8 gap-1 bg-navy text-xs text-white hover:bg-navy/90'
                            : 'h-8 gap-1 border-navy/25 text-xs text-navy hover:bg-navy/5 dark:text-white'
                        }
                      >
                        {isFinanceDispute ? (
                          <>
                            <Scale className="size-3.5" />
                            Issue Finance Decision
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="size-3.5" />
                            Mark Resolved
                          </>
                        )}
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Plain Side-by-Side Comparison */}
                <div className="mt-3 grid gap-3 rounded-lg border bg-muted/25 p-3 md:grid-cols-2">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold tracking-wide text-navy uppercase dark:text-sky-300">
                      Operations Count (FM)
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline">
                        Status: {flight.opsStatus}
                      </Badge>
                      <span className="font-mono tabular-nums">
                        Adult: <strong>{flight.opsAdultPax}</strong> · Infant:{' '}
                        <strong
                          className={
                            variance.ruleCode === 'BREAKDOWN_MISMATCH'
                              ? 'rounded bg-orange/20 px-1 text-orange'
                              : ''
                          }
                        >
                          {flight.opsInfantPax}
                        </strong>{' '}
                        · Exempt: <strong>{flight.opsExemptPax}</strong> ·
                        Total: <strong>{opsTotal}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold tracking-wide text-orange uppercase">
                      Airline Manifest Count
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {m ? (
                        <>
                          <Badge variant="outline">
                            Reported: {m.reportedStatus}
                          </Badge>
                          <span className="font-mono tabular-nums">
                            Adult: <strong>{m.adultPax}</strong> · Infant:{' '}
                            <strong
                              className={
                                variance.ruleCode === 'BREAKDOWN_MISMATCH'
                                  ? 'rounded bg-orange/20 px-1 text-orange'
                                  : ''
                              }
                            >
                              {m.infantPax}
                            </strong>{' '}
                            · Exempt: <strong>{m.exemptPax}</strong> · Total:{' '}
                            <strong>{airTotal}</strong>
                          </span>
                        </>
                      ) : (
                        <span className="font-medium text-destructive">
                          No airline manifest PDF received (
                          {flight.minutesSinceAtd ?? 0} mins past takeoff)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isFinanceDispute && !allowFinanceRule ? (
                  <p className="mt-2 text-[11px] text-orange">
                    Requires <strong>Finance Manager</strong> sign-off—switch to
                    Finance Manager in the top-right selector to record the
                    ruling.
                  </p>
                ) : null}

                {variance.resolutionNotes ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    <strong>Decision Note:</strong> {variance.resolutionNotes}{' '}
                    {variance.resolvedByName
                      ? `— ${variance.resolvedByName}`
                      : ''}
                  </p>
                ) : null}
              </div>
            );
          })
        )}
      </div>

      {/* Resolve / Finance Decision Dialog */}
      <Dialog
        open={Boolean(selected)}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          {selected ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-navy dark:text-white">
                  {selected.variance.status === 'DISPUTE_PENDING_FINANCE'
                    ? `Finance Decision — ${selected.flight.flightNumber}`
                    : `Resolve Discrepancy — ${selected.flight.flightNumber}`}
                </DialogTitle>
                <DialogDescription>
                  Your decision and remarks are permanently saved to the
                  official activity history for audit review.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-2 py-2">
                <Label className="text-xs">Decision Remarks</Label>
                <Textarea
                  rows={4}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setSelected(null)}>
                  Cancel
                </Button>
                <Button
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => void handleResolve('WAIVED')}
                >
                  Waive Alert
                </Button>
                <Button
                  disabled={submitting}
                  onClick={() => void handleResolve('RESOLVED')}
                  className="bg-navy text-white hover:bg-navy/90"
                >
                  Confirm &amp; Resolve
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
