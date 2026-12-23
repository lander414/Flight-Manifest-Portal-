'use client';

import { useState } from 'react';
import { Save, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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
import { useFmpData } from '@/hooks/use-fmp-data';
import { canManageSettings } from '@/lib/domain/rbac';
import type { SystemSettings } from '@/lib/domain/types';

export function SettingsModule() {
  const { data, isLoading, refresh } = useFmpData();
  const [draft, setDraft] = useState<Partial<SystemSettings>>({});
  const [saving, setSaving] = useState(false);

  const form: SystemSettings | null = data?.masterData.settings
    ? { ...data.masterData.settings, ...draft }
    : null;

  const updateField = <K extends keyof SystemSettings>(
    key: K,
    value: SystemSettings[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(form),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Could not update policies');
      setDraft({});
      toast.success(
        'Policies saved—all flight statuses and billing checks updated.'
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (isLoading || !data || !form) {
    return (
      <div className="container mx-auto space-y-5 px-4 py-6">
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  const editable = canManageSettings(data.user.role);

  return (
    <div className="container mx-auto space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-navy dark:text-white">
            Airport Policies, Airlines &amp; Terminals
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Finance and Admin can adjust cutoff windows and billing rules at any
            time without waiting for IT updates.
          </p>
        </div>
        {editable ? (
          <Button
            size="sm"
            disabled={saving}
            onClick={() => void handleSave()}
            className="gap-1.5 bg-navy text-white hover:bg-navy/90"
          >
            <Save className="size-3.5" />
            Save Policy Changes
          </Button>
        ) : (
          <Badge
            variant="secondary"
            className="gap-1.5 bg-orange/10 text-orange"
          >
            <ShieldCheck className="size-3.5" />
            Switch to Finance Manager to adjust policies
          </Badge>
        )}
      </div>

      {/* Policy Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy dark:text-white">
              <SlidersHorizontal className="size-4 text-orange" />
              Airline Manifest Upload Deadlines
            </span>
            <Badge variant="outline" className="text-[10px]">
              Ops &amp; PSC
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Reminder After Takeoff (mins)</Label>
              <Input
                type="number"
                disabled={!editable}
                value={form.portal_upload_sla_minutes}
                onChange={(e) =>
                  updateField(
                    'portal_upload_sla_minutes',
                    Number(e.target.value) || 30
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Overdue Alert Window (mins)</Label>
              <Input
                type="number"
                disabled={!editable}
                value={form.portal_upload_grace_minutes}
                onChange={(e) =>
                  updateField(
                    'portal_upload_grace_minutes',
                    Number(e.target.value) || 60
                  )
                }
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-navy dark:text-white">
              Exemption &amp; Dispute Resolution Windows
            </span>
            <Badge variant="outline" className="text-[10px]">
              PSC
            </Badge>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">Late Exemption Window (hours)</Label>
              <Input
                type="number"
                disabled={!editable}
                value={form.exemption_window_hours}
                onChange={(e) =>
                  updateField(
                    'exemption_window_hours',
                    Number(e.target.value) || 24
                  )
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">
                Dispute Target Turnaround (days)
              </Label>
              <Input
                type="number"
                disabled={!editable}
                value={form.variance_dispute_sla_days}
                onChange={(e) =>
                  updateField(
                    'variance_dispute_sla_days',
                    Number(e.target.value) || 3
                  )
                }
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-navy dark:text-white">
              Diverted &amp; Cargo Flight Billing Rules
            </span>
            <Badge variant="outline" className="text-[10px]">
              Finance
            </Badge>
          </div>
          <div className="space-y-2.5">
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>Bill Diverted flights marked Cancelled by airline</span>
              <Switch
                disabled={!editable}
                checked={form.bill_diverted_marked_cancelled}
                onCheckedChange={(v) =>
                  updateField('bill_diverted_marked_cancelled', v)
                }
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>Exclude Cargo / BSP flights from PSC billing</span>
              <Switch
                disabled={!editable}
                checked={form.exclude_cargo_bsp_from_psc}
                onCheckedChange={(v) =>
                  updateField('exclude_cargo_bsp_from_psc', v)
                }
              />
            </label>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-navy dark:text-white">
              Midnight Crossover &amp; Counter Refunds
            </span>
            <Badge variant="outline" className="text-[10px]">
              Billing &amp; Treasury
            </Badge>
          </div>
          <div className="space-y-2.5">
            <div className="space-y-1">
              <Label className="text-xs">
                Revenue Month for Midnight Crossover Flights
              </Label>
              <Select
                disabled={!editable}
                value={form.crossover_billing_basis}
                onValueChange={(v) =>
                  updateField(
                    'crossover_billing_basis',
                    v as 'CHECK_IN_MONTH' | 'TAKEOFF_MONTH'
                  )
                }
              >
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CHECK_IN_MONTH">
                    Check-In Month (Standard LIPAD Rule)
                  </SelectItem>
                  <SelectItem value="TAKEOFF_MONTH">Takeoff Month</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <label className="flex items-center justify-between gap-2 text-xs">
              <span>
                Auto-deduct monthly acknowledged counter refunds on SOA
              </span>
              <Switch
                disabled={!editable}
                checked={form.auto_deduct_acknowledged_refunds_on_soa}
                onCheckedChange={(v) =>
                  updateField('auto_deduct_acknowledged_refunds_on_soa', v)
                }
              />
            </label>
          </div>
        </div>
      </div>

      {/* Master Tables */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b bg-muted/30 px-4 py-2.5 text-xs font-semibold text-navy uppercase dark:text-white">
            Airlines &amp; Counter Refund Eligibility
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Code</TableHead>
                <TableHead className="text-xs">Airline</TableHead>
                <TableHead className="text-xs">Type</TableHead>
                <TableHead className="text-xs">Counter Refund</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.masterData.airlines.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-mono text-xs font-bold text-navy dark:text-sky-300">
                    {a.iataCode}
                  </TableCell>
                  <TableCell className="text-xs">{a.name}</TableCell>
                  <TableCell className="text-xs">
                    {a.carrierType === 'GA_CHARTER'
                      ? 'General Aviation'
                      : a.carrierType === 'DOMESTIC'
                        ? 'Domestic'
                        : 'International'}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={
                        a.counterRefundApplicable
                          ? 'bg-emerald-100 text-[10px] text-emerald-800'
                          : 'bg-slate-100 text-[10px] text-slate-600'
                      }
                    >
                      {a.counterRefundApplicable ? 'Eligible' : 'Not Eligible'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="border-b bg-muted/30 px-4 py-2.5 text-xs font-semibold text-navy uppercase dark:text-white">
            Terminals &amp; Facilities Billing Treatment
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Facility</TableHead>
                <TableHead className="text-xs">Billing Rule</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.masterData.facilities.map((fac) => (
                <TableRow key={fac.id}>
                  <TableCell className="text-xs font-medium">
                    {fac.name}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="secondary"
                      className={
                        fac.isPscChargeable
                          ? 'bg-emerald-100 text-[10px] text-emerald-800'
                          : fac.isLeaseRevenueShare
                            ? 'bg-amber-100 text-[10px] text-amber-800'
                            : 'bg-slate-100 text-[10px] text-slate-600'
                      }
                    >
                      {fac.isPscChargeable
                        ? 'Standard PSC Billing'
                        : fac.isLeaseRevenueShare
                          ? 'Monthly Lease / Revenue Share'
                          : 'Maintenance / Non-PSC'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
