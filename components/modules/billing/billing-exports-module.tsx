'use client';

import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  MoonStar,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { KpiCard } from '@/components/modules/shared/kpi-card';
import { ManifestStageBadge } from '@/components/modules/shared/status-badges';
import { useFmpData } from '@/hooks/use-fmp-data';
import { BRAND_NAVY, BRAND_ORANGE, navySeriesColor } from '@/lib/chart-palette';
import { ROLE_LABELS } from '@/lib/domain/rbac';
import { formatManilaDateTime } from '@/lib/domain/timezone';

const ACTION_LABELS: Record<string, string> = {
  STAGE2_MAIN_AIRLINE_LOCK: 'Main Airline HQ Confirmed & Locked Manifest',
  STAGE1_STATION_UPLOAD: 'Airline Station Uploaded Manifest PDF',
  UPLOAD_ON_BEHALF_STAGE1: 'Operations / PSC Uploaded Emailed Manifest PDF',
  AUTO_ROUTE_FINANCE_DISPUTE: 'Flagged Diverted vs. Cancelled for Finance',
  AUTO_FLAG_BREAKDOWN_MISMATCH: 'Flagged Adult / Infant Count Split',
  AUTO_DETECT_CROSSOVER_DAY: 'Detected Midnight Crossover Flight',
  CREATE_FLIGHT_FM: 'Added Flight to Daily FM',
  CREATE_GA_ADVISORY: 'Recorded GA Flight Advisory',
  UPDATE_FLIGHT_FM: 'Updated Flight Monitoring Record',
  SUBMIT_POST_LOCK_AMENDMENT: 'Requested Post-Lock Manifest Correction',
  AMENDMENT_OPS_APPROVED_AWAITING_PSC: 'Operations Approved Correction',
  AMENDMENT_PSC_APPROVED_AWAITING_OPS: 'PSC Approved Correction',
  DUAL_APPROVE_AMENDMENT_VERSION_BUMP:
    'Both Operations & PSC Approved Correction',
  REJECT_AMENDMENT: 'Declined Correction Request',
  FINANCE_RULING_RECORDED: 'Finance Manager Decision Recorded',
  VARIANCE_RESOLVED: 'Discrepancy Resolved',
  UPDATE_POLICY_TOGGLES: 'Updated Billing & Operations Policies',
  DOWNLOAD_RECONCILIATION_XLSX: 'Downloaded Excel Reconciliation Report',
  DOWNLOAD_RECONCILIATION_PDF: 'Downloaded PDF Reconciliation Report',
};

const FIELD_LABELS: Record<string, string> = {
  flightNumber: 'Flight',
  versionNo: 'Manifest Copy #',
  stage: 'Status',
  adultPax: 'Adults',
  infantPax: 'Infants',
  exemptPax: 'Exempt',
  totalPax: 'Total Pax',
  offloadedPax: 'Self-Offloaded',
  opsAdult: 'Ops Adults',
  opsInfant: 'Ops Infants',
  opsTotal: 'Ops Total',
  airlineAdult: 'Airline Adults',
  airlineInfant: 'Airline Infants',
  airlineTotal: 'Airline Total',
  opsStatus: 'Ops Status',
  airlineReportedStatus: 'Airline Reported',
  bayNumber: 'Bay',
  checkInDate: 'Check-In Date',
  fmDate: 'Takeoff Date',
  revenueMonth: 'Revenue Month',
  proofPdfName: 'Attached PDF',
  resolutionNotes: 'Decision Note',
  format: 'Export Format',
  rowCount: 'Flights Included',
};

function formatHumanEntries(
  obj: Record<string, unknown> | null
): Array<{ label: string; value: string }> {
  if (!obj) return [];
  return Object.entries(obj)
    .filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object')
    .slice(0, 6)
    .map(([k, v]) => ({
      label: FIELD_LABELS[k] || k.replace(/([A-Z])/g, ' $1').trim(),
      value: String(v).replaceAll('_', ' '),
    }));
}

export function BillingExportsModule() {
  const { data, auditLogs, isLoading, refresh } = useFmpData();
  const [onlyReady, setOnlyReady] = useState(false);
  const [previewPdf, setPreviewPdf] = useState<{
    title: string;
    fileName: string;
    url: string;
  } | null>(null);

  const visibleFlights = useMemo(() => {
    if (!data) return [];
    return onlyReady ? data.flights.filter((f) => f.isPscReady) : data.flights;
  }, [data, onlyReady]);

  const paxByCarrier = useMemo(() => {
    if (!data) return [];
    const map = new Map<string, number>();
    for (const f of data.flights) {
      if (!f.isPscBillable) continue;
      const pax = f.currentManifest
        ? f.currentManifest.adultPax + f.currentManifest.infantPax
        : f.opsAdultPax + f.opsInfantPax;
      map.set(f.airline.iataCode, (map.get(f.airline.iataCode) ?? 0) + pax);
    }
    return Array.from(map.entries()).map(([carrier, pax]) => ({
      carrier,
      pax,
    }));
  }, [data]);

  const statusMix = useMemo(() => {
    if (!data) return [];
    const ready = data.flights.filter((f) => f.isPscReady).length;
    const blocked = data.flights.filter(
      (f) => f.isPscBillable && !f.isPscReady
    ).length;
    const nonPsc = data.flights.filter((f) => !f.isPscBillable).length;
    return [
      { label: 'Ready for Billing', count: ready, fill: BRAND_NAVY },
      { label: 'Needs Review', count: blocked, fill: BRAND_ORANGE },
      { label: 'Lease / Non-PSC', count: nonPsc, fill: navySeriesColor(4) },
    ];
  }, [data]);

  const triggerDownload = async (format: 'xlsx' | 'pdf') => {
    const url = `/api/exports/reconciliation?format=${format}&onlyReady=${onlyReady}`;
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Download failed');
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = `LIPAD_Flight_Reconciliation.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      toast.success(
        `Downloaded ${format.toUpperCase()} reconciliation report with inline Crossover Day notes.`
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed');
    }
  };

  if (isLoading || !data) {
    return (
      <div className="container mx-auto space-y-5 px-4 py-6">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  const readyCount = data.flights.filter((f) => f.isPscReady).length;
  const totalBillable = data.flights.filter((f) => f.isPscBillable).length;
  const readyPax = data.flights
    .filter((f) => f.isPscReady)
    .reduce(
      (sum, f) =>
        sum +
        (f.currentManifest
          ? f.currentManifest.adultPax + f.currentManifest.infantPax
          : 0),
      0
    );

  return (
    <div className="container mx-auto space-y-5 px-4 py-6">
      {/* Header + Export Buttons */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy dark:text-white">
            Billing Readiness, Reports &amp; Activity History
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            One-click Excel and PDF reports ready for Day-5 Billing &amp;
            Treasury—with Midnight Crossover notes inline and full locked
            manifest proof.
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => void triggerDownload('xlsx')}
            className="gap-1.5 bg-navy text-white hover:bg-navy/90"
          >
            <FileSpreadsheet className="size-3.5" />
            Download Excel (.xlsx)
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void triggerDownload('pdf')}
            className="gap-1.5 border-orange/40 text-orange hover:bg-orange/10"
          >
            <FileText className="size-3.5" />
            Download PDF (.pdf)
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => window.print()}
            className="gap-1.5"
          >
            <Printer className="size-3.5" />
            Print Copy
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Ready for Billing"
          value={`${readyCount} of ${totalBillable}`}
          sub="Locked with zero discrepancies"
          icon={CheckCircle2}
          accent="success"
          delay={0}
        />
        <KpiCard
          label="Verified Billable Pax"
          value={readyPax.toLocaleString('en-PH')}
          sub="Cleared for Day-5 billing"
          icon={ShieldCheck}
          accent="default"
          delay={0.05}
        />
        <KpiCard
          label="Crossover Remarks"
          value={data.flights.filter((f) => f.isCrossoverDay).length}
          sub="Shown inline on main report"
          icon={MoonStar}
          accent="orange"
          delay={0.1}
        />
        <KpiCard
          label="Recorded Activity Entries"
          value={auditLogs.length}
          sub="Permanent history for audit"
          icon={History}
          accent="default"
          delay={0.15}
        />
      </div>

      {/* Summary Charts */}
      <div className="no-print grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border bg-card p-5 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold text-navy dark:text-white">
            Departing Passengers by Airline
          </h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={paxByCarrier} barSize={28}>
              <XAxis
                dataKey="carrier"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={36}
              />
              <Tooltip
                contentStyle={{
                  fontSize: 12,
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}
              />
              <Bar dataKey="pax" fill={BRAND_NAVY} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-navy dark:text-white">
            Billing Readiness Overview
          </h3>
          <ResponsiveContainer width="100%" height={125}>
            <PieChart>
              <Pie
                data={statusMix}
                cx="50%"
                cy="50%"
                innerRadius={30}
                outerRadius={54}
                paddingAngle={2}
                dataKey="count"
              >
                {statusMix.map((entry, idx) => (
                  <Cell key={idx} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip
                formatter={(val, _name, props) => [val, props.payload.label]}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 space-y-1">
            {statusMix.map((s) => (
              <div
                key={s.label}
                className="flex items-center justify-between text-xs"
              >
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span
                    className="inline-block size-2 rounded-full"
                    style={{ background: s.fill }}
                  />
                  {s.label}
                </span>
                <span className="font-mono font-semibold tabular-nums">
                  {s.count}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Reconciliation Table & Activity History Tabs */}
      <Tabs defaultValue="reconciliation">
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="reconciliation">
              Reconciliation Report ({visibleFlights.length})
            </TabsTrigger>
            <TabsTrigger value="audit">
              Activity &amp; Change History ({auditLogs.length})
            </TabsTrigger>
          </TabsList>

          <label className="flex items-center gap-2 text-xs font-medium">
            <Switch checked={onlyReady} onCheckedChange={setOnlyReady} />
            Show Ready for Billing only
          </label>
        </div>

        <TabsContent value="reconciliation" className="mt-3">
          <div className="overflow-hidden rounded-xl border bg-card shadow-2xs">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead className="text-xs font-semibold uppercase">
                      Flight / Revenue Month
                    </TableHead>
                    <TableHead className="text-xs font-semibold uppercase">
                      Airline &amp; Counter Refund Rule
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase">
                      Ops Pax
                    </TableHead>
                    <TableHead className="text-right text-xs font-semibold uppercase">
                      Airline Pax
                    </TableHead>
                    <TableHead className="text-xs font-semibold uppercase">
                      Billing Status
                    </TableHead>
                    <TableHead className="text-xs font-semibold uppercase">
                      Inline Crossover &amp; Remarks
                    </TableHead>
                    <TableHead className="no-print text-right text-xs font-semibold uppercase">
                      Manifest
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleFlights.map((f) => {
                    const opsTotal = f.opsAdultPax + f.opsInfantPax;
                    const m = f.currentManifest;
                    const airTotal = m ? m.adultPax + m.infantPax : null;
                    const pdfUrl = m
                      ? `/api/documents/${m.attachmentId || m.id}`
                      : null;

                    return (
                      <TableRow key={f.id}>
                        <TableCell>
                          <div className="font-mono text-sm font-bold text-navy dark:text-sky-300">
                            {f.flightNumber}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            Takeoff: {f.fmDate} · Rev:{' '}
                            <strong>{f.revenueMonth}</strong>
                          </div>
                        </TableCell>

                        <TableCell>
                          <div className="text-xs font-semibold">
                            {f.airline.name}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            <Badge variant="outline" className="text-[10px]">
                              {f.facility.code === 'AIR_MABUHAY'
                                ? 'Air Mabuhay'
                                : f.facility.code}
                            </Badge>
                            {!f.airline.counterRefundApplicable &&
                            f.airline.carrierType === 'DOMESTIC' ? (
                              <Badge
                                variant="secondary"
                                className="bg-slate-100 text-[10px] text-slate-700"
                              >
                                Domestic (No Counter Refund)
                              </Badge>
                            ) : null}
                          </div>
                        </TableCell>

                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {f.opsAdultPax}A / {f.opsInfantPax}I ={' '}
                          <strong>{opsTotal}</strong>
                        </TableCell>

                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {m ? (
                            <span>
                              {m.adultPax}A / {m.infantPax}I ={' '}
                              <strong>{airTotal}</strong>
                              {m.offloadedPax > 0 ? (
                                <span className="ml-1 text-orange">
                                  ({m.offloadedPax} offloaded)
                                </span>
                              ) : null}
                            </span>
                          ) : (
                            <span className="text-destructive">Missing</span>
                          )}
                        </TableCell>

                        <TableCell>
                          {!f.isPscBillable ? (
                            <Badge
                              variant="secondary"
                              className="bg-slate-100 text-[11px] text-slate-700"
                            >
                              Lease / Non-PSC
                            </Badge>
                          ) : f.isPscReady ? (
                            <Badge className="bg-emerald-100 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100">
                              Ready for Billing
                            </Badge>
                          ) : (
                            <ManifestStageBadge
                              stage={
                                m?.stage ??
                                (f.variances.some(
                                  (v) => v.ruleCode === 'MISSING_MANIFEST'
                                )
                                  ? 'OVERDUE_MISSING'
                                  : 'PENDING_MANIFEST')
                              }
                            />
                          )}
                        </TableCell>

                        <TableCell className="max-w-xs text-xs">
                          {f.inlineCrossoverRemark ? (
                            <div className="mb-1 rounded border border-orange/30 bg-orange/5 px-2 py-1 font-medium text-navy dark:text-orange">
                              {f.inlineCrossoverRemark}
                            </div>
                          ) : null}
                          <span className="text-muted-foreground">
                            {f.remarks || '—'}
                          </span>
                        </TableCell>

                        <TableCell className="no-print text-right">
                          {m && pdfUrl ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPreviewPdf({
                                  title: `${f.flightNumber} — Official Manifest PDF`,
                                  fileName:
                                    m.attachmentName ||
                                    `${f.flightNumber}_Manifest.pdf`,
                                  url: pdfUrl,
                                })
                              }
                              className="h-7 gap-1 px-2 text-xs text-navy dark:text-sky-300"
                            >
                              <Eye className="size-3.5" />
                              PDF
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              —
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </TabsContent>

        {/* Plain-Language Before -> After Activity History (Zero raw JSON!) */}
        <TabsContent value="audit" className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-navy/5 px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-navy dark:text-white">
              <Lock className="size-3.5 text-orange" />
              Permanent Change History — Every upload, self-offload, lock, and
              approval is locked for 5-year Finance &amp; BIR audit review.
            </span>
          </div>

          {auditLogs.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-card p-8 text-center text-xs text-muted-foreground">
              No activity recorded yet. Start from Step 1 (upload an airline
              manifest) and every upload, self-offload, lock, and approval will
              appear here automatically.
            </div>
          ) : null}

          {auditLogs.map((log) => {
            const beforeItems = formatHumanEntries(log.beforeData);
            const afterItems = formatHumanEntries(log.afterData);

            return (
              <div
                key={log.id}
                className="rounded-xl border bg-card p-4 text-xs shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="bg-navy text-[11px] font-medium text-white">
                      {ACTION_LABELS[log.action] ||
                        log.action.replaceAll('_', ' ')}
                    </Badge>
                    <span className="font-semibold text-foreground">
                      {log.actorName}
                    </span>
                    <span className="text-muted-foreground">
                      ({ROLE_LABELS[log.actorRole]})
                    </span>
                  </div>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {formatManilaDateTime(log.createdAt)}
                  </span>
                </div>

                {log.reason ? (
                  <p className="mt-1.5 text-muted-foreground">{log.reason}</p>
                ) : null}

                {beforeItems.length > 0 || afterItems.length > 0 ? (
                  <div className="mt-2.5 grid items-start gap-2.5 md:grid-cols-[1fr_auto_1fr]">
                    <div className="rounded-lg border bg-muted/25 p-2.5">
                      <div className="mb-1.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                        Previous Record
                      </div>
                      {beforeItems.length > 0 ? (
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {beforeItems.map((entry) => (
                            <span key={entry.label}>
                              <span className="text-muted-foreground">
                                {entry.label}:{' '}
                              </span>
                              <strong className="text-foreground">
                                {entry.value}
                              </strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          Initial record created
                        </span>
                      )}
                    </div>

                    <div className="hidden items-center justify-center pt-5 text-muted-foreground md:flex">
                      <ArrowRight className="size-4" />
                    </div>

                    <div className="rounded-lg border border-navy/20 bg-navy/[0.03] p-2.5">
                      <div className="mb-1.5 text-[10px] font-semibold tracking-wide text-navy uppercase dark:text-sky-300">
                        Updated Record
                      </div>
                      {afterItems.length > 0 ? (
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {afterItems.map((entry) => (
                            <span key={entry.label}>
                              <span className="text-muted-foreground">
                                {entry.label}:{' '}
                              </span>
                              <strong className="text-navy dark:text-sky-200">
                                {entry.value}
                              </strong>
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </TabsContent>
      </Tabs>

      {/* Inline PDF Viewer Dialog */}
      <Dialog
        open={Boolean(previewPdf)}
        onOpenChange={(open) => {
          if (!open) setPreviewPdf(null);
        }}
      >
        <DialogContent className="flex h-[85vh] flex-col sm:max-w-4xl">
          {previewPdf ? (
            <>
              <DialogHeader className="shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                  <div>
                    <DialogTitle className="text-navy dark:text-white">
                      {previewPdf.title}
                    </DialogTitle>
                    <DialogDescription className="text-xs">
                      {previewPdf.fileName}
                    </DialogDescription>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    asChild
                    className="gap-1.5 text-xs"
                  >
                    <a href={previewPdf.url} target="_blank" rel="noreferrer">
                      <ExternalLink className="size-3.5" />
                      Open in New Tab
                    </a>
                  </Button>
                </div>
              </DialogHeader>
              <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/30">
                <iframe
                  title={previewPdf.title}
                  src={previewPdf.url}
                  className="h-full w-full"
                />
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
