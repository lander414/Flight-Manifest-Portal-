'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, Lock, PlaneTakeoff } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { DEMO_ACCOUNTS } from '@/lib/auth/demo-accounts-client';
import { isExternalAirlineRole, ROLE_LABELS } from '@/lib/domain/rbac';

const LIPAD_LOGO_CORE = '/assets/LIPAD Vertical Identity - Full Color Core.png';
const LIPAD_LOGO_REVERSE =
  '/assets/LIPAD Vertical Identity - Full Color Reverse.png';

export default function LoginPage() {
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleRoleSignIn = async (accountId: string) => {
    setLoadingId(accountId);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ accountId }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Sign-in failed');
      }
      const data = await res.json();
      toast.success(`Welcome, ${data.user.fullName}`);
      router.push(data.redirectTo || '/portal/fm');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sign-in failed');
      setLoadingId(null);
    }
  };

  const internalAccounts = DEMO_ACCOUNTS.filter(
    (a) => !isExternalAirlineRole(a.role)
  );
  const externalAccounts = DEMO_ACCOUNTS.filter((a) =>
    isExternalAirlineRole(a.role)
  );

  return (
    <div className="flex min-h-svh w-full flex-col md:flex-row">
      {/* Left LIPAD Navy Hero Panel */}
      <div className="relative hidden overflow-hidden bg-navy text-navy-foreground md:flex md:w-[46%] md:flex-col md:justify-between md:p-12 lg:p-16">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg,transparent,transparent 39px,oklch(0.98 0 0) 39px,oklch(0.98 0 0) 40px),repeating-linear-gradient(90deg,transparent,transparent 39px,oklch(0.98 0 0) 39px,oklch(0.98 0 0) 40px)',
          }}
        />
        <div
          className="pointer-events-none absolute -right-24 -bottom-24 size-96 rounded-full bg-orange/25 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -top-16 -left-16 size-72 rounded-full bg-white/10 blur-3xl"
          aria-hidden
        />

        <div className="relative z-10 flex items-center justify-between">
          <Image
            src={LIPAD_LOGO_REVERSE}
            alt="LIPAD"
            width={180}
            height={198}
            className="h-auto w-36 object-contain lg:w-44"
            priority
          />
          <Image
            src="/assets/crk white.png"
            alt="Clark International Airport (CRK)"
            width={110}
            height={44}
            className="h-auto w-24 object-contain opacity-90"
          />
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5">
            <PlaneTakeoff className="size-4 text-orange" />
            <span className="text-xs font-medium tracking-wide text-white/90">
              Clark Civil Aviation Complex — CRK
            </span>
          </div>
          <h1 className="text-4xl leading-tight font-semibold text-white lg:text-5xl">
            LIPAD Flight
            <br />
            <span className="text-orange">Manifest Portal</span>
          </h1>
          <p className="text-sm leading-relaxed text-white/75 lg:text-base">
            One shared workspace for daily flight tracking, airline PDF manifest
            submission, same-day passenger count checks, and clean monthly
            billing reports.
          </p>
        </div>

        <p className="relative z-10 text-xs text-white/55">
          Operations · PSC · Billing &amp; AR · Treasury · Commercial Airlines
        </p>
      </div>

      {/* Right Sign-In Panel */}
      <div className="relative flex w-full flex-1 flex-col bg-background md:w-[54%]">
        <div className="absolute top-4 right-4 z-20">
          <ThemeToggle size="sm" />
        </div>

        <div className="flex flex-1 items-center justify-center px-6 py-12 md:px-10">
          <div className="w-full max-w-xl space-y-6">
            <div className="space-y-2">
              <div className="mb-4 flex items-center gap-3 md:hidden">
                <Image
                  src={LIPAD_LOGO_CORE}
                  alt="LIPAD"
                  width={120}
                  height={132}
                  className="h-auto w-28 object-contain"
                />
              </div>
              <p className="text-xs font-semibold tracking-wider text-orange uppercase">
                LIPAD System Preview
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-navy dark:text-white">
                Choose Your Department Workspace
              </h2>
              <p className="text-sm text-muted-foreground">
                Select your team below to jump straight to the screens built for
                your daily workflow.
              </p>
            </div>

            {/* Internal LIPAD Departments */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <Building2 className="size-3.5 text-navy dark:text-orange" />
                LIPAD Departments
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {internalAccounts.map((acc) => (
                  <Button
                    key={acc.id}
                    variant="outline"
                    disabled={loadingId !== null}
                    onClick={() => void handleRoleSignIn(acc.id)}
                    className="h-auto justify-between border-navy/15 px-3 py-2.5 text-left hover:border-navy/40 hover:bg-navy/5"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-navy dark:text-white">
                        {ROLE_LABELS[acc.role]}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {acc.fullName}
                      </div>
                    </div>
                    <ArrowRight className="ml-2 size-3.5 shrink-0 text-muted-foreground" />
                  </Button>
                ))}
              </div>
            </div>

            {/* External Airlines */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                <Lock className="size-3.5 text-orange" />
                Commercial Airline Portals (Private per Airline)
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {externalAccounts.map((acc) => (
                  <Button
                    key={acc.id}
                    variant="outline"
                    disabled={loadingId !== null}
                    onClick={() => void handleRoleSignIn(acc.id)}
                    className="h-auto justify-between border-orange/25 px-3 py-2.5 text-left hover:border-orange/50 hover:bg-orange/5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge className="h-4 bg-orange px-1.5 text-[10px] font-bold text-white">
                          {acc.airlineCode}
                        </Badge>
                        <span className="truncate text-xs font-semibold">
                          {ROLE_LABELS[acc.role]}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {acc.fullName}
                      </div>
                    </div>
                    <ArrowRight className="ml-2 size-3.5 shrink-0 text-orange" />
                  </Button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground">
              Clark International Airport (CRK) · LIPAD Passenger Revenue
              Platform
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
