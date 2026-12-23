'use client';

import {
  Building2,
  CalendarClock,
  FileCheck2,
  Receipt,
  Wallet,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';

export function RoadmapModule() {
  return (
    <div className="container mx-auto space-y-6 px-4 py-6">
      <div>
        <h1 className="text-xl font-bold text-navy dark:text-white">
          Upcoming Releases — Phase 2 &amp; Phase 3
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Planned modules expanding the portal from daily operations and
          reconciliation into exemptions, counter refunds, monthly billing, and
          Treasury collections.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Phase 2 */}
        <div className="space-y-4 rounded-xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCheck2 className="size-5 text-navy dark:text-sky-300" />
              <h2 className="text-base font-bold text-navy dark:text-white">
                Phase 2 · Jan – Feb 2027
              </h2>
            </div>
            <Badge className="bg-navy text-white">Next Release</Badge>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="font-semibold text-foreground">
                1. Passenger Exemption Proofs (24-Hour Window)
              </div>
              <p className="mt-1 text-muted-foreground">
                Structured upload and PSC approval for all 4 confirmed exemption
                types—requiring official documents before approval:
              </p>
              <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-muted-foreground">
                <li>
                  <strong>OFW</strong> → OEC (OWWA / DMW)
                </li>
                <li>
                  <strong>Infant</strong> → Birth Certificate (Airlines)
                </li>
                <li>
                  <strong>Diplomat</strong> → Official Letter (Government
                  Agency)
                </li>
                <li>
                  <strong>A-A</strong> → Exclusion Order (Bureau of Immigration)
                </li>
              </ul>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="font-semibold text-foreground">
                2. International Counter Refunds &amp; Monthly Airline Sign-Off
              </div>
              <p className="mt-1 text-muted-foreground">
                Daily refund log for International airlines (automatically
                excluding Domestic carriers), consolidated into a monthly batch
                acknowledged by each airline&rsquo;s authorized representative.
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="font-semibold text-foreground">
                3. Day-5 Monthly Statement of Account (SOA) &amp; Credit/Debit
                Memos
              </div>
              <p className="mt-1 text-muted-foreground">
                Freezes reconciled counts on Day 5 to generate 6-part Excel/PDF
                SOAs, with formal Credit and Debit Memos for any post-billing
                adjustments.
              </p>
            </div>
          </div>
        </div>

        {/* Phase 3 */}
        <div className="space-y-4 rounded-xl border bg-card p-5 shadow-2xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wallet className="size-5 text-orange" />
              <h2 className="text-base font-bold text-navy dark:text-white">
                Phase 3 · March 2027
              </h2>
            </div>
            <Badge className="bg-orange text-white">Treasury &amp; Exec</Badge>
          </div>

          <div className="space-y-3 text-xs">
            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <Receipt className="size-3.5 text-navy dark:text-sky-300" />
                1. Treasury Cash Collection &amp; 30/60/90+ AR Aging
              </div>
              <p className="mt-1 text-muted-foreground">
                Records Official Receipt numbers, payment dates &amp; amounts,
                EWT/deductions, bank deposit references, partial payment
                balances, and downloadable 30/60/90+ day AR aging schedules.
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <Building2 className="size-3.5 text-orange" />
                2. Air Mabuhay &amp; Alphaland Monthly Lease Share
              </div>
              <p className="mt-1 text-muted-foreground">
                Airport Operations enters monthly Air Mabuhay and Alphaland
                passenger and revenue-share figures for Treasury verification,
                kept completely separate from commercial PSC billing.
              </p>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <CalendarClock className="size-3.5 text-navy dark:text-sky-300" />
                3. Executive Passenger &amp; Traffic Dashboards
              </div>
              <p className="mt-1 text-muted-foreground">
                Daily, monthly, and annual Clark International Airport passenger
                volume and revenue visibility for Finance &amp; Management.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
