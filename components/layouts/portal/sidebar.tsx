'use client';

import React, { type ComponentProps } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  RiFlightTakeoffLine,
  RiUploadCloud2Line,
  RiAlertLine,
  RiFileExcel2Line,
  RiSettings3Line,
  RiRoadMapLine,
} from '@remixicon/react';
import {
  ChevronsUpDown,
  Clock,
  Layers,
  LogOut,
  RotateCcw,
  UserCheck,
} from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { isExternalAirlineRole, ROLE_LABELS } from '@/lib/domain/rbac';
import { usePortalSession } from './session-context';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'FM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function PortalSidebar({ ...props }: ComponentProps<typeof Sidebar>) {
  const pathname = usePathname() ?? '';
  const { user, demoEnabled, logout, resetDemoData } = usePortalSession();

  const isExternal = user ? isExternalAirlineRole(user.role) : false;

  const coreItems = isExternal
    ? [
        {
          name: 'My Flight Manifests',
          url: '/portal/airline',
          icon: RiUploadCloud2Line,
        },
      ]
    : [
        {
          name: 'Flight Monitoring (FM)',
          url: '/portal/fm',
          icon: RiFlightTakeoffLine,
        },
        {
          name: 'Airline Manifests',
          url: '/portal/airline',
          icon: RiUploadCloud2Line,
        },
        {
          name: 'Discrepancies & Disputes',
          url: '/portal/variances',
          icon: RiAlertLine,
        },
        {
          name: 'Billing & History',
          url: '/portal/billing',
          icon: RiFileExcel2Line,
        },
      ];

  const configItems = isExternal
    ? []
    : [
        {
          name: 'Policies & Airlines',
          url: '/portal/settings',
          icon: RiSettings3Line,
        },
        {
          name: 'Upcoming Releases',
          url: '/portal/roadmap',
          icon: RiRoadMapLine,
        },
      ];

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <div className="flex w-full items-center gap-1">
                <DropdownMenuTrigger asChild className="flex-1">
                  <SidebarMenuButton
                    size="lg"
                    className="h-10 p-1.5 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
                  >
                    <Image
                      src="/assets/lipad-logo-square.png"
                      alt="LIPAD"
                      width={28}
                      height={28}
                      className="aspect-square size-7 rounded object-cover"
                    />
                    <div className="grid flex-1 text-left leading-tight">
                      <span className="truncate text-sm font-bold text-navy dark:text-white">
                        Flight Manifest
                      </span>
                      <span className="truncate text-[10px] font-medium tracking-wide text-orange uppercase">
                        LIPAD · CRK Portal
                      </span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <div className="shrink-0">
                  <ThemeToggle size="sm" />
                </div>
              </div>

              <DropdownMenuContent
                className="w-64 rounded-lg"
                side="bottom"
                align="end"
                sideOffset={4}
              >
                <DropdownMenuGroup>
                  <div className="flex items-center gap-2.5 p-2">
                    <Avatar className="size-8 rounded-lg">
                      <AvatarFallback className="rounded-lg bg-navy text-xs font-semibold text-white">
                        {initials(user?.fullName || 'LIPAD')}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left text-xs leading-tight">
                      <span className="truncate font-semibold">
                        {user?.fullName || 'Loading…'}
                      </span>
                      <span className="truncate text-muted-foreground">
                        {user ? ROLE_LABELS[user.role] : ''}
                      </span>
                    </div>
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Account &amp; Demo Controls
                  </DropdownMenuLabel>
                  <DropdownMenuItem asChild>
                    <Link href="/auth/login">
                      <UserCheck className="mr-2 size-4" />
                      Switch Department / Sign In
                    </Link>
                  </DropdownMenuItem>
                  {demoEnabled ? (
                    <>
                      <DropdownMenuItem
                        onClick={() => void resetDemoData('clean')}
                      >
                        <RotateCcw className="mr-2 size-4" />
                        Start Fresh (Step 1 Clean)
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => void resetDemoData('full')}
                      >
                        <Layers className="mr-2 size-4" />
                        Load All Edge-Case Scenarios
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => void logout()}>
                  <LogOut className="mr-2 size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>
            {isExternal ? 'Airline Workspace' : 'Daily Operations & Billing'}
          </SidebarGroupLabel>
          <SidebarMenu>
            {coreItems.map((item) => {
              const isActive =
                pathname === item.url || pathname.startsWith(`${item.url}/`);
              return (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={isActive}>
                    <Link href={item.url}>
                      <item.icon />
                      <span>{item.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>

        {configItems.length > 0 ? (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarMenu>
              {configItems.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(`${item.url}/`);
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild isActive={isActive}>
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter>
        <div className="rounded-lg border bg-card p-2.5 text-[11px] leading-relaxed">
          <div className="flex items-center gap-1.5 font-semibold text-navy dark:text-white">
            <Clock className="size-3.5 text-orange" />
            Daily Cutoff: 12:00 PM PHT
          </div>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Clark International Airport (CRK) · Philippine Standard Time
          </p>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
