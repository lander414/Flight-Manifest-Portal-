'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Lock, Users } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { EnvironmentFloatingBadge } from '@/components/layouts/shared/environment-floating-badge';
import { isExternalAirlineRole, ROLE_LABELS } from '@/lib/domain/rbac';
import { PortalSidebar } from './sidebar';
import { PortalSessionProvider, usePortalSession } from './session-context';

const ROUTE_META: Array<{
  prefix: string;
  title: string;
  department: string;
}> = [
  {
    prefix: '/portal/fm',
    title: 'Flight Monitoring (FM)',
    department: 'Operations & Airside',
  },
  {
    prefix: '/portal/airline',
    title: 'Airline Manifests',
    department: 'Airlines & Ops Resource',
  },
  {
    prefix: '/portal/variances',
    title: 'Discrepancies & Disputes',
    department: 'PSC & Finance',
  },
  {
    prefix: '/portal/billing',
    title: 'Billing & Activity History',
    department: 'Billing & Treasury',
  },
  {
    prefix: '/portal/settings',
    title: 'Policies & Airlines',
    department: 'Finance & Admin',
  },
  {
    prefix: '/portal/roadmap',
    title: 'Upcoming Releases',
    department: 'Phase 2 & 3',
  },
];

function PortalHeaderBar() {
  const pathname = usePathname() ?? '/portal/fm';
  const { user, demoAccounts, demoEnabled, switchAccount } = usePortalSession();
  const meta =
    ROUTE_META.find((r) => pathname.startsWith(r.prefix)) ?? ROUTE_META[0];

  const isExternal = user ? isExternalAirlineRole(user.role) : false;

  return (
    <div className="no-print flex min-h-11 w-full flex-wrap items-center justify-between gap-2 border-b bg-card/80 px-3 py-1.5 backdrop-blur">
      <div className="flex items-center gap-2">
        <SidebarTrigger />
        <Separator orientation="vertical" className="h-4" />
        <span className="text-sm font-semibold text-navy dark:text-white">
          {meta.title}
        </span>
        <Badge
          variant="secondary"
          className="bg-navy/10 text-[11px] font-medium text-navy dark:bg-white/10 dark:text-white"
        >
          {meta.department}
        </Badge>
        {isExternal && user?.airlineCode ? (
          <Badge className="gap-1 bg-orange text-[11px] font-semibold text-white">
            <Lock className="size-3" />
            Private Portal: {user.airlineCode} Only
          </Badge>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        {demoEnabled && user && demoAccounts.length > 0 ? (
          <div className="flex items-center gap-1.5">
            <span className="hidden text-[11px] font-medium text-muted-foreground sm:inline">
              Viewing as:
            </span>
            <Users className="size-3.5 text-navy sm:hidden dark:text-orange" />
            <Select
              value={user.id}
              onValueChange={(nextId) => {
                const target = demoAccounts.find((a) => a.id === nextId);
                const switchingBetweenExternalAndInternal =
                  target &&
                  isExternalAirlineRole(target.role) !==
                    isExternalAirlineRole(user.role);
                void switchAccount(
                  nextId,
                  Boolean(switchingBetweenExternalAndInternal)
                );
              }}
            >
              <SelectTrigger
                aria-label="Viewing as department or airline"
                className="h-7 w-[240px] border-navy/25 bg-background text-xs font-medium"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {demoAccounts.map((acc) => (
                  <SelectItem key={acc.id} value={acc.id} className="text-xs">
                    <span className="font-semibold">
                      {ROLE_LABELS[acc.role]}
                    </span>
                    <span className="ml-1.5 text-muted-foreground">
                      —{' '}
                      {acc.airlineCode
                        ? `${acc.airlineName}`
                        : acc.fullName.split('(')[0].trim()}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function PortalShell({ children }: { children: React.ReactNode }) {
  return (
    <PortalSessionProvider>
      <EnvironmentFloatingBadge />
      <SidebarProvider>
        <PortalSidebar />
        <div data-admin-shell className="h-svh w-full overflow-hidden lg:p-2">
          <div
            data-admin-frame
            className="flex h-full w-full flex-col items-center justify-start overflow-hidden bg-container lg:rounded-md lg:border"
          >
            <PortalHeaderBar />
            <div
              data-admin-scroll
              className="min-h-0 w-full flex-1 overflow-auto"
            >
              {children}
            </div>
          </div>
        </div>
      </SidebarProvider>
    </PortalSessionProvider>
  );
}
