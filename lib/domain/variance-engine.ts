import { minutesBetweenUtc } from './timezone';
import type {
  FlightManifest,
  FlightRecord,
  SystemSettings,
  VarianceRecord,
} from './types';

export interface EvaluatedVarianceInput {
  ruleCode: VarianceRecord['ruleCode'];
  severity: VarianceRecord['severity'];
  status: VarianceRecord['status'];
  summary: string;
  diffPayload: Record<string, unknown>;
}

/**
 * 5-Rule Automated Variance Engine (BR-06 & BR-10):
 * 1. TOTAL_MISMATCH: Ops total pax != Airline total pax
 * 2. BREAKDOWN_MISMATCH: Adult/Infant/Exempt differs even when total matches (5J612)
 * 3. MISSING_MANIFEST: Departed PSC-billable flight past grace SLA with no upload (Z2881)
 * 4. STATUS_CONFLICT: Ops status != Airline reported status (5J321 -> DISPUTE_PENDING_FINANCE)
 * 5. CROSSOVER_FLAG: Midnight crossover day verification remark (KE624)
 */
export function evaluateFlightVariances(params: {
  flight: FlightRecord;
  manifest: FlightManifest | null;
  settings: SystemSettings;
  nowUtcIso: string;
}): EvaluatedVarianceInput[] {
  const { flight, manifest, settings, nowUtcIso } = params;
  const results: EvaluatedVarianceInput[] = [];

  // Rule 5: CROSSOVER_FLAG (applies whenever check-in date != FM takeoff date)
  if (flight.isCrossoverDay) {
    results.push({
      ruleCode: 'CROSSOVER_FLAG',
      severity: 'INFO',
      status: 'RESOLVED',
      summary: `Midnight crossover verified: Check-In ${flight.checkInDate} vs Takeoff ${flight.fmDate} (Revenue Month ${flight.revenueMonth}).`,
      diffPayload: {
        checkInDate: flight.checkInDate,
        fmDate: flight.fmDate,
        revenueMonth: flight.revenueMonth,
        billingBasis: settings.crossover_billing_basis,
        reportMode: settings.crossover_report_mode,
      },
    });
  }

  // Non-PSC-billable flights (e.g. Air Mabuhay GA-8891) do not raise PSC billing variances
  if (!flight.isPscBillable) {
    return results;
  }

  const hasSubmission =
    manifest !== null &&
    manifest.stage !== 'PENDING_MANIFEST' &&
    manifest.stage !== 'OVERDUE_MISSING';

  // Rule 3: MISSING_MANIFEST
  if (!hasSubmission) {
    const mins = minutesBetweenUtc(flight.atdUtc, nowUtcIso);
    const hasDeparted =
      flight.opsStatus === 'DEPARTED' || flight.opsStatus === 'DIVERTED';
    if (
      hasDeparted &&
      mins !== null &&
      mins >= settings.portal_upload_grace_minutes
    ) {
      results.push({
        ruleCode: 'MISSING_MANIFEST',
        severity: 'CRITICAL',
        status: 'OPEN',
        summary: `No airline manifest received ${mins} mins after ATD (grace SLA: ${settings.portal_upload_grace_minutes}m). Use "Upload on Behalf" or follow up with station.`,
        diffPayload: {
          minutesSinceAtd: mins,
          slaMinutes: settings.portal_upload_sla_minutes,
          graceMinutes: settings.portal_upload_grace_minutes,
          opsTotalPax: flight.opsAdultPax + flight.opsInfantPax,
        },
      });
    }
    return results;
  }

  // Rule 4: STATUS_CONFLICT (BR-06 — Diverted vs Cancelled -> Finance Manager queue)
  if (flight.opsStatus !== manifest.reportedStatus) {
    const isDivertedVsCancelled =
      flight.opsStatus === 'DIVERTED' &&
      manifest.reportedStatus === 'CANCELLED';

    results.push({
      ruleCode: 'STATUS_CONFLICT',
      severity: 'CRITICAL',
      status: isDivertedVsCancelled ? 'DISPUTE_PENDING_FINANCE' : 'OPEN',
      summary: isDivertedVsCancelled
        ? `Ops recorded DIVERTED (${flight.opsAdultPax + flight.opsInfantPax} pax used facilities) while Airline reported CANCELLED. Routed to Finance Manager dispute queue.`
        : `Flight status mismatch: Operations recorded ${flight.opsStatus} vs Airline reported ${manifest.reportedStatus}.`,
      diffPayload: {
        opsStatus: flight.opsStatus,
        airlineReportedStatus: manifest.reportedStatus,
        opsAdultPax: flight.opsAdultPax,
        opsInfantPax: flight.opsInfantPax,
        opsTotalPax: flight.opsAdultPax + flight.opsInfantPax,
        airlineTotalPax: manifest.adultPax + manifest.infantPax,
        billDivertedPolicy: settings.bill_diverted_marked_cancelled,
      },
    });
  }

  const opsTotal = flight.opsAdultPax + flight.opsInfantPax;
  const airlineTotal = manifest.adultPax + manifest.infantPax;

  // Rule 1: TOTAL_MISMATCH
  if (opsTotal !== airlineTotal) {
    results.push({
      ruleCode: 'TOTAL_MISMATCH',
      severity: 'HIGH',
      status: 'OPEN',
      summary: `Total passenger variance: Ops ${opsTotal} vs Airline ${airlineTotal} (Delta: ${airlineTotal - opsTotal > 0 ? '+' : ''}${airlineTotal - opsTotal}).`,
      diffPayload: {
        opsTotal,
        airlineTotal,
        delta: airlineTotal - opsTotal,
        opsAdultPax: flight.opsAdultPax,
        opsInfantPax: flight.opsInfantPax,
        airlineAdultPax: manifest.adultPax,
        airlineInfantPax: manifest.infantPax,
        offloadedPax: manifest.offloadedPax,
      },
    });
  }

  // Rule 2: BREAKDOWN_MISMATCH (triggers even when total pax matches — e.g. 5J612!)
  const adultDiff = manifest.adultPax - flight.opsAdultPax;
  const infantDiff = manifest.infantPax - flight.opsInfantPax;
  const exemptDiff = manifest.exemptPax - flight.opsExemptPax;

  if (adultDiff !== 0 || infantDiff !== 0 || exemptDiff !== 0) {
    results.push({
      ruleCode: 'BREAKDOWN_MISMATCH',
      severity: opsTotal === airlineTotal ? 'HIGH' : 'MEDIUM',
      status: 'OPEN',
      summary:
        opsTotal === airlineTotal
          ? `Totals match (${opsTotal}), but Adult/Infant/Exempt breakdown differs: Ops ${flight.opsAdultPax}A/${flight.opsInfantPax}I/${flight.opsExemptPax}E vs Airline ${manifest.adultPax}A/${manifest.infantPax}I/${manifest.exemptPax}E.`
          : `Passenger breakdown mismatch: Adult (${adultDiff >= 0 ? '+' : ''}${adultDiff}), Infant (${infantDiff >= 0 ? '+' : ''}${infantDiff}), Exempt (${exemptDiff >= 0 ? '+' : ''}${exemptDiff}).`,
      diffPayload: {
        totalsMatched: opsTotal === airlineTotal,
        ops: {
          adult: flight.opsAdultPax,
          infant: flight.opsInfantPax,
          exempt: flight.opsExemptPax,
          total: opsTotal,
        },
        airline: {
          adult: manifest.adultPax,
          infant: manifest.infantPax,
          exempt: manifest.exemptPax,
          total: airlineTotal,
        },
        delta: {
          adult: adultDiff,
          infant: infantDiff,
          exempt: exemptDiff,
        },
      },
    });
  }

  return results;
}
