'use client';

import { startTransition, useCallback, useEffect, useState } from 'react';
import type {
  Airline,
  AuditLogEntry,
  EnrichedFlight,
  ManifestAmendmentRequest,
  MasterFacility,
  MasterFlightCategory,
  ResourceAirlineLockSummary,
  SessionUser,
  SystemSettings,
} from '@/lib/domain/types';

export interface FmpDashboardPayload {
  user: SessionUser;
  flights: EnrichedFlight[];
  masterData: {
    airlines: Airline[];
    facilities: MasterFacility[];
    categories: MasterFlightCategory[];
    settings: SystemSettings;
  };
  resourceSummary: ResourceAirlineLockSummary[];
  amendments: ManifestAmendmentRequest[];
}

async function fetchDashboardPayload(): Promise<{
  flightsJson: FmpDashboardPayload;
  auditLogs: AuditLogEntry[];
}> {
  const [flightsRes, auditRes] = await Promise.all([
    fetch('/api/flights', { credentials: 'include', cache: 'no-store' }),
    fetch('/api/audit-logs', { credentials: 'include', cache: 'no-store' }),
  ]);
  if (!flightsRes.ok) {
    throw new Error('Failed to load Flight Manifest Portal data');
  }
  const flightsJson = (await flightsRes.json()) as FmpDashboardPayload;
  const auditLogs = auditRes.ok
    ? (((await auditRes.json()) as { auditLogs: AuditLogEntry[] }).auditLogs ??
      [])
    : [];
  return { flightsJson, auditLogs };
}

export function useFmpData() {
  const [data, setData] = useState<FmpDashboardPayload | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { flightsJson, auditLogs: nextAudit } =
        await fetchDashboardPayload();
      startTransition(() => {
        setData(flightsJson);
        setAuditLogs(nextAudit);
        setError(null);
        setIsLoading(false);
      });
    } catch (err) {
      startTransition(() => {
        setError(err instanceof Error ? err.message : 'Unable to fetch data');
        setIsLoading(false);
      });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const { flightsJson, auditLogs: nextAudit } =
          await fetchDashboardPayload();
        if (!cancelled) {
          startTransition(() => {
            setData(flightsJson);
            setAuditLogs(nextAudit);
            setError(null);
            setIsLoading(false);
          });
        }
      } catch (err) {
        if (!cancelled) {
          startTransition(() => {
            setError(
              err instanceof Error ? err.message : 'Unable to fetch data'
            );
            setIsLoading(false);
          });
        }
      }
    }

    void load();
    const onRefresh = () => {
      void load();
    };
    window.addEventListener('fmp-data-refresh', onRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener('fmp-data-refresh', onRefresh);
    };
  }, []);

  return { data, auditLogs, isLoading, error, refresh };
}
