import crypto from 'node:crypto';
import { evaluatePscBillable } from '@/lib/domain/chargeability';
import {
  canAccessAirlineData,
  canApproveAmendmentAsOps,
  canApproveAmendmentAsPsc,
} from '@/lib/domain/rbac';
import {
  computeCrossoverFields,
  computeNextDayNoonManilaUtc,
  minutesBetweenUtc,
} from '@/lib/domain/timezone';
import { evaluateFlightVariances } from '@/lib/domain/variance-engine';
import type {
  Airline,
  AmendmentReasonCode,
  AuditLogEntry,
  EnrichedFlight,
  FlightManifest,
  FlightRecord,
  ManifestAmendmentRequest,
  MasterFacility,
  MasterFlightCategory,
  OpsFlightStatus,
  ReportedFlightStatus,
  ResourceAirlineLockSummary,
  SessionUser,
  SubmissionChannel,
  SystemSettings,
  VarianceRecord,
} from '@/lib/domain/types';
import {
  createCleanStep1SeedState,
  createInitialSeedState,
  DEMO_REFERENCE_NOW_UTC,
} from './seed-data';

export type FmpSeedPreset = 'clean' | 'full';
export type FmpStoreState = ReturnType<typeof createInitialSeedState>;

export class OptimisticLockError extends Error {
  readonly status = 409;
  readonly latestFlight: EnrichedFlight;
  constructor(message: string, latestFlight: EnrichedFlight) {
    super(message);
    this.name = 'OptimisticLockError';
    this.latestFlight = latestFlight;
  }
}

export class DomainError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'DomainError';
    this.status = status;
  }
}

declare global {
  var __fmpMockStore: FmpStoreState | undefined;
}

function getStore(): FmpStoreState {
  if (!globalThis.__fmpMockStore) {
    globalThis.__fmpMockStore = createCleanStep1SeedState();
  }
  return globalThis.__fmpMockStore;
}

export function resetFmpStore(preset: FmpSeedPreset = 'clean'): FmpStoreState {
  globalThis.__fmpMockStore =
    preset === 'full' ? createInitialSeedState() : createCleanStep1SeedState();
  return globalThis.__fmpMockStore;
}

function appendAuditLog(
  store: FmpStoreState,
  entry: Omit<AuditLogEntry, 'id' | 'createdAt'>
): AuditLogEntry {
  const full: AuditLogEntry = {
    ...entry,
    id: `aud-${crypto.randomUUID().slice(0, 8)}`,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs.unshift(full);
  return full;
}

function recomputeVariancesForFlight(store: FmpStoreState, flightId: string) {
  const flight = store.flights.find((f) => f.id === flightId);
  if (!flight) return;

  const currentManifest =
    store.manifests.find((m) => m.flightId === flightId && m.isCurrent) ?? null;

  // Preserve manually resolved/waived records unless data changed
  const existingResolvedMap = new Map(
    store.variances
      .filter(
        (v) =>
          v.flightId === flightId &&
          (v.status === 'RESOLVED' || v.status === 'WAIVED') &&
          v.ruleCode !== 'CROSSOVER_FLAG'
      )
      .map((v) => [v.ruleCode, v])
  );

  store.variances = store.variances.filter((v) => v.flightId !== flightId);

  const evaluated = evaluateFlightVariances({
    flight,
    manifest: currentManifest,
    settings: store.settings,
    nowUtcIso: DEMO_REFERENCE_NOW_UTC,
  });

  for (const item of evaluated) {
    const prevResolved = existingResolvedMap.get(item.ruleCode);
    store.variances.push({
      id: `var-${crypto.randomUUID().slice(0, 8)}`,
      flightId,
      airlineId: flight.airlineId,
      ruleCode: item.ruleCode,
      severity: item.severity,
      status:
        item.ruleCode === 'STATUS_CONFLICT' && prevResolved
          ? prevResolved.status
          : item.status,
      summary: item.summary,
      diffPayload: item.diffPayload,
      resolutionNotes:
        item.ruleCode === 'CROSSOVER_FLAG'
          ? 'Auto-tagged inline crossover remark for Billing & Treasury main report.'
          : (prevResolved?.resolutionNotes ?? null),
      resolvedByName:
        item.ruleCode === 'CROSSOVER_FLAG'
          ? 'Automated Variance Engine'
          : (prevResolved?.resolvedByName ?? null),
      resolvedAt:
        item.ruleCode === 'CROSSOVER_FLAG'
          ? new Date().toISOString()
          : (prevResolved?.resolvedAt ?? null),
      createdAt: new Date().toISOString(),
    });
  }
}

function enrichFlight(
  store: FmpStoreState,
  flight: FlightRecord
): EnrichedFlight {
  const airline = store.airlines.find((a) => a.id === flight.airlineId)!;
  const facility = store.facilities.find((f) => f.id === flight.facilityId)!;
  const category = store.categories.find((c) => c.id === flight.categoryId)!;
  const manifestHistory = store.manifests
    .filter((m) => m.flightId === flight.id)
    .sort((a, b) => b.versionNo - a.versionNo);
  const currentManifest =
    manifestHistory.find((m) => m.isCurrent) ?? manifestHistory[0] ?? null;
  const variances = store.variances.filter((v) => v.flightId === flight.id);
  const pendingAmendment =
    store.amendments.find(
      (a) => a.flightId === flight.id && a.status === 'PENDING_DUAL_APPROVAL'
    ) ?? null;

  const openBlockingVariances = variances.filter(
    (v) => v.status === 'OPEN' || v.status === 'DISPUTE_PENDING_FINANCE'
  );

  const inlineCrossoverRemark = flight.isCrossoverDay
    ? `CROSSOVER DAY: Check-In ${flight.checkInDate} / Takeoff ${flight.fmDate} (Revenue Month: ${flight.revenueMonth})`
    : null;

  const isPscReady =
    flight.isPscBillable &&
    currentManifest !== null &&
    (currentManifest.stage === 'MAIN_AIRLINE_LOCKED' ||
      currentManifest.stage === 'FROZEN_FOR_SOA') &&
    openBlockingVariances.length === 0 &&
    pendingAmendment === null;

  return {
    ...flight,
    airline,
    facility,
    category,
    currentManifest,
    manifestHistory,
    variances,
    pendingAmendment,
    inlineCrossoverRemark,
    isPscReady,
    nextDayCutoffUtc: computeNextDayNoonManilaUtc(flight.fmDate),
    minutesSinceAtd: minutesBetweenUtc(flight.atdUtc, DEMO_REFERENCE_NOW_UTC),
  };
}

export const fmpRepository = {
  getMasterData(): {
    airlines: Airline[];
    facilities: MasterFacility[];
    categories: MasterFlightCategory[];
    settings: SystemSettings;
  } {
    const store = getStore();
    return {
      airlines: store.airlines,
      facilities: store.facilities,
      categories: store.categories,
      settings: store.settings,
    };
  },

  listFlights(user: SessionUser): EnrichedFlight[] {
    const store = getStore();
    return store.flights
      .filter((f) => canAccessAirlineData(user, f.airlineId))
      .map((f) => enrichFlight(store, f))
      .sort((a, b) => a.flightNumber.localeCompare(b.flightNumber));
  },

  getFlightById(user: SessionUser, flightId: string): EnrichedFlight {
    const store = getStore();
    const flight = store.flights.find((f) => f.id === flightId);
    if (!flight) throw new DomainError('Flight record not found', 404);
    if (!canAccessAirlineData(user, flight.airlineId)) {
      throw new DomainError(
        'Forbidden: External airline accounts may only access their own flights.',
        403
      );
    }
    return enrichFlight(store, flight);
  },

  createFlight(
    user: SessionUser,
    input: {
      flightNumber: string;
      airlineId: string;
      facilityId: string;
      categoryId: string;
      aircraftType: string;
      tailNumber: string;
      destinationIata: string;
      bayNumber: string;
      checkInStartUtc: string;
      stdUtc: string;
      atdUtc: string | null;
      opsStatus: OpsFlightStatus;
      opsAdultPax: number;
      opsInfantPax: number;
      opsExemptPax: number;
      isGaAdvisory?: boolean;
      remarks?: string;
    }
  ): EnrichedFlight {
    const store = getStore();
    const facility = store.facilities.find((f) => f.id === input.facilityId);
    const category = store.categories.find((c) => c.id === input.categoryId);
    const airline = store.airlines.find((a) => a.id === input.airlineId);
    if (!facility || !category || !airline) {
      throw new DomainError(
        'Invalid airline, facility, or flight category',
        400
      );
    }

    const crossover = computeCrossoverFields({
      checkInStartUtc: input.checkInStartUtc,
      takeoffOrStdUtc: input.atdUtc ?? input.stdUtc,
      billingBasis: store.settings.crossover_billing_basis,
    });

    const normalizedFlightNo = input.flightNumber.trim().toUpperCase();
    const dup = store.flights.find(
      (f) =>
        f.fmDate === crossover.fmDate &&
        f.flightNumber === normalizedFlightNo &&
        f.direction === 'DEPARTURE'
    );
    if (dup) {
      throw new DomainError(
        `BR-01 Duplicate prevented: Flight ${normalizedFlightNo} on ${crossover.fmDate} already exists.`,
        409
      );
    }

    const record: FlightRecord = {
      id: `flt-${crypto.randomUUID().slice(0, 8)}`,
      fmDate: crossover.fmDate,
      checkInDate: crossover.checkInDate,
      revenueMonth: crossover.revenueMonth,
      flightNumber: normalizedFlightNo,
      direction: 'DEPARTURE',
      airlineId: airline.id,
      facilityId: facility.id,
      categoryId: category.id,
      aircraftType: input.aircraftType.trim() || 'A320',
      tailNumber: input.tailNumber.trim().toUpperCase() || 'TBD',
      originIata: 'CRK',
      destinationIata: input.destinationIata.trim().toUpperCase(),
      bayNumber: input.bayNumber.trim().toUpperCase() || 'TBD',
      checkInStartUtc: input.checkInStartUtc,
      stdUtc: input.stdUtc,
      atdUtc: input.atdUtc,
      opsStatus: input.opsStatus,
      opsAdultPax: input.opsAdultPax,
      opsInfantPax: input.opsInfantPax,
      opsExemptPax: input.opsExemptPax,
      isCrossoverDay: crossover.isCrossoverDay,
      isPscBillable: evaluatePscBillable({
        direction: 'DEPARTURE',
        facility,
        category,
        settings: store.settings,
      }),
      isGaAdvisory: Boolean(input.isGaAdvisory),
      remarks: input.remarks?.trim() || '',
      rowVersion: 1,
      updatedAt: new Date().toISOString(),
      updatedByName: user.fullName,
    };

    store.flights.push(record);
    recomputeVariancesForFlight(store, record.id);
    appendAuditLog(store, {
      entityType: 'FLIGHT',
      entityId: record.id,
      action: input.isGaAdvisory ? 'CREATE_GA_ADVISORY' : 'CREATE_FLIGHT_FM',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: record.remarks || 'Created FM flight record',
      beforeData: null,
      afterData: {
        flightNumber: record.flightNumber,
        fmDate: record.fmDate,
        revenueMonth: record.revenueMonth,
        facility: facility.code,
        category: category.code,
        isCrossoverDay: record.isCrossoverDay,
        isPscBillable: record.isPscBillable,
        opsTotalPax: record.opsAdultPax + record.opsInfantPax,
      },
    });

    return enrichFlight(store, record);
  },

  updateFlightOptimistic(
    user: SessionUser,
    flightId: string,
    patch: {
      rowVersion: number;
      facilityId?: string;
      categoryId?: string;
      bayNumber?: string;
      tailNumber?: string;
      opsStatus?: OpsFlightStatus;
      opsAdultPax?: number;
      opsInfantPax?: number;
      opsExemptPax?: number;
      checkInStartUtc?: string;
      atdUtc?: string | null;
      remarks?: string;
    }
  ): EnrichedFlight {
    const store = getStore();
    const flight = store.flights.find((f) => f.id === flightId);
    if (!flight) throw new DomainError('Flight not found', 404);

    // BR-02: Optimistic concurrency locking (prevents silent overwrites & Excel Read-Only locks)
    if (flight.rowVersion !== patch.rowVersion) {
      throw new OptimisticLockError(
        `Row conflict on ${flight.flightNumber}: record was updated to version ${flight.rowVersion} by ${flight.updatedByName}. Reload latest values before saving.`,
        enrichFlight(store, flight)
      );
    }

    const beforeSnapshot = {
      rowVersion: flight.rowVersion,
      bayNumber: flight.bayNumber,
      opsStatus: flight.opsStatus,
      opsAdultPax: flight.opsAdultPax,
      opsInfantPax: flight.opsInfantPax,
      opsExemptPax: flight.opsExemptPax,
      facilityId: flight.facilityId,
      categoryId: flight.categoryId,
      remarks: flight.remarks,
    };

    if (patch.facilityId !== undefined) flight.facilityId = patch.facilityId;
    if (patch.categoryId !== undefined) flight.categoryId = patch.categoryId;
    if (patch.bayNumber !== undefined) flight.bayNumber = patch.bayNumber;
    if (patch.tailNumber !== undefined) flight.tailNumber = patch.tailNumber;
    if (patch.opsStatus !== undefined) flight.opsStatus = patch.opsStatus;
    if (patch.opsAdultPax !== undefined) flight.opsAdultPax = patch.opsAdultPax;
    if (patch.opsInfantPax !== undefined)
      flight.opsInfantPax = patch.opsInfantPax;
    if (patch.opsExemptPax !== undefined)
      flight.opsExemptPax = patch.opsExemptPax;
    if (patch.checkInStartUtc !== undefined)
      flight.checkInStartUtc = patch.checkInStartUtc;
    if (patch.atdUtc !== undefined) flight.atdUtc = patch.atdUtc;
    if (patch.remarks !== undefined) flight.remarks = patch.remarks;

    const facility = store.facilities.find((f) => f.id === flight.facilityId)!;
    const category = store.categories.find((c) => c.id === flight.categoryId)!;
    const crossover = computeCrossoverFields({
      checkInStartUtc: flight.checkInStartUtc,
      takeoffOrStdUtc: flight.atdUtc ?? flight.stdUtc,
      billingBasis: store.settings.crossover_billing_basis,
    });

    flight.fmDate = crossover.fmDate;
    flight.checkInDate = crossover.checkInDate;
    flight.revenueMonth = crossover.revenueMonth;
    flight.isCrossoverDay = crossover.isCrossoverDay;
    flight.isPscBillable = evaluatePscBillable({
      direction: flight.direction,
      facility,
      category,
      settings: store.settings,
    });
    flight.rowVersion += 1;
    flight.updatedAt = new Date().toISOString();
    flight.updatedByName = user.fullName;

    recomputeVariancesForFlight(store, flight.id);

    appendAuditLog(store, {
      entityType: 'FLIGHT',
      entityId: flight.id,
      action: 'UPDATE_FLIGHT_FM',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: `Updated FM row (v${beforeSnapshot.rowVersion} -> v${flight.rowVersion})`,
      beforeData: beforeSnapshot,
      afterData: {
        rowVersion: flight.rowVersion,
        bayNumber: flight.bayNumber,
        opsStatus: flight.opsStatus,
        opsAdultPax: flight.opsAdultPax,
        opsInfantPax: flight.opsInfantPax,
        opsExemptPax: flight.opsExemptPax,
        facility: facility.code,
        category: category.code,
        isCrossoverDay: flight.isCrossoverDay,
        isPscBillable: flight.isPscBillable,
        remarks: flight.remarks,
      },
    });

    return enrichFlight(store, flight);
  },

  submitStage1Manifest(
    user: SessionUser,
    input: {
      flightId: string;
      adultPax: number;
      infantPax: number;
      exemptPax: number;
      reportedStatus: ReportedFlightStatus;
      submissionChannel: SubmissionChannel;
      attachmentId?: string;
      attachmentName?: string;
      emailReference?: string;
    }
  ): EnrichedFlight {
    const store = getStore();
    const flight = store.flights.find((f) => f.id === input.flightId);
    if (!flight) throw new DomainError('Flight not found', 404);
    if (!canAccessAirlineData(user, flight.airlineId)) {
      throw new DomainError('Forbidden: Airline tenant isolation breach.', 403);
    }

    const current = store.manifests.find(
      (m) => m.flightId === flight.id && m.isCurrent
    );
    if (
      current &&
      (current.stage === 'MAIN_AIRLINE_LOCKED' ||
        current.stage === 'FROZEN_FOR_SOA')
    ) {
      throw new DomainError(
        'BR-09: Locked manifests cannot be overwritten. Submit a Post-Lock Amendment Request with a mandatory Final Flight Manifest PDF.',
        409
      );
    }

    const beforeData = current ? { ...current } : null;
    if (current) {
      current.isCurrent = false;
    }

    const nextVersion = current ? current.versionNo + 1 : 1;
    const nowIso = new Date().toISOString();
    const created: FlightManifest = {
      id: `man-${crypto.randomUUID().slice(0, 8)}`,
      flightId: flight.id,
      airlineId: flight.airlineId,
      versionNo: nextVersion,
      isCurrent: true,
      stage: 'STATION_PROVISIONAL',
      submissionChannel: input.submissionChannel,
      reportedStatus: input.reportedStatus,
      adultPax: input.adultPax,
      infantPax: input.infantPax,
      exemptPax: input.exemptPax,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: input.emailReference?.trim() || null,
      attachmentId: input.attachmentId || null,
      attachmentName:
        input.attachmentName?.trim() ||
        `${flight.flightNumber}_Stage1_Provisional.pdf`,
      submittedByName: user.fullName,
      submittedAt: nowIso,
      lockedByName: null,
      lockedAt: null,
      updatedAt: nowIso,
    };

    store.manifests.push(created);
    recomputeVariancesForFlight(store, flight.id);

    appendAuditLog(store, {
      entityType: 'MANIFEST',
      entityId: flight.id,
      action:
        input.submissionChannel === 'UPLOAD_ON_BEHALF'
          ? 'UPLOAD_ON_BEHALF_STAGE1'
          : 'STAGE1_STATION_UPLOAD',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason:
        input.submissionChannel === 'UPLOAD_ON_BEHALF'
          ? `Day-1 Fallback upload on behalf (Email Ref: ${input.emailReference || 'N/A'})`
          : 'Stage 1 Station Provisional manifest upload',
      beforeData,
      afterData: {
        flightNumber: flight.flightNumber,
        versionNo: created.versionNo,
        stage: created.stage,
        channel: created.submissionChannel,
        adultPax: created.adultPax,
        infantPax: created.infantPax,
        exemptPax: created.exemptPax,
        totalPax: created.adultPax + created.infantPax,
      },
    });

    return enrichFlight(store, flight);
  },

  lockStage2Manifest(
    user: SessionUser,
    input: {
      flightId: string;
      adultPax: number;
      infantPax: number;
      exemptPax: number;
      offloadedPax: number;
      offloadReason?: string;
      reportedStatus: ReportedFlightStatus;
      attachmentId?: string;
      attachmentName?: string;
    }
  ): EnrichedFlight {
    const store = getStore();
    const flight = store.flights.find((f) => f.id === input.flightId);
    if (!flight) throw new DomainError('Flight not found', 404);
    if (!canAccessAirlineData(user, flight.airlineId)) {
      throw new DomainError('Forbidden: Airline tenant isolation breach.', 403);
    }

    const current = store.manifests.find(
      (m) => m.flightId === flight.id && m.isCurrent
    );
    if (
      current &&
      (current.stage === 'MAIN_AIRLINE_LOCKED' ||
        current.stage === 'FROZEN_FOR_SOA')
    ) {
      throw new DomainError(
        'Manifest is already locked by Main Airline HQ. Use Post-Lock Amendment Request.',
        409
      );
    }

    const beforeData = current
      ? {
          flightNumber: flight.flightNumber,
          versionNo: current.versionNo,
          stage: current.stage,
          adultPax: current.adultPax,
          infantPax: current.infantPax,
          exemptPax: current.exemptPax,
          totalPax: current.adultPax + current.infantPax,
          offloadedPax: current.offloadedPax,
        }
      : null;

    if (current) {
      current.isCurrent = false;
    }

    const nextVersion = current ? current.versionNo + 1 : 1;
    const nowIso = new Date().toISOString();
    const locked: FlightManifest = {
      id: `man-${crypto.randomUUID().slice(0, 8)}`,
      flightId: flight.id,
      airlineId: flight.airlineId,
      versionNo: nextVersion,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: current?.submissionChannel ?? 'PORTAL_WEB',
      reportedStatus: input.reportedStatus,
      adultPax: input.adultPax,
      infantPax: input.infantPax,
      exemptPax: input.exemptPax,
      offloadedPax: input.offloadedPax,
      offloadReason: input.offloadReason?.trim() || null,
      emailReference: current?.emailReference ?? null,
      attachmentId: input.attachmentId ?? current?.attachmentId ?? null,
      attachmentName:
        input.attachmentName?.trim() ||
        current?.attachmentName ||
        `${flight.flightNumber}_Final_HQ_Manifest.pdf`,
      submittedByName: current?.submittedByName ?? user.fullName,
      submittedAt: current?.submittedAt ?? nowIso,
      lockedByName: user.fullName,
      lockedAt: nowIso,
      updatedAt: nowIso,
    };

    store.manifests.push(locked);
    recomputeVariancesForFlight(store, flight.id);

    appendAuditLog(store, {
      entityType: 'MANIFEST',
      entityId: flight.id,
      action: 'STAGE2_MAIN_AIRLINE_LOCK',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason:
        input.offloadReason?.trim() ||
        (input.offloadedPax > 0
          ? `Main HQ locked manifest with ${input.offloadedPax} self-offloaded pax`
          : 'Main HQ confirmed and locked final daily manifest'),
      beforeData,
      afterData: {
        flightNumber: flight.flightNumber,
        versionNo: locked.versionNo,
        stage: locked.stage,
        adultPax: locked.adultPax,
        infantPax: locked.infantPax,
        exemptPax: locked.exemptPax,
        totalPax: locked.adultPax + locked.infantPax,
        offloadedPax: locked.offloadedPax,
      },
    });

    return enrichFlight(store, flight);
  },

  requestPostLockAmendment(
    user: SessionUser,
    input: {
      flightId: string;
      reasonCode: AmendmentReasonCode;
      reasonNotes: string;
      proposedAdultPax: number;
      proposedInfantPax: number;
      proposedExemptPax: number;
      proposedOffloadedPax: number;
      proofPdfId?: string;
      proofPdfName: string;
    }
  ): ManifestAmendmentRequest {
    const store = getStore();
    const flight = store.flights.find((f) => f.id === input.flightId);
    if (!flight) throw new DomainError('Flight not found', 404);
    if (!canAccessAirlineData(user, flight.airlineId)) {
      throw new DomainError('Forbidden: Airline tenant isolation breach.', 403);
    }

    const current = store.manifests.find(
      (m) => m.flightId === flight.id && m.isCurrent
    );
    if (!current || current.stage !== 'MAIN_AIRLINE_LOCKED') {
      throw new DomainError(
        'Amendments apply only to MAIN_AIRLINE_LOCKED manifests.',
        400
      );
    }

    // BR-09: Mandatory Final Flight Manifest PDF
    const pdfName = input.proofPdfName.trim();
    if (!pdfName || !pdfName.toLowerCase().endsWith('.pdf')) {
      throw new DomainError(
        'BR-09 Violation: A Final Flight Manifest PDF attachment (.pdf) is mandatory for post-lock amendments.',
        400
      );
    }

    const existingPending = store.amendments.find(
      (a) => a.flightId === flight.id && a.status === 'PENDING_DUAL_APPROVAL'
    );
    if (existingPending) {
      throw new DomainError(
        'An amendment request is already pending dual approval for this flight.',
        409
      );
    }

    const reqRecord: ManifestAmendmentRequest = {
      id: `amd-${crypto.randomUUID().slice(0, 8)}`,
      flightId: flight.id,
      manifestId: current.id,
      airlineId: flight.airlineId,
      reasonCode: input.reasonCode,
      reasonNotes: input.reasonNotes.trim(),
      proposedAdultPax: input.proposedAdultPax,
      proposedInfantPax: input.proposedInfantPax,
      proposedExemptPax: input.proposedExemptPax,
      proposedOffloadedPax: input.proposedOffloadedPax,
      proofPdfId: input.proofPdfId || null,
      proofPdfName: pdfName,
      status: 'PENDING_DUAL_APPROVAL',
      opsApprovedByName: null,
      opsApprovedAt: null,
      pscApprovedByName: null,
      pscApprovedAt: null,
      rejectedByName: null,
      rejectedAt: null,
      rejectionNotes: null,
      requestedByName: user.fullName,
      createdAt: new Date().toISOString(),
    };

    current.stage = 'AMENDMENT_PENDING';
    store.amendments.unshift(reqRecord);

    appendAuditLog(store, {
      entityType: 'AMENDMENT',
      entityId: reqRecord.id,
      action: 'SUBMIT_POST_LOCK_AMENDMENT',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: `${input.reasonCode}: ${input.reasonNotes}`,
      beforeData: {
        flightNumber: flight.flightNumber,
        versionNo: current.versionNo,
        adultPax: current.adultPax,
        infantPax: current.infantPax,
        exemptPax: current.exemptPax,
      },
      afterData: {
        proposedAdultPax: reqRecord.proposedAdultPax,
        proposedInfantPax: reqRecord.proposedInfantPax,
        proposedExemptPax: reqRecord.proposedExemptPax,
        proposedOffloadedPax: reqRecord.proposedOffloadedPax,
        proofPdfName: reqRecord.proofPdfName,
        status: reqRecord.status,
      },
    });

    return reqRecord;
  },

  actOnAmendment(
    user: SessionUser,
    amendmentId: string,
    action: 'APPROVE_OPS' | 'APPROVE_PSC' | 'REJECT',
    notes?: string
  ): { amendment: ManifestAmendmentRequest; flight: EnrichedFlight } {
    const store = getStore();
    const amd = store.amendments.find((a) => a.id === amendmentId);
    if (!amd) throw new DomainError('Amendment request not found', 404);
    if (amd.status !== 'PENDING_DUAL_APPROVAL') {
      throw new DomainError('Amendment request is already finalized.', 409);
    }

    const flight = store.flights.find((f) => f.id === amd.flightId)!;
    const current = store.manifests.find(
      (m) => m.flightId === flight.id && m.isCurrent
    )!;
    const nowIso = new Date().toISOString();

    if (action === 'REJECT') {
      if (
        !canApproveAmendmentAsOps(user.role) &&
        !canApproveAmendmentAsPsc(user.role)
      ) {
        throw new DomainError(
          'Only Ops Resource or PSC may reject amendments.',
          403
        );
      }
      amd.status = 'REJECTED';
      amd.rejectedByName = user.fullName;
      amd.rejectedAt = nowIso;
      amd.rejectionNotes = notes?.trim() || 'Rejected during review';
      current.stage = 'MAIN_AIRLINE_LOCKED';

      appendAuditLog(store, {
        entityType: 'AMENDMENT',
        entityId: amd.id,
        action: 'REJECT_AMENDMENT',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        reason: amd.rejectionNotes,
        beforeData: { status: 'PENDING_DUAL_APPROVAL' },
        afterData: {
          status: 'REJECTED',
          manifestVersionUnchanged: current.versionNo,
        },
      });

      return { amendment: amd, flight: enrichFlight(store, flight) };
    }

    if (action === 'APPROVE_OPS') {
      if (!canApproveAmendmentAsOps(user.role)) {
        throw new DomainError(
          'Forbidden: Operations Planning / Resource approval required.',
          403
        );
      }
      amd.opsApprovedByName = user.fullName;
      amd.opsApprovedAt = nowIso;
    }

    if (action === 'APPROVE_PSC') {
      if (!canApproveAmendmentAsPsc(user.role)) {
        throw new DomainError('Forbidden: PSC approval required.', 403);
      }
      amd.pscApprovedByName = user.fullName;
      amd.pscApprovedAt = nowIso;
    }

    // BR-09: Only generate manifest version + 1 once BOTH Operations AND PSC approve!
    if (amd.opsApprovedAt && amd.pscApprovedAt) {
      const beforeManifest = {
        versionNo: current.versionNo,
        adultPax: current.adultPax,
        infantPax: current.infantPax,
        exemptPax: current.exemptPax,
        offloadedPax: current.offloadedPax,
      };
      current.isCurrent = false;
      current.stage = 'MAIN_AIRLINE_LOCKED';

      const newVersion: FlightManifest = {
        ...current,
        id: `man-${crypto.randomUUID().slice(0, 8)}`,
        versionNo: current.versionNo + 1,
        isCurrent: true,
        stage: 'MAIN_AIRLINE_LOCKED',
        adultPax: amd.proposedAdultPax,
        infantPax: amd.proposedInfantPax,
        exemptPax: amd.proposedExemptPax,
        offloadedPax: amd.proposedOffloadedPax,
        offloadReason: `${amd.reasonCode}: ${amd.reasonNotes}`,
        attachmentId: amd.proofPdfId ?? current.attachmentId ?? null,
        attachmentName: amd.proofPdfName,
        lockedByName: `${amd.opsApprovedByName} + ${amd.pscApprovedByName}`,
        lockedAt: nowIso,
        updatedAt: nowIso,
      };
      store.manifests.push(newVersion);
      amd.status = 'APPROVED';
      recomputeVariancesForFlight(store, flight.id);

      appendAuditLog(store, {
        entityType: 'AMENDMENT',
        entityId: amd.id,
        action: 'DUAL_APPROVE_AMENDMENT_VERSION_BUMP',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        reason: `Dual approval complete (Ops + PSC). Manifest bumped v${beforeManifest.versionNo} -> v${newVersion.versionNo}.`,
        beforeData: beforeManifest,
        afterData: {
          versionNo: newVersion.versionNo,
          adultPax: newVersion.adultPax,
          infantPax: newVersion.infantPax,
          exemptPax: newVersion.exemptPax,
          offloadedPax: newVersion.offloadedPax,
          proofPdfName: amd.proofPdfName,
        },
      });
    } else {
      appendAuditLog(store, {
        entityType: 'AMENDMENT',
        entityId: amd.id,
        action:
          action === 'APPROVE_OPS'
            ? 'AMENDMENT_OPS_APPROVED_AWAITING_PSC'
            : 'AMENDMENT_PSC_APPROVED_AWAITING_OPS',
        actorId: user.id,
        actorName: user.fullName,
        actorRole: user.role,
        reason:
          'Partial dual approval recorded; awaiting second department sign-off.',
        beforeData: { manifestVersion: current.versionNo },
        afterData: {
          opsApprovedBy: amd.opsApprovedByName,
          pscApprovedBy: amd.pscApprovedByName,
          manifestVersionUnchanged: current.versionNo,
        },
      });
    }

    return { amendment: amd, flight: enrichFlight(store, flight) };
  },

  listAmendments(user: SessionUser): ManifestAmendmentRequest[] {
    const store = getStore();
    return store.amendments.filter((a) =>
      canAccessAirlineData(user, a.airlineId)
    );
  },

  resolveVariance(
    user: SessionUser,
    varianceId: string,
    input: { status: 'RESOLVED' | 'WAIVED'; resolutionNotes: string }
  ): VarianceRecord {
    const store = getStore();
    const v = store.variances.find((item) => item.id === varianceId);
    if (!v) throw new DomainError('Variance record not found', 404);

    if (
      v.status === 'DISPUTE_PENDING_FINANCE' &&
      user.role !== 'FINANCE_MANAGER' &&
      user.role !== 'SYSTEM_ADMIN'
    ) {
      throw new DomainError(
        'BR-06: Diverted-vs-Cancelled disputes require Finance Manager ruling.',
        403
      );
    }

    const beforeStatus = v.status;
    v.status = input.status;
    v.resolutionNotes = input.resolutionNotes.trim();
    v.resolvedByName = user.fullName;
    v.resolvedAt = new Date().toISOString();

    appendAuditLog(store, {
      entityType: 'VARIANCE',
      entityId: v.id,
      action:
        beforeStatus === 'DISPUTE_PENDING_FINANCE'
          ? 'FINANCE_RULING_RECORDED'
          : 'VARIANCE_RESOLVED',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: v.resolutionNotes,
      beforeData: { ruleCode: v.ruleCode, status: beforeStatus },
      afterData: {
        ruleCode: v.ruleCode,
        status: v.status,
        resolutionNotes: v.resolutionNotes,
      },
    });

    return v;
  },

  getResourceLockSummary(): ResourceAirlineLockSummary[] {
    const store = getStore();
    return store.airlines
      .filter((a) => a.carrierType !== 'GA_CHARTER')
      .map((airline) => {
        const billableFlights = store.flights.filter(
          (f) => f.airlineId === airline.id && f.isPscBillable
        );
        let lockedFlights = 0;
        let provisionalFlights = 0;
        let missingOrPendingFlights = 0;

        for (const f of billableFlights) {
          const cur = store.manifests.find(
            (m) => m.flightId === f.id && m.isCurrent
          );
          if (
            cur &&
            (cur.stage === 'MAIN_AIRLINE_LOCKED' ||
              cur.stage === 'FROZEN_FOR_SOA')
          ) {
            lockedFlights += 1;
          } else if (
            cur &&
            (cur.stage === 'STATION_PROVISIONAL' ||
              cur.stage === 'AMENDMENT_PENDING')
          ) {
            provisionalFlights += 1;
          } else {
            missingOrPendingFlights += 1;
          }
        }

        const total = billableFlights.length;
        return {
          airlineId: airline.id,
          iataCode: airline.iataCode,
          airlineName: airline.name,
          carrierType: airline.carrierType,
          isOnboarded: airline.isOnboarded,
          totalBillableFlights: total,
          lockedFlights,
          provisionalFlights,
          missingOrPendingFlights,
          completionPercent:
            total === 0 ? 100 : Math.round((lockedFlights / total) * 100),
        };
      })
      .filter((summary) => summary.totalBillableFlights > 0);
  },

  updateSettings(
    user: SessionUser,
    patch: Partial<SystemSettings>
  ): SystemSettings {
    const store = getStore();
    const before = { ...store.settings };
    store.settings = { ...store.settings, ...patch };

    // Re-evaluate chargeability & variances across all flights when policy toggles change
    for (const flight of store.flights) {
      const facility = store.facilities.find(
        (f) => f.id === flight.facilityId
      )!;
      const category = store.categories.find(
        (c) => c.id === flight.categoryId
      )!;
      const crossover = computeCrossoverFields({
        checkInStartUtc: flight.checkInStartUtc,
        takeoffOrStdUtc: flight.atdUtc ?? flight.stdUtc,
        billingBasis: store.settings.crossover_billing_basis,
      });
      flight.revenueMonth = crossover.revenueMonth;
      flight.isPscBillable = evaluatePscBillable({
        direction: flight.direction,
        facility,
        category,
        settings: store.settings,
      });
      recomputeVariancesForFlight(store, flight.id);
    }

    appendAuditLog(store, {
      entityType: 'SETTINGS',
      entityId: 'system_settings',
      action: 'UPDATE_POLICY_TOGGLES',
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: 'Updated configurable GAP-01..05 policy settings',
      beforeData: before as unknown as Record<string, unknown>,
      afterData: store.settings as unknown as Record<string, unknown>,
    });

    return store.settings;
  },

  listAuditLogs(user: SessionUser): AuditLogEntry[] {
    const store = getStore();
    if (user.role === 'AIRLINE_STATION' || user.role === 'AIRLINE_HQ') {
      const allowedFlightIds = new Set(
        store.flights
          .filter((f) => f.airlineId === user.airlineId)
          .map((f) => f.id)
      );
      return store.auditLogs.filter((l) => allowedFlightIds.has(l.entityId));
    }
    return store.auditLogs;
  },

  logExport(user: SessionUser, format: 'XLSX' | 'PDF', rowCount: number) {
    const store = getStore();
    appendAuditLog(store, {
      entityType: 'EXPORT',
      entityId: `reconciliation-${format.toLowerCase()}`,
      action: `DOWNLOAD_RECONCILIATION_${format}`,
      actorId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      reason: `Exported ${rowCount} flight rows with inline crossover remarks`,
      beforeData: null,
      afterData: { format, rowCount },
    });
  },
};
