'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  MoonStar,
  PlaneTakeoff,
  Plus,
  RefreshCw,
  Search,
  Upload,
  Users,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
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
import { KpiCard } from '@/components/modules/shared/kpi-card';
import {
  ManifestStageBadge,
  OpsStatusBadge,
} from '@/components/modules/shared/status-badges';
import { useFmpData } from '@/hooks/use-fmp-data';
import { canEditFmGrid, canImportSchedule } from '@/lib/domain/rbac';
import type { EnrichedFlight, OpsFlightStatus } from '@/lib/domain/types';

const SAMPLE_CSV = `flightNumber,airlineCode,destinationIata,facilityCode,categoryCode,bayNumber,checkInStartUtc,stdUtc,opsAdultPax,opsInfantPax
PR2835,PR,DVO,MTB,COMMERCIAL,B07,2026-12-01T02:00:00.000Z,2026-12-01T04:15:00.000Z,148,2
GA-9012,GA,SIN,AIR_MABUHAY,FERRY_GA,GA-04,2026-12-01T03:00:00.000Z,2026-12-01T05:00:00.000Z,4,0`;

/** Convert a Philippine Time (UTC+08:00) datetime-local string into ISO UTC. */
function phtLocalToUtcIso(localValue: string): string {
  if (!localValue) return new Date().toISOString();
  const normalized = localValue.length === 16 ? `${localValue}:00` : localValue;
  return new Date(`${normalized}+08:00`).toISOString();
}

export function FmGridModule() {
  const { data, isLoading, refresh } = useFmpData();

  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [billableFilter, setBillableFilter] = useState('ALL');

  const [editingFlight, setEditingFlight] = useState<EnrichedFlight | null>(
    null
  );
  const [editForm, setEditForm] = useState({
    rowVersion: 1,
    facilityId: '',
    categoryId: '',
    bayNumber: '',
    tailNumber: '',
    opsStatus: 'DEPARTED' as OpsFlightStatus,
    opsAdultPax: 0,
    opsInfantPax: 0,
    opsExemptPax: 0,
    remarks: '',
  });
  const [conflictLatest, setConflictLatest] = useState<EnrichedFlight | null>(
    null
  );
  const [isSaving, setIsSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    flightNumber: '',
    airlineId: 'air-ga',
    facilityId: 'fac-air-mabuhay',
    categoryId: 'cat-ferry-ga',
    aircraftType: 'Bombardier Global 7500',
    tailNumber: 'RP-C8801',
    destinationIata: 'SIN',
    bayNumber: 'GA-03',
    checkInLocalPht: '2026-11-30T22:45',
    takeoffLocalPht: '2026-12-01T00:20',
    opsStatus: 'DEPARTED' as OpsFlightStatus,
    opsAdultPax: 6,
    opsInfantPax: 0,
    opsExemptPax: 0,
    isGaAdvisory: true,
    remarks: 'General Aviation Flight Advisory entered by Operations',
  });

  const [importOpen, setImportOpen] = useState(false);
  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [showRawCsv, setShowRawCsv] = useState(false);
  const csvFileInputRef = useRef<HTMLInputElement>(null);

  const csvPreviewRows = useMemo(() => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    return lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim());
      return {
        flightNumber: cols[0] || '—',
        airlineCode: cols[1] || '—',
        destination: cols[2] || '—',
        facility: cols[3] || 'MTB',
        category: cols[4] || 'COMMERCIAL',
        bay: cols[5] || '—',
        adults: Number.parseInt(cols[8] || '0', 10) || 0,
        infants: Number.parseInt(cols[9] || '0', 10) || 0,
      };
    });
  }, [csvText]);

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CRK_Daily_Flight_Schedule_Sample.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const openEditDrawer = (flight: EnrichedFlight) => {
    setEditingFlight(flight);
    setConflictLatest(null);
    setEditForm({
      rowVersion: flight.rowVersion,
      facilityId: flight.facilityId,
      categoryId: flight.categoryId,
      bayNumber: flight.bayNumber,
      tailNumber: flight.tailNumber,
      opsStatus: flight.opsStatus,
      opsAdultPax: flight.opsAdultPax,
      opsInfantPax: flight.opsInfantPax,
      opsExemptPax: flight.opsExemptPax,
      remarks: flight.remarks,
    });
  };

  const filteredFlights = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.flights.filter((f) => {
      if (facilityFilter !== 'ALL' && f.facility.code !== facilityFilter) {
        return false;
      }
      if (billableFilter === 'BILLABLE' && !f.isPscBillable) return false;
      if (billableFilter === 'NON_PSC' && f.isPscBillable) return false;
      if (billableFilter === 'CROSSOVER' && !f.isCrossoverDay) return false;
      if (!q) return true;
      return (
        f.flightNumber.toLowerCase().includes(q) ||
        f.airline.name.toLowerCase().includes(q) ||
        f.airline.iataCode.toLowerCase().includes(q) ||
        f.destinationIata.toLowerCase().includes(q) ||
        f.bayNumber.toLowerCase().includes(q) ||
        f.facility.name.toLowerCase().includes(q)
      );
    });
  }, [data, search, facilityFilter, billableFilter]);

  const handleSaveEdit = async (simulateTeammateEdit = false) => {
    if (!editingFlight) return;
    setIsSaving(true);
    setConflictLatest(null);
    try {
      if (simulateTeammateEdit) {
        await fetch(`/api/flights/${editingFlight.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            rowVersion: editForm.rowVersion,
            bayNumber:
              editForm.bayNumber === 'B14' ? 'B15' : `${editForm.bayNumber}-A`,
            remarks: `${editForm.remarks} [Updated by Airside Operations]`,
          }),
        });
      }

      const res = await fetch(`/api/flights/${editingFlight.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(editForm),
      });

      const body = await res.json();
      if (res.status === 409 && body.latestFlight) {
        setConflictLatest(body.latestFlight as EnrichedFlight);
        toast.warning(
          'A teammate updated this flight a moment ago—your save paused so nothing is overwritten.'
        );
        await refresh();
        return;
      }

      if (!res.ok) {
        throw new Error(body.error || 'Could not save flight update');
      }

      toast.success(`Saved changes for ${editingFlight.flightNumber}.`);
      setEditingFlight(null);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateFlight = async () => {
    if (!createForm.flightNumber.trim()) {
      toast.error('Please enter a flight number.');
      return;
    }
    try {
      const checkInStartUtc = phtLocalToUtcIso(createForm.checkInLocalPht);
      const stdUtc = phtLocalToUtcIso(createForm.takeoffLocalPht);
      const res = await fetch('/api/flights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          flightNumber: createForm.flightNumber,
          airlineId: createForm.airlineId,
          facilityId: createForm.facilityId,
          categoryId: createForm.categoryId,
          aircraftType: createForm.aircraftType,
          tailNumber: createForm.tailNumber,
          destinationIata: createForm.destinationIata,
          bayNumber: createForm.bayNumber,
          checkInStartUtc,
          stdUtc,
          atdUtc: stdUtc,
          opsStatus: createForm.opsStatus,
          opsAdultPax: createForm.opsAdultPax,
          opsInfantPax: createForm.opsInfantPax,
          opsExemptPax: createForm.opsExemptPax,
          isGaAdvisory: createForm.isGaAdvisory,
          remarks: createForm.remarks,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not add flight');
      toast.success(
        `Added ${body.flight.flightNumber} (${body.flight.isPscBillable ? 'PSC Billable' : 'Lease / Non-PSC'}).`
      );
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Create failed');
    }
  };

  const handleCsvImport = async () => {
    try {
      const res = await fetch('/api/flights/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ csvText }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Import failed');
      toast.success(
        `Imported ${body.created.length} flight(s): ${body.created.join(', ') || 'none'}${body.errors.length ? ` (${body.errors.length} already existed)` : ''}`
      );
      setImportOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed');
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

  const userCanEdit = canEditFmGrid(data.user.role);
  const userCanImport = canImportSchedule(data.user.role);

  const totalFlights = data.flights.length;
  const pscBillableCount = data.flights.filter((f) => f.isPscBillable).length;
  const crossoverCount = data.flights.filter((f) => f.isCrossoverDay).length;
  const nonPscCount = data.flights.filter((f) => !f.isPscBillable).length;
  const openVarFlights = data.flights.filter((f) =>
    f.variances.some(
      (v) => v.status === 'OPEN' || v.status === 'DISPUTE_PENDING_FINANCE'
    )
  ).length;

  return (
    <div className="container mx-auto space-y-5 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy dark:text-white">
            Daily Flight Monitoring (FM)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            One live flight sheet shared by Airside and Operations Planning—no
            duplicate encoding and no more Excel &ldquo;Read-Only&rdquo; locks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            className="gap-1.5"
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
          {userCanImport ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setImportOpen(true)}
              className="gap-1.5 border-navy/25 text-navy hover:bg-navy/5 dark:text-white"
            >
              <Upload className="size-3.5" />
              Import Daily Schedule
            </Button>
          ) : null}
          {userCanEdit ? (
            <Button
              size="sm"
              onClick={() => setCreateOpen(true)}
              className="gap-1.5 bg-navy text-white hover:bg-navy/90"
            >
              <Plus className="size-3.5" />
              Add Flight / GA Advisory
            </Button>
          ) : null}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard
          label="Total Departures"
          value={totalFlights}
          sub="Live daily flight list"
          icon={PlaneTakeoff}
          accent="default"
          delay={0}
        />
        <KpiCard
          label="PSC Billable (MTB)"
          value={pscBillableCount}
          sub="Commercial terminal flights"
          icon={CheckCircle2}
          accent="success"
          delay={0.04}
        />
        <KpiCard
          label="Midnight Crossovers"
          value={crossoverCount}
          sub="Auto-flagged by takeoff time"
          icon={MoonStar}
          accent="orange"
          delay={0.08}
        />
        <KpiCard
          label="Lease / GA Flights"
          value={nonPscCount}
          sub="Air Mabuhay & Alphaland"
          icon={Building2}
          accent="default"
          delay={0.12}
        />
        <KpiCard
          label="Needs Attention"
          value={openVarFlights}
          sub="Count or status mismatch"
          icon={AlertTriangle}
          accent={openVarFlights > 0 ? 'danger' : 'success'}
          delay={0.16}
        />
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Search flight, airline, route, bay..."
              className="h-9 w-64 pl-8 text-sm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <Select value={facilityFilter} onValueChange={setFacilityFilter}>
            <SelectTrigger className="h-9 w-48 text-xs">
              <SelectValue placeholder="All Facilities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Terminals / Facilities</SelectItem>
              {data.masterData.facilities.map((fac) => (
                <SelectItem key={fac.id} value={fac.code}>
                  {fac.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={billableFilter} onValueChange={setBillableFilter}>
            <SelectTrigger className="h-9 w-44 text-xs">
              <SelectValue placeholder="All Flights" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">All Flights</SelectItem>
              <SelectItem value="BILLABLE">PSC Billable Only</SelectItem>
              <SelectItem value="NON_PSC">Lease / GA Only</SelectItem>
              <SelectItem value="CROSSOVER">Midnight Crossovers</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <p className="text-xs text-muted-foreground">
          {userCanEdit
            ? 'Click any flight row to update bay, status, or passenger counts.'
            : 'View-only mode for your department.'}
        </p>
      </div>

      {/* FM Table */}
      <div className="overflow-hidden rounded-xl border bg-card shadow-2xs">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/40">
                <TableHead className="text-xs font-semibold uppercase">
                  Flight &amp; Date
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Airline &amp; Route
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Facility &amp; Flight Type
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Bay / Aircraft
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Flight Status
                </TableHead>
                <TableHead className="text-right text-xs font-semibold uppercase">
                  Ops Pax (Adult / Infant)
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Billing &amp; Crossover
                </TableHead>
                <TableHead className="text-xs font-semibold uppercase">
                  Airline Manifest
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredFlights.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    No flights match your filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredFlights.map((flight) => {
                  const opsTotal = flight.opsAdultPax + flight.opsInfantPax;
                  return (
                    <TableRow
                      key={flight.id}
                      onClick={() => openEditDrawer(flight)}
                      className="cursor-pointer transition-colors hover:bg-navy/[0.03] dark:hover:bg-white/[0.03]"
                    >
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-sm font-bold text-navy dark:text-sky-300">
                            {flight.flightNumber}
                          </span>
                          {flight.isGaAdvisory ? (
                            <Badge
                              variant="secondary"
                              className="h-4 border border-slate-200 bg-slate-100 px-1 text-[10px] text-slate-700"
                            >
                              GA Advisory
                            </Badge>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-muted-foreground tabular-nums">
                          Takeoff: {flight.fmDate} · Rev: {flight.revenueMonth}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="text-sm font-medium">
                          {flight.airline.name}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {flight.originIata} → {flight.destinationIata}
                        </div>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge
                            variant="secondary"
                            className={
                              flight.facility.isLeaseRevenueShare
                                ? 'border border-amber-200 bg-amber-50 text-[11px] text-amber-800'
                                : 'border border-navy/20 bg-navy/10 text-[11px] text-navy dark:text-sky-200'
                            }
                          >
                            {flight.facility.code === 'AIR_MABUHAY'
                              ? 'Air Mabuhay'
                              : flight.facility.code}
                          </Badge>
                          <Badge
                            variant="outline"
                            className="text-[11px] font-normal"
                          >
                            {flight.category.label}
                          </Badge>
                        </div>
                      </TableCell>

                      <TableCell className="text-xs">
                        <div className="font-semibold">
                          Bay {flight.bayNumber}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">
                          {flight.tailNumber}
                        </div>
                      </TableCell>

                      <TableCell>
                        <OpsStatusBadge status={flight.opsStatus} />
                      </TableCell>

                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        <span className="text-muted-foreground">
                          {flight.opsAdultPax}A / {flight.opsInfantPax}I ={' '}
                        </span>
                        <span className="text-sm font-bold text-foreground">
                          {opsTotal}
                        </span>
                      </TableCell>

                      <TableCell>
                        <div className="flex flex-col gap-1">
                          {flight.isPscBillable ? (
                            <Badge className="w-fit bg-emerald-100 text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100">
                              PSC Billable
                            </Badge>
                          ) : (
                            <Badge
                              variant="secondary"
                              className="w-fit border border-slate-200 bg-slate-100 text-[10px] text-slate-700"
                            >
                              Lease / Non-PSC
                            </Badge>
                          )}
                          {flight.isCrossoverDay ? (
                            <Badge className="w-fit gap-1 bg-orange/15 text-[10px] font-semibold text-orange hover:bg-orange/15">
                              <MoonStar className="size-2.5" />
                              Crossover (Rev {flight.revenueMonth})
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>

                      <TableCell>
                        {flight.isPscBillable ? (
                          <ManifestStageBadge
                            stage={
                              flight.currentManifest?.stage ??
                              (flight.variances.some(
                                (v) => v.ruleCode === 'MISSING_MANIFEST'
                              )
                                ? 'OVERDUE_MISSING'
                                : 'PENDING_MANIFEST')
                            }
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Lease Share
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Inline Edit Drawer */}
      <Sheet
        open={Boolean(editingFlight)}
        onOpenChange={(open) => {
          if (!open) {
            setEditingFlight(null);
            setConflictLatest(null);
          }
        }}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          {editingFlight ? (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 text-navy dark:text-white">
                  <span>Update Flight — {editingFlight.flightNumber}</span>
                  <Badge variant="outline" className="text-[11px] font-normal">
                    Live Multi-User Sync
                  </Badge>
                </SheetTitle>
                <SheetDescription>
                  {editingFlight.airline.name} · {editingFlight.originIata} →{' '}
                  {editingFlight.destinationIata} · Takeoff{' '}
                  {editingFlight.fmDate} (Revenue Month:{' '}
                  {editingFlight.revenueMonth})
                </SheetDescription>
              </SheetHeader>

              <div className="space-y-4 px-4 py-2">
                {conflictLatest ? (
                  <Alert variant="destructive">
                    <AlertTriangle className="size-4" />
                    <AlertTitle>
                      Updated by a Teammate While You Were Editing
                    </AlertTitle>
                    <AlertDescription className="space-y-2 text-xs">
                      <p>
                        Another team member just saved changes to{' '}
                        <strong>{conflictLatest.flightNumber}</strong> (Bay{' '}
                        <strong>{conflictLatest.bayNumber}</strong>, Total Pax:{' '}
                        <strong>
                          {conflictLatest.opsAdultPax +
                            conflictLatest.opsInfantPax}
                        </strong>
                        ). Your save was paused so nobody’s work gets
                        accidentally overwritten.
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditDrawer(conflictLatest)}
                      >
                        Load Teammate&rsquo;s Latest Update
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : null}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Terminal / Facility</Label>
                    <Select
                      disabled={!userCanEdit}
                      value={editForm.facilityId}
                      onValueChange={(v) =>
                        setEditForm((prev) => ({ ...prev, facilityId: v }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {data.masterData.facilities.map((fac) => (
                          <SelectItem key={fac.id} value={fac.id}>
                            {fac.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">Flight Type</Label>
                    <Select
                      disabled={!userCanEdit}
                      value={editForm.categoryId}
                      onValueChange={(v) =>
                        setEditForm((prev) => ({ ...prev, categoryId: v }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {data.masterData.categories.map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Bay</Label>
                    <Input
                      disabled={!userCanEdit}
                      value={editForm.bayNumber}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          bayNumber: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Aircraft Tail</Label>
                    <Input
                      disabled={!userCanEdit}
                      value={editForm.tailNumber}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          tailNumber: e.target.value,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Flight Status</Label>
                    <Select
                      disabled={!userCanEdit}
                      value={editForm.opsStatus}
                      onValueChange={(v) =>
                        setEditForm((p) => ({
                          ...p,
                          opsStatus: v as OpsFlightStatus,
                        }))
                      }
                    >
                      <SelectTrigger className="h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(
                          [
                            'SCHEDULED',
                            'BOARDING',
                            'DEPARTED',
                            'DIVERTED',
                            'CANCELLED',
                            'RETURN_TO_BAY',
                          ] as const
                        ).map((st) => (
                          <SelectItem key={st} value={st}>
                            {st.replaceAll('_', ' ')}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 rounded-lg border bg-muted/30 p-3">
                  <div className="space-y-1">
                    <Label className="text-xs">Adults</Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!userCanEdit}
                      value={editForm.opsAdultPax}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          opsAdultPax: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Infants</Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!userCanEdit}
                      value={editForm.opsInfantPax}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          opsInfantPax: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Exempt</Label>
                    <Input
                      type="number"
                      min={0}
                      disabled={!userCanEdit}
                      value={editForm.opsExemptPax}
                      onChange={(e) =>
                        setEditForm((p) => ({
                          ...p,
                          opsExemptPax: Number(e.target.value) || 0,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Remarks</Label>
                  <Textarea
                    rows={3}
                    disabled={!userCanEdit}
                    value={editForm.remarks}
                    onChange={(e) =>
                      setEditForm((p) => ({ ...p, remarks: e.target.value }))
                    }
                  />
                </div>

                {editingFlight.inlineCrossoverRemark ? (
                  <div className="rounded-lg border border-orange/30 bg-orange/5 p-3 text-xs text-navy dark:text-orange">
                    <div className="font-semibold">
                      Automatic Midnight Crossover Note
                    </div>
                    <p className="mt-0.5">
                      {editingFlight.inlineCrossoverRemark}
                    </p>
                  </div>
                ) : null}
              </div>

              <SheetFooter className="flex flex-col gap-2 sm:flex-col">
                {userCanEdit ? (
                  <>
                    <Button
                      disabled={isSaving}
                      onClick={() => void handleSaveEdit(false)}
                      className="w-full bg-navy text-white hover:bg-navy/90"
                    >
                      Save Flight Update
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={isSaving}
                      onClick={() => void handleSaveEdit(true)}
                      className="w-full gap-1.5 border-orange/40 text-orange hover:bg-orange/10"
                    >
                      <Users className="size-3.5" />
                      Demo: Simulate Two Staff Editing Same Flight
                    </Button>
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Only Airside Operations and Operations Planning can update
                    FM rows.
                  </p>
                )}
              </SheetFooter>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {/* Add Flight / GA Advisory Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-navy dark:text-white">
              Add Flight or GA Flight Advisory
            </DialogTitle>
            <DialogDescription>
              Midnight crossovers and PSC billing eligibility are calculated
              automatically from your dates, facility, and flight type.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">Flight Number</Label>
                <Input
                  placeholder="e.g. GA-9050 or SQ917"
                  value={createForm.flightNumber}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      flightNumber: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Destination (3-Letter Code)</Label>
                <Input
                  placeholder="SIN"
                  value={createForm.destinationIata}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      destinationIata: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Airline / Operator</Label>
                <Select
                  value={createForm.airlineId}
                  onValueChange={(v) =>
                    setCreateForm((p) => ({ ...p, airlineId: v }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data.masterData.airlines.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.iataCode} — {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Facility</Label>
                <Select
                  value={createForm.facilityId}
                  onValueChange={(v) =>
                    setCreateForm((p) => ({ ...p, facilityId: v }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data.masterData.facilities.map((fac) => (
                      <SelectItem key={fac.id} value={fac.id}>
                        {fac.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Flight Type</Label>
                <Select
                  value={createForm.categoryId}
                  onValueChange={(v) =>
                    setCreateForm((p) => ({ ...p, categoryId: v }))
                  }
                >
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {data.masterData.categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs">
                  Check-In Date &amp; Time (PHT)
                </Label>
                <Input
                  type="datetime-local"
                  className="text-xs"
                  value={createForm.checkInLocalPht}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      checkInLocalPht: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Takeoff Date &amp; Time (PHT)</Label>
                <Input
                  type="datetime-local"
                  className="text-xs"
                  value={createForm.takeoffLocalPht}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      takeoffLocalPht: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Adults</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.opsAdultPax}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      opsAdultPax: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Infants</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.opsInfantPax}
                  onChange={(e) =>
                    setCreateForm((p) => ({
                      ...p,
                      opsInfantPax: Number(e.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Bay</Label>
                <Input
                  value={createForm.bayNumber}
                  onChange={(e) =>
                    setCreateForm((p) => ({ ...p, bayNumber: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void handleCreateFlight()}
              className="bg-navy text-white hover:bg-navy/90"
            >
              Add Flight
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Daily Schedule Import Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-navy dark:text-white">
              <FileSpreadsheet className="size-4 text-orange" />
              Import Daily Flight Schedule
            </DialogTitle>
            <DialogDescription>
              Upload Operations&rsquo; daily CSV schedule file (or use the
              sample below) to add multiple flights at once.
            </DialogDescription>
          </DialogHeader>

          <div className="min-w-0 space-y-3">
            {/* CSV File Picker & Template Download */}
            <input
              ref={csvFileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                file.text().then((txt) => {
                  setCsvText(txt);
                  toast.success(`Loaded ${file.name}`);
                });
                e.target.value = '';
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed bg-muted/20 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => csvFileInputRef.current?.click()}
                  className="h-8 gap-1.5 border-navy/30 text-xs text-navy dark:text-white"
                >
                  <Upload className="size-3.5" />
                  Choose .csv File
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={handleDownloadSampleCsv}
                  className="h-8 gap-1 text-xs text-navy dark:text-sky-300"
                >
                  <Download className="size-3.5" />
                  Download Sample CSV
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setShowRawCsv((prev) => !prev)}
                className="h-8 text-xs text-muted-foreground"
              >
                {showRawCsv ? 'Hide Raw CSV' : 'Edit Raw CSV'}
              </Button>
            </div>

            {/* Clean Human-Readable Preview Table */}
            <div className="overflow-hidden rounded-lg border">
              <div className="flex items-center justify-between border-b bg-muted/30 px-3 py-2 text-xs">
                <span className="font-semibold text-navy dark:text-white">
                  Flights Ready to Import ({csvPreviewRows.length})
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Clock className="size-3" /> Duplicate flights are skipped
                </span>
              </div>
              <div className="max-h-48 overflow-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-[11px]">Flight</TableHead>
                      <TableHead className="text-[11px]">Route</TableHead>
                      <TableHead className="text-[11px]">Facility</TableHead>
                      <TableHead className="text-[11px]">Type</TableHead>
                      <TableHead className="text-[11px]">Bay</TableHead>
                      <TableHead className="text-right text-[11px]">
                        Pax (A/I)
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {csvPreviewRows.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="py-4 text-center text-xs text-muted-foreground"
                        >
                          No flight rows loaded yet. Choose a CSV file or load
                          the sample schedule.
                        </TableCell>
                      </TableRow>
                    ) : (
                      csvPreviewRows.map((row, idx) => (
                        <TableRow key={`${row.flightNumber}-${idx}`}>
                          <TableCell className="font-mono text-xs font-bold text-navy dark:text-sky-300">
                            {row.flightNumber}
                          </TableCell>
                          <TableCell className="text-xs">
                            CRK → {row.destination}
                          </TableCell>
                          <TableCell className="text-xs">
                            {row.facility === 'AIR_MABUHAY'
                              ? 'Air Mabuhay'
                              : row.facility}
                          </TableCell>
                          <TableCell className="text-xs">
                            {row.category.replaceAll('_', ' ')}
                          </TableCell>
                          <TableCell className="text-xs">{row.bay}</TableCell>
                          <TableCell className="text-right font-mono text-xs">
                            {row.adults}A / {row.infants}I
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {showRawCsv ? (
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label className="text-xs">Raw CSV Rows</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCsvText(SAMPLE_CSV)}
                    className="h-6 text-[11px]"
                  >
                    Reset Sample
                  </Button>
                </div>
                <Textarea
                  rows={5}
                  className="w-full max-w-full min-w-0 overflow-x-auto font-mono text-xs whitespace-pre"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={csvPreviewRows.length === 0}
              onClick={() => void handleCsvImport()}
              className="bg-navy text-white hover:bg-navy/90"
            >
              Import {csvPreviewRows.length} Flight
              {csvPreviewRows.length === 1 ? '' : 's'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
