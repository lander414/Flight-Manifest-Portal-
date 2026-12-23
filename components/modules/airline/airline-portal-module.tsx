'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FileWarning,
  Lock,
  Mail,
  ShieldCheck,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import {
  PdfDropzone,
  type UploadedManifestFile,
} from '@/components/modules/shared/pdf-dropzone';
import { ManifestStageBadge } from '@/components/modules/shared/status-badges';
import { useFmpData } from '@/hooks/use-fmp-data';
import type { ParsedManifestSummary } from '@/lib/domain/manifest-parser';
import {
  canApproveAmendmentAsOps,
  canApproveAmendmentAsPsc,
  canLockManifestStage2,
  canRequestAmendment,
  canSubmitManifestStage1,
  canUploadOnBehalf,
  isExternalAirlineRole,
} from '@/lib/domain/rbac';
import type {
  AmendmentReasonCode,
  EnrichedFlight,
  ManifestStage,
  ReportedFlightStatus,
} from '@/lib/domain/types';

type ActiveModal =
  | { type: 'STAGE1' | 'UPLOAD_ON_BEHALF'; flight: EnrichedFlight }
  | { type: 'STAGE2_LOCK'; flight: EnrichedFlight }
  | { type: 'AMENDMENT'; flight: EnrichedFlight }
  | null;

const REASON_LABELS: Record<AmendmentReasonCode, string> = {
  SELF_OFFLOAD: 'Passenger Self-Offload / Emergency',
  INFANT_CORRECTION: 'Adult vs. Infant Count Correction',
  EXEMPTION_ADJUSTMENT: 'Passenger Exemption Adjustment',
  STATUS_CORRECTION: 'Flight Status Correction',
  OTHER: 'Other Manifest Correction',
};

function resolveStage(flight: EnrichedFlight): ManifestStage {
  if (flight.currentManifest) return flight.currentManifest.stage;
  return flight.variances.some((v) => v.ruleCode === 'MISSING_MANIFEST')
    ? 'OVERDUE_MISSING'
    : 'PENDING_MANIFEST';
}

function ManifestPreviewDialog({
  preview,
  onClose,
}: {
  preview: {
    title: string;
    fileName: string;
    url: string;
  } | null;
  onClose: () => void;
}) {
  const lower = (preview?.fileName || '').toLowerCase();
  const isText = lower.endsWith('.txt') || lower.endsWith('.csv');
  const isImage =
    lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg');
  const isExcel = lower.endsWith('.xlsx');

  const [textContent, setTextContent] = useState<string | null>(null);

  useEffect(() => {
    if (!preview || !isText) return;
    let cancelled = false;
    fetch(preview.url, { credentials: 'include' })
      .then((res) => res.text())
      .then((txt) => {
        if (!cancelled) setTextContent(txt);
      })
      .catch(() => {
        if (!cancelled) setTextContent('Unable to preview text file.');
      });
    return () => {
      cancelled = true;
    };
  }, [preview, isText]);

  return (
    <Dialog
      open={Boolean(preview)}
      onOpenChange={(open) => {
        if (!open) {
          setTextContent(null);
          onClose();
        }
      }}
    >
      <DialogContent className="flex h-[85vh] flex-col sm:max-w-4xl">
        {preview ? (
          <>
            <DialogHeader className="shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2 pr-8">
                <div>
                  <DialogTitle className="text-navy dark:text-white">
                    {preview.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    {preview.fileName}
                  </DialogDescription>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                  className="gap-1.5 text-xs"
                >
                  <a href={preview.url} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-3.5" />
                    {isExcel ? 'Download Excel' : 'Open in New Tab'}
                  </a>
                </Button>
              </div>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-hidden rounded-lg border bg-muted/30">
              {isText ? (
                <pre className="h-full w-full overflow-auto bg-card p-4 font-mono text-xs leading-relaxed text-foreground">
                  {textContent ?? 'Loading manifest file…'}
                </pre>
              ) : isImage ? (
                <div className="flex h-full w-full items-center justify-center overflow-auto p-4">
                  <img
                    src={preview.url}
                    alt={preview.fileName}
                    className="max-h-full max-w-full rounded object-contain shadow"
                  />
                </div>
              ) : isExcel ? (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <FileSpreadsheet className="size-10 text-navy dark:text-sky-300" />
                  <p className="text-sm font-semibold">{preview.fileName}</p>
                  <p className="max-w-sm text-xs text-muted-foreground">
                    Excel spreadsheets open directly in Microsoft Excel. Click
                    below to download this manifest copy.
                  </p>
                  <Button
                    asChild
                    className="gap-1.5 bg-navy text-white hover:bg-navy/90"
                  >
                    <a href={preview.url} download>
                      <Download className="size-4" />
                      Download Excel Manifest
                    </a>
                  </Button>
                </div>
              ) : (
                <iframe
                  title={preview.title}
                  src={preview.url}
                  className="h-full w-full"
                />
              )}
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function AirlinePortalModule() {
  const { data, isLoading, refresh } = useFmpData();
  const [modal, setModal] = useState<ActiveModal>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    title: string;
    fileName: string;
    url: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [manifestForm, setManifestForm] = useState({
    adultPax: 0,
    infantPax: 0,
    exemptPax: 0,
    offloadedPax: 0,
    offloadReason: '',
    reportedStatus: 'DEPARTED' as ReportedFlightStatus,
    emailReference: '',
  });
  const [manifestFile, setManifestFile] = useState<UploadedManifestFile | null>(
    null
  );

  const [amendForm, setAmendForm] = useState({
    reasonCode: 'INFANT_CORRECTION' as AmendmentReasonCode,
    reasonNotes: '',
    proposedAdultPax: 0,
    proposedInfantPax: 0,
    proposedExemptPax: 0,
    proposedOffloadedPax: 0,
  });
  const [amendPdf, setAmendPdf] = useState<UploadedManifestFile | null>(null);

  const openManifestModal = (
    type: 'STAGE1' | 'UPLOAD_ON_BEHALF' | 'STAGE2_LOCK',
    flight: EnrichedFlight
  ) => {
    const cur = flight.currentManifest;
    setManifestForm({
      adultPax: cur?.adultPax ?? flight.opsAdultPax,
      infantPax: cur?.infantPax ?? flight.opsInfantPax,
      exemptPax: cur?.exemptPax ?? flight.opsExemptPax,
      offloadedPax: cur?.offloadedPax ?? 0,
      offloadReason: '',
      reportedStatus: cur?.reportedStatus ?? 'DEPARTED',
      emailReference:
        type === 'UPLOAD_ON_BEHALF'
          ? `Station email received for ${flight.flightNumber} (${flight.fmDate})`
          : '',
    });
    if (type === 'STAGE2_LOCK' && cur?.attachmentName) {
      const existingDocId = cur.attachmentId || cur.id;
      setManifestFile({
        documentId: cur.attachmentId ?? null,
        fileName: cur.attachmentName,
        viewUrl: `/api/documents/${existingDocId}`,
      });
    } else {
      setManifestFile(null);
    }
    setModal({ type, flight });
  };

  const openAmendmentModal = (flight: EnrichedFlight) => {
    const cur = flight.currentManifest;
    setAmendForm({
      reasonCode: 'INFANT_CORRECTION',
      reasonNotes: '',
      proposedAdultPax: cur?.adultPax ?? flight.opsAdultPax,
      proposedInfantPax: cur?.infantPax ?? flight.opsInfantPax,
      proposedExemptPax: cur?.exemptPax ?? flight.opsExemptPax,
      proposedOffloadedPax: cur?.offloadedPax ?? 0,
    });
    setAmendPdf(null);
    setModal({ type: 'AMENDMENT', flight });
  };

  const applyParsedToManifestForm = (parsed: ParsedManifestSummary) => {
    if (!parsed.detected || parsed.adultPax === null) return;
    setManifestForm((prev) => ({
      ...prev,
      adultPax: parsed.adultPax ?? prev.adultPax,
      infantPax: parsed.infantPax ?? prev.infantPax,
      exemptPax:
        parsed.exemptPax !== null && parsed.exemptPax > 0
          ? parsed.exemptPax
          : prev.exemptPax,
      offloadedPax:
        parsed.offloadedPax !== null && parsed.offloadedPax > 0
          ? parsed.offloadedPax
          : prev.offloadedPax,
    }));
  };

  const applyParsedToAmendForm = (parsed: ParsedManifestSummary) => {
    if (!parsed.detected || parsed.adultPax === null) return;
    setAmendForm((prev) => ({
      ...prev,
      proposedAdultPax: parsed.adultPax ?? prev.proposedAdultPax,
      proposedInfantPax: parsed.infantPax ?? prev.proposedInfantPax,
      proposedExemptPax:
        parsed.exemptPax !== null && parsed.exemptPax > 0
          ? parsed.exemptPax
          : prev.proposedExemptPax,
      proposedOffloadedPax:
        parsed.offloadedPax !== null && parsed.offloadedPax > 0
          ? parsed.offloadedPax
          : prev.proposedOffloadedPax,
    }));
  };

  const handleSubmitManifest = async () => {
    if (!modal || modal.type === 'AMENDMENT') return;
    if (!manifestFile) {
      toast.error('Please attach the airline manifest file first.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/manifests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          mode: modal.type,
          flightId: modal.flight.id,
          ...manifestForm,
          attachmentId: manifestFile.documentId ?? undefined,
          attachmentName: manifestFile.fileName,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not submit manifest');

      toast.success(
        modal.type === 'STAGE2_LOCK'
          ? `${modal.flight.flightNumber} confirmed and locked by Main Airline HQ.`
          : `${modal.flight.flightNumber} manifest uploaded and ready for Main HQ lock.`
      );
      setModal(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAmendment = async () => {
    if (!modal || modal.type !== 'AMENDMENT') return;
    if (!amendPdf) {
      toast.error(
        'Please attach the Final Flight Manifest PDF before requesting a correction.'
      );
      return;
    }
    if (amendForm.reasonNotes.trim().length < 3) {
      toast.error('Please enter a short explanation for this correction.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/amendments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          flightId: modal.flight.id,
          ...amendForm,
          proofPdfId: amendPdf.documentId ?? undefined,
          proofPdfName: amendPdf.fileName,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Correction request failed');

      toast.success(
        `Correction request submitted for ${modal.flight.flightNumber}. Waiting for Operations and PSC approval.`
      );
      setModal(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAmendmentDecision = async (
    amendmentId: string,
    action: 'APPROVE_OPS' | 'APPROVE_PSC' | 'REJECT'
  ) => {
    try {
      const res = await fetch(`/api/amendments/${amendmentId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          action,
          notes:
            action === 'REJECT'
              ? 'Counts did not match the attached Final Manifest PDF'
              : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Action failed');

      if (body.amendment.status === 'APPROVED') {
        toast.success(
          'Approved by both Operations and PSC! Official counts have been updated.'
        );
      } else if (body.amendment.status === 'REJECTED') {
        toast.info('Correction request declined; locked counts remain intact.');
      } else {
        toast.success(
          'Your department’s approval is saved—waiting for the second department before counts update.'
        );
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Decision failed');
    }
  };

  if (isLoading || !data) {
    return (
      <div className="container mx-auto space-y-5 px-4 py-6">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    );
  }

  const isExternal = isExternalAirlineRole(data.user.role);
  const billableFlights = data.flights.filter((f) => f.isPscBillable);
  const allowStage1 = canSubmitManifestStage1(data.user.role);
  const allowStage2 =
    canLockManifestStage2(data.user.role) || canUploadOnBehalf(data.user.role);
  const allowOnBehalf = canUploadOnBehalf(data.user.role);
  const allowAmendReq = canRequestAmendment(data.user.role);
  const allowOpsApprove = canApproveAmendmentAsOps(data.user.role);
  const allowPscApprove = canApproveAmendmentAsPsc(data.user.role);

  const awaitingUploadFlights = billableFlights.filter(
    (f) => !f.currentManifest
  );
  const awaitingLockFlights = billableFlights.filter(
    (f) => f.currentManifest?.stage === 'STATION_PROVISIONAL'
  );

  const manifestTotal = manifestForm.adultPax + manifestForm.infantPax;
  const amendTotal = amendForm.proposedAdultPax + amendForm.proposedInfantPax;

  return (
    <div className="container mx-auto space-y-6 px-4 py-6">
      <div>
        <h1 className="text-xl font-bold text-navy dark:text-white">
          {isExternal
            ? `${data.user.airlineName} (${data.user.airlineCode}) — Upload Flight Manifests`
            : 'Airline Manifests & 12:00 PM Daily Lock Tracker'}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Airlines upload their daily departure manifest files here (PDF, .txt,
          Excel, CSV, or scan) and confirm final counts before 12:00 PM the next
          day.
        </p>
      </div>

      {/* Prominent Top Quick-Upload Action Card — Impossible to Miss! */}
      {(awaitingUploadFlights.length > 0 && (allowStage1 || allowOnBehalf)) ||
      (awaitingLockFlights.length > 0 && allowStage2) ? (
        <div className="rounded-xl border-2 border-navy/25 bg-gradient-to-r from-navy/[0.06] via-card to-orange/[0.06] p-4 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-navy text-white">
                <UploadCloud className="size-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-navy dark:text-white">
                  {isExternal
                    ? 'Ready to Upload a Flight Manifest?'
                    : 'Flights Waiting for Manifest Upload or Main HQ Lock'}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {awaitingUploadFlights.length > 0
                    ? `${awaitingUploadFlights.length} departed flight(s) waiting for a manifest file.`
                    : ''}{' '}
                  {awaitingLockFlights.length > 0
                    ? `${awaitingLockFlights.length} provisional manifest(s) ready for Main Airline HQ Lock.`
                    : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {awaitingUploadFlights.map((flt) => (
                <Button
                  key={flt.id}
                  size="sm"
                  onClick={() =>
                    openManifestModal(
                      allowStage1 ? 'STAGE1' : 'UPLOAD_ON_BEHALF',
                      flt
                    )
                  }
                  className={
                    allowStage1
                      ? 'h-9 gap-1.5 bg-navy px-4 text-xs font-semibold text-white hover:bg-navy/90'
                      : 'h-9 gap-1.5 bg-orange px-4 text-xs font-semibold text-white hover:bg-orange/90'
                  }
                >
                  <UploadCloud className="size-4" />
                  {allowStage1
                    ? `Upload Manifest — ${flt.flightNumber} (${flt.originIata}→${flt.destinationIata})`
                    : `Upload Emailed File — ${flt.flightNumber}`}
                </Button>
              ))}

              {allowStage2
                ? awaitingLockFlights.map((flt) => (
                    <Button
                      key={flt.id}
                      size="sm"
                      onClick={() => openManifestModal('STAGE2_LOCK', flt)}
                      className="h-9 gap-1.5 bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Lock className="size-3.5" />
                      Confirm &amp; Lock — {flt.flightNumber}
                    </Button>
                  ))
                : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Clear 3-Step Visual Workflow Strip (Generic for Any Airline) */}
      <div className="grid gap-3 rounded-xl border bg-navy/[0.03] p-4 md:grid-cols-3">
        <div className="flex items-start gap-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
            1
          </div>
          <div>
            <div className="text-xs font-semibold text-navy dark:text-white">
              Upload Any Airline Manifest File
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Drop any airline&rsquo;s manifest file (PDF, .txt, Excel, CSV, or
              scan)—supported files auto-fill counts, and any format can be
              entered in seconds.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-bold text-white">
            2
          </div>
          <div>
            <div className="text-xs font-semibold text-navy dark:text-white">
              Main Airline HQ Confirms &amp; Locks
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Record any last-minute self-offloads and lock the final count
              before 12:00 PM next day.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-orange text-xs font-bold text-white">
            3
          </div>
          <div>
            <div className="text-xs font-semibold text-navy dark:text-white">
              Protected After Lock
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Later changes require an updated Final Manifest PDF plus sign-off
              from both Operations and PSC.
            </p>
          </div>
        </div>
      </div>

      {/* Private Airline Banner OR Internal 12 PM Lock Cards */}
      {isExternal ? (
        <Alert className="border-orange/35 bg-orange/5">
          <ShieldCheck className="size-4 text-orange" />
          <AlertTitle className="text-navy dark:text-orange">
            Private Airline Workspace — {data.user.airlineName} (
            {data.user.airlineCode})
          </AlertTitle>
          <AlertDescription className="text-xs">
            You only see <strong>{data.user.airlineName}</strong> departures and
            manifest files. Other commercial airlines cannot view your flights
            or attachments.
          </AlertDescription>
        </Alert>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-navy dark:text-white">
              Daily Airline Confirmation Progress (Cutoff: 12:00 PM Next Day)
            </h2>
            <span className="text-xs text-muted-foreground">
              See which airlines are locked vs. waiting for upload at a glance.
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.resourceSummary.map((item) => (
              <div
                key={item.airlineId}
                className="rounded-xl border bg-card p-4 shadow-2xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge className="bg-navy font-mono text-xs text-white">
                      {item.iataCode}
                    </Badge>
                    <span className="text-sm font-semibold">
                      {item.airlineName}
                    </span>
                  </div>
                  {item.isOnboarded ? (
                    <Badge
                      variant="secondary"
                      className="bg-emerald-100 text-[10px] text-emerald-800"
                    >
                      Direct Portal
                    </Badge>
                  ) : (
                    <Badge
                      variant="secondary"
                      className="bg-amber-100 text-[10px] text-amber-800"
                    >
                      Email Fallback
                    </Badge>
                  )}
                </div>
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    Confirmed &amp; Locked:{' '}
                    <strong className="text-foreground">
                      {item.lockedFlights} of {item.totalBillableFlights}
                    </strong>
                  </span>
                  <span className="font-mono font-semibold text-navy dark:text-sky-300">
                    {item.completionPercent}%
                  </span>
                </div>
                <Progress
                  value={item.completionPercent}
                  className="mt-1.5 h-2"
                />
                {item.missingOrPendingFlights > 0 ? (
                  <p className="mt-2 text-[11px] font-medium text-orange">
                    {item.missingOrPendingFlights} flight waiting for manifest
                    file.
                  </p>
                ) : (
                  <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400">
                    All flights confirmed and locked.
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Commercial Departures Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-2xs">
        <div className="flex items-center justify-between border-b bg-muted/30 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-navy dark:text-white">
              {isExternal
                ? `${data.user.airlineName} Departures`
                : 'Commercial Departures & Uploaded Manifests'}
            </h2>
            <p className="text-xs text-muted-foreground">
              Click <strong>Upload Manifest</strong> on waiting flights, or{' '}
              <strong>View File</strong> on submitted manifests.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/20">
                <TableHead className="text-xs font-semibold uppercase">
                  Flight
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Manifest Status
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Attached Manifest File
                </TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase">
                  Operations Count
                </TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase">
                  Airline Count
                </TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase">
                  Next Step
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {billableFlights.map((f) => {
                const m = f.currentManifest;
                const stage = resolveStage(f);
                const opsTotal = f.opsAdultPax + f.opsInfantPax;
                const airTotal = m ? m.adultPax + m.infantPax : null;
                const prevVersion =
                  f.manifestHistory.length > 1 ? f.manifestHistory[1] : null;
                const docUrl = m
                  ? `/api/documents/${m.attachmentId || m.id}`
                  : null;
                const fileName =
                  m?.attachmentName || `${f.flightNumber}_Manifest.pdf`;

                return (
                  <TableRow key={f.id}>
                    <TableCell>
                      <div className="font-mono text-sm font-bold text-navy dark:text-sky-300">
                        {f.flightNumber}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {f.airline.name} · {f.originIata}→{f.destinationIata} ·{' '}
                        {f.fmDate}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <ManifestStageBadge stage={stage} />
                        {m ? (
                          <span className="text-[11px] text-muted-foreground">
                            Copy #{m.versionNo}
                            {prevVersion
                              ? ` (Updated from ${prevVersion.adultPax + prevVersion.infantPax} → ${airTotal})`
                              : ''}
                          </span>
                        ) : stage === 'OVERDUE_MISSING' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-destructive">
                            <Clock className="size-3" />
                            Overdue ({f.minutesSinceAtd ?? 0} mins past takeoff)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-navy dark:text-sky-300">
                            <Clock className="size-3" />
                            Departed {f.minutesSinceAtd ?? 0} mins ago — ready
                            for upload
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-xs">
                      {m && docUrl ? (
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <FileText className="size-3.5 shrink-0 text-navy dark:text-sky-300" />
                            <span className="max-w-[210px] truncate font-medium">
                              {fileName}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setPreviewDoc({
                                  title: `${f.flightNumber} — Manifest File (Copy #${m.versionNo})`,
                                  fileName,
                                  url: docUrl,
                                })
                              }
                              className="h-6 gap-1 border-navy/25 px-2 text-[11px] text-navy hover:bg-navy/5 dark:text-sky-300"
                            >
                              <Eye className="size-3" />
                              View File
                            </Button>
                            <span className="text-[10px] text-muted-foreground">
                              {m.submissionChannel === 'UPLOAD_ON_BEHALF'
                                ? 'Email Fallback'
                                : 'Airline Portal'}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          No file uploaded yet
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      <div>
                        {f.opsAdultPax} Adult · {f.opsInfantPax} Infant
                      </div>
                      <div className="font-bold">Total: {opsTotal}</div>
                    </TableCell>

                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {m ? (
                        <div>
                          <div>
                            {m.adultPax} Adult · {m.infantPax} Infant{' '}
                            <span className="font-bold">({airTotal})</span>
                          </div>
                          {m.offloadedPax > 0 ? (
                            <Badge className="mt-0.5 bg-orange/15 text-[10px] font-semibold text-orange hover:bg-orange/15">
                              {m.offloadedPax} Self-Offloaded
                            </Badge>
                          ) : null}
                          {m.reportedStatus !== 'DEPARTED' ? (
                            <div className="mt-0.5 text-[10px] font-semibold text-destructive">
                              Airline Reported: {m.reportedStatus}
                            </div>
                          ) : null}
                        </div>
                      ) : (
                        <span
                          className={
                            stage === 'OVERDUE_MISSING'
                              ? 'font-medium text-destructive'
                              : 'font-medium text-navy dark:text-sky-300'
                          }
                        >
                          Waiting for Upload
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {!m && allowStage1 ? (
                          <Button
                            size="sm"
                            onClick={() => openManifestModal('STAGE1', f)}
                            className="h-8 gap-1 bg-navy text-xs text-white hover:bg-navy/90"
                          >
                            <UploadCloud className="size-3.5" />
                            Upload Manifest
                          </Button>
                        ) : null}

                        {!m && allowOnBehalf ? (
                          <Button
                            size="sm"
                            onClick={() =>
                              openManifestModal('UPLOAD_ON_BEHALF', f)
                            }
                            className="h-8 gap-1 bg-orange text-xs text-white hover:bg-orange/90"
                          >
                            <Mail className="size-3.5" />
                            Upload Emailed File
                          </Button>
                        ) : null}

                        {m &&
                        m.stage === 'STATION_PROVISIONAL' &&
                        allowStage2 ? (
                          <Button
                            size="sm"
                            onClick={() => openManifestModal('STAGE2_LOCK', f)}
                            className="h-8 gap-1 bg-navy text-xs text-white hover:bg-navy/90"
                          >
                            <Lock className="size-3.5" />
                            Confirm &amp; Lock Final
                          </Button>
                        ) : null}

                        {m &&
                        m.stage === 'MAIN_AIRLINE_LOCKED' &&
                        allowAmendReq ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openAmendmentModal(f)}
                            className="h-8 gap-1 border-navy/25 text-xs text-navy hover:bg-navy/5 dark:text-white"
                          >
                            <FileWarning className="size-3.5" />
                            Request Correction
                          </Button>
                        ) : null}

                        {m && m.stage === 'AMENDMENT_PENDING' ? (
                          <Badge className="bg-amber-100 text-[11px] text-amber-800 hover:bg-amber-100">
                            Waiting for Ops &amp; PSC Approval
                          </Badge>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Post-Lock Correction Approval Queue */}
      <div className="rounded-xl border bg-card p-4 shadow-2xs">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-navy dark:text-white">
              Post-Lock Manifest Correction Requests
            </h2>
            <p className="text-xs text-muted-foreground">
              Once locked, changes only take effect after a Final Manifest PDF
              is attached and both Operations and PSC approve.
            </p>
          </div>
          <Badge variant="outline" className="text-xs">
            {data.amendments.length} request(s)
          </Badge>
        </div>

        {data.amendments.length === 0 ? (
          <div className="mt-3 rounded-lg border border-dashed bg-muted/20 p-5 text-center text-xs text-muted-foreground">
            No pending correction requests. Click{' '}
            <strong>&ldquo;Request Correction&rdquo;</strong> on any locked
            flight above to submit one for Operations and PSC approval.
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {data.amendments.map((amd) => {
              const flight = data.flights.find((f) => f.id === amd.flightId);
              const amdPdfUrl = amd.proofPdfId
                ? `/api/documents/${amd.proofPdfId}`
                : null;
              return (
                <div
                  key={amd.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-navy dark:text-sky-300">
                        {flight?.flightNumber || amd.flightId}
                      </span>
                      <Badge variant="secondary" className="text-[11px]">
                        {REASON_LABELS[amd.reasonCode]}
                      </Badge>
                      <Badge
                        className={
                          amd.status === 'APPROVED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : amd.status === 'REJECTED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-800'
                        }
                      >
                        {amd.status === 'PENDING_DUAL_APPROVAL'
                          ? 'Needs Ops + PSC Approval'
                          : amd.status === 'APPROVED'
                            ? 'Approved & Updated'
                            : 'Declined'}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Requested Counts:{' '}
                      <strong className="text-foreground">
                        {amd.proposedAdultPax} Adult · {amd.proposedInfantPax}{' '}
                        Infant · {amd.proposedExemptPax} Exempt (
                        {amd.proposedOffloadedPax} Self-Offloaded)
                      </strong>
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span>{amd.reasonNotes}</span>
                      {amdPdfUrl ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setPreviewDoc({
                              title: `${flight?.flightNumber || ''} — Supporting Final Manifest PDF`,
                              fileName: amd.proofPdfName,
                              url: amdPdfUrl,
                            })
                          }
                          className="h-6 gap-1 px-2 text-[11px] text-navy dark:text-sky-300"
                        >
                          <Eye className="size-3" />
                          View PDF ({amd.proofPdfName})
                        </Button>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          PDF: {amd.proofPdfName}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                      <span
                        className={
                          amd.opsApprovedAt
                            ? 'inline-flex items-center gap-1 font-medium text-emerald-700'
                            : 'inline-flex items-center gap-1 text-muted-foreground'
                        }
                      >
                        <ShieldCheck className="size-3.5" />
                        Operations:{' '}
                        {amd.opsApprovedByName || 'Waiting for sign-off'}
                      </span>
                      <span>·</span>
                      <span
                        className={
                          amd.pscApprovedAt
                            ? 'inline-flex items-center gap-1 font-medium text-emerald-700'
                            : 'inline-flex items-center gap-1 text-muted-foreground'
                        }
                      >
                        <FileCheck2 className="size-3.5" />
                        PSC: {amd.pscApprovedByName || 'Waiting for sign-off'}
                      </span>
                    </div>
                  </div>

                  {amd.status === 'PENDING_DUAL_APPROVAL' ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {allowOpsApprove && !amd.opsApprovedAt ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            void handleAmendmentDecision(amd.id, 'APPROVE_OPS')
                          }
                          className="h-8 gap-1 bg-navy text-xs text-white hover:bg-navy/90"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Approve (Operations)
                        </Button>
                      ) : null}
                      {allowPscApprove && !amd.pscApprovedAt ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            void handleAmendmentDecision(amd.id, 'APPROVE_PSC')
                          }
                          className="h-8 gap-1 bg-emerald-700 text-xs text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="size-3.5" />
                          Approve (PSC)
                        </Button>
                      ) : null}
                      {allowOpsApprove || allowPscApprove ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void handleAmendmentDecision(amd.id, 'REJECT')
                          }
                          className="h-8 gap-1 text-xs text-destructive"
                        >
                          <XCircle className="size-3.5" />
                          Decline
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Stage 1 / Upload Emailed File / Stage 2 HQ Lock Dialog */}
      <Dialog
        open={Boolean(modal && modal.type !== 'AMENDMENT')}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {modal && modal.type !== 'AMENDMENT' ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-navy dark:text-white">
                  {modal.type === 'STAGE2_LOCK'
                    ? `Confirm & Lock Final Manifest — ${modal.flight.flightNumber}`
                    : modal.type === 'UPLOAD_ON_BEHALF'
                      ? `Upload Emailed Manifest — ${modal.flight.flightNumber}`
                      : `Upload Departure Manifest — ${modal.flight.flightNumber}`}
                </DialogTitle>
                <DialogDescription>
                  {modal.type === 'STAGE2_LOCK'
                    ? 'Review the final passenger counts and any last-minute self-offloads, then click Confirm & Lock.'
                    : 'Attach your airline manifest file (PDF, .txt, Excel, CSV, or scan) and confirm the passenger counts below.'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4 py-2">
                <PdfDropzone
                  label="Airline Manifest File"
                  required
                  allowTxt
                  expectedFlightNumber={modal.flight.flightNumber}
                  value={manifestFile}
                  onChange={setManifestFile}
                  onParsed={applyParsedToManifestForm}
                  sampleFlightNumber={modal.flight.flightNumber}
                  sampleAirlineName={modal.flight.airline.name}
                  sampleAirlineCode={modal.flight.airline.iataCode}
                  sampleRoute={`${modal.flight.originIata} → ${modal.flight.destinationIata}`}
                  sampleAdult={modal.flight.opsAdultPax}
                  sampleInfant={modal.flight.opsInfantPax}
                />

                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-navy dark:text-white">
                      Passenger Counts (Review or Edit)
                    </span>
                    <Badge
                      variant="secondary"
                      className="bg-navy/10 font-mono text-xs font-bold text-navy dark:text-sky-200"
                    >
                      Total Boarded: {manifestTotal}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Adults</Label>
                      <Input
                        type="number"
                        min={0}
                        value={manifestForm.adultPax}
                        onChange={(e) =>
                          setManifestForm((p) => ({
                            ...p,
                            adultPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Infants</Label>
                      <Input
                        type="number"
                        min={0}
                        value={manifestForm.infantPax}
                        onChange={(e) =>
                          setManifestForm((p) => ({
                            ...p,
                            infantPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Exempted</Label>
                      <Input
                        type="number"
                        min={0}
                        value={manifestForm.exemptPax}
                        onChange={(e) =>
                          setManifestForm((p) => ({
                            ...p,
                            exemptPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>

                {modal.type === 'STAGE2_LOCK' ? (
                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-orange/30 bg-orange/5 p-3">
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Self-Offloaded Passengers
                      </Label>
                      <Input
                        type="number"
                        min={0}
                        value={manifestForm.offloadedPax}
                        onChange={(e) =>
                          setManifestForm((p) => ({
                            ...p,
                            offloadedPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Flight Status</Label>
                      <Select
                        value={manifestForm.reportedStatus}
                        onValueChange={(v) =>
                          setManifestForm((p) => ({
                            ...p,
                            reportedStatus: v as ReportedFlightStatus,
                          }))
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="DEPARTED">Departed</SelectItem>
                          <SelectItem value="DIVERTED">Diverted</SelectItem>
                          <SelectItem value="CANCELLED">Cancelled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2 space-y-1">
                      <Label className="text-xs">
                        Self-Offload Note (Optional)
                      </Label>
                      <Input
                        placeholder="e.g. 2 passengers self-offloaded at gate due to emergency"
                        value={manifestForm.offloadReason}
                        onChange={(e) =>
                          setManifestForm((p) => ({
                            ...p,
                            offloadReason: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>
                ) : null}

                {modal.type === 'UPLOAD_ON_BEHALF' ? (
                  <div className="space-y-1">
                    <Label className="text-xs">
                      Email Reference (Sender / Subject)
                    </Label>
                    <Input
                      value={manifestForm.emailReference}
                      onChange={(e) =>
                        setManifestForm((p) => ({
                          ...p,
                          emailReference: e.target.value,
                        }))
                      }
                    />
                  </div>
                ) : null}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={submitting}
                  onClick={() => void handleSubmitManifest()}
                  className={
                    modal.type === 'STAGE2_LOCK'
                      ? 'bg-navy text-white hover:bg-navy/90'
                      : 'bg-orange text-white hover:bg-orange/90'
                  }
                >
                  {modal.type === 'STAGE2_LOCK'
                    ? 'Confirm & Lock Manifest'
                    : 'Submit Manifest'}
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Post-Lock Correction Request Dialog */}
      <Dialog
        open={Boolean(modal && modal.type === 'AMENDMENT')}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          {modal && modal.type === 'AMENDMENT' ? (
            <>
              <DialogHeader>
                <DialogTitle className="text-navy dark:text-white">
                  Request Post-Lock Correction — {modal.flight.flightNumber}
                </DialogTitle>
                <DialogDescription>
                  Attach the updated Final Flight Manifest PDF—official counts
                  only change once Operations and PSC approve.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <PdfDropzone
                  label="Supporting Final Flight Manifest PDF"
                  required
                  allowTxt={false}
                  expectedFlightNumber={modal.flight.flightNumber}
                  value={amendPdf}
                  onChange={setAmendPdf}
                  onParsed={applyParsedToAmendForm}
                  sampleFlightNumber={modal.flight.flightNumber}
                  sampleAirlineName={modal.flight.airline.name}
                  sampleAirlineCode={modal.flight.airline.iataCode}
                  sampleRoute={`${modal.flight.originIata} → ${modal.flight.destinationIata}`}
                  sampleAdult={modal.flight.opsAdultPax}
                  sampleInfant={modal.flight.opsInfantPax}
                  helperText="Official Final Manifest PDF is required for all post-lock corrections."
                />

                <div className="space-y-1">
                  <Label className="text-xs">Reason for Correction</Label>
                  <Select
                    value={amendForm.reasonCode}
                    onValueChange={(v) =>
                      setAmendForm((p) => ({
                        ...p,
                        reasonCode: v as AmendmentReasonCode,
                      }))
                    }
                  >
                    <SelectTrigger className="h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        Object.keys(REASON_LABELS) as AmendmentReasonCode[]
                      ).map((code) => (
                        <SelectItem key={code} value={code}>
                          {REASON_LABELS[code]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="rounded-lg border bg-muted/20 p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-navy dark:text-white">
                      Corrected Passenger Counts
                    </span>
                    <Badge
                      variant="secondary"
                      className="bg-navy/10 font-mono text-xs font-bold text-navy dark:text-sky-200"
                    >
                      New Total: {amendTotal}
                    </Badge>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Adults</Label>
                      <Input
                        type="number"
                        min={0}
                        value={amendForm.proposedAdultPax}
                        onChange={(e) =>
                          setAmendForm((p) => ({
                            ...p,
                            proposedAdultPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Infants</Label>
                      <Input
                        type="number"
                        min={0}
                        value={amendForm.proposedInfantPax}
                        onChange={(e) =>
                          setAmendForm((p) => ({
                            ...p,
                            proposedInfantPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Exempt</Label>
                      <Input
                        type="number"
                        min={0}
                        value={amendForm.proposedExemptPax}
                        onChange={(e) =>
                          setAmendForm((p) => ({
                            ...p,
                            proposedExemptPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Offloaded</Label>
                      <Input
                        type="number"
                        min={0}
                        value={amendForm.proposedOffloadedPax}
                        onChange={(e) =>
                          setAmendForm((p) => ({
                            ...p,
                            proposedOffloadedPax: Number(e.target.value) || 0,
                          }))
                        }
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Explanation for Reviewers</Label>
                  <Textarea
                    rows={3}
                    placeholder="Briefly explain what changed on the Final Manifest PDF..."
                    value={amendForm.reasonNotes}
                    onChange={(e) =>
                      setAmendForm((p) => ({
                        ...p,
                        reasonNotes: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setModal(null)}>
                  Cancel
                </Button>
                <Button
                  disabled={submitting}
                  onClick={() => void handleSubmitAmendment()}
                  className="bg-navy text-white hover:bg-navy/90"
                >
                  Send for Ops &amp; PSC Approval
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Universal Manifest File Viewer Modal */}
      <ManifestPreviewDialog
        preview={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
