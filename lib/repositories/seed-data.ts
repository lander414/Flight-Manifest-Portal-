import { evaluatePscBillable } from '@/lib/domain/chargeability';
import { computeCrossoverFields } from '@/lib/domain/timezone';
import { evaluateFlightVariances } from '@/lib/domain/variance-engine';
import type {
  Airline,
  AuditLogEntry,
  FlightManifest,
  FlightRecord,
  ManifestAmendmentRequest,
  MasterFacility,
  MasterFlightCategory,
  SystemSettings,
  VarianceRecord,
} from '@/lib/domain/types';

export const DEMO_REFERENCE_NOW_UTC = '2026-12-01T08:00:00.000Z'; // 16:00 PHT Dec 1, 2026

export const INITIAL_SETTINGS: SystemSettings = {
  portal_upload_sla_minutes: 30,
  portal_upload_grace_minutes: 60,
  exemption_window_hours: 24,
  variance_dispute_sla_days: 3,
  bill_diverted_marked_cancelled: false,
  exclude_cargo_bsp_from_psc: true,
  crossover_billing_basis: 'CHECK_IN_MONTH',
  crossover_report_mode: 'INLINE_MAIN_ONLY',
  auto_deduct_acknowledged_refunds_on_soa: false,
};

export const INITIAL_FACILITIES: MasterFacility[] = [
  {
    id: 'fac-mtb',
    code: 'MTB',
    name: 'Main Terminal Building',
    isPscChargeable: true,
    isLeaseRevenueShare: false,
    isActive: true,
  },
  {
    id: 'fac-contingency',
    code: 'CONTINGENCY',
    name: 'Contingency Terminal / Bay',
    isPscChargeable: true,
    isLeaseRevenueShare: false,
    isActive: true,
  },
  {
    id: 'fac-air-mabuhay',
    code: 'AIR_MABUHAY',
    name: 'Air Mabuhay Lounge (PAGSS)',
    isPscChargeable: false,
    isLeaseRevenueShare: true,
    isActive: true,
  },
  {
    id: 'fac-alphaland',
    code: 'ALPHALAND',
    name: 'Alphaland Aviation Hangar',
    isPscChargeable: false,
    isLeaseRevenueShare: true,
    isActive: true,
  },
  {
    id: 'fac-dornier',
    code: 'DORNIER',
    name: 'Dornier Technology Inc.',
    isPscChargeable: false,
    isLeaseRevenueShare: false,
    isActive: true,
  },
];

export const INITIAL_CATEGORIES: MasterFlightCategory[] = [
  {
    id: 'cat-commercial',
    code: 'COMMERCIAL',
    label: 'Commercial',
    defaultPscBillable: true,
    isActive: true,
  },
  {
    id: 'cat-charter',
    code: 'CHARTER',
    label: 'Charter',
    defaultPscBillable: true,
    isActive: true,
  },
  {
    id: 'cat-genav',
    code: 'GENAV',
    label: 'General Aviation (GenAv)',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-ferry-ga',
    code: 'FERRY_GA',
    label: 'Ferry - GA',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-special',
    code: 'SPECIAL',
    label: 'Special Flight',
    defaultPscBillable: true,
    isActive: true,
  },
  {
    id: 'cat-cargo-bsp',
    code: 'CARGO_BSP',
    label: 'Cargo / BSP',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-medevac',
    code: 'MEDEVAC',
    label: 'Medevac',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-vip',
    code: 'VIP',
    label: 'VIP',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-govt',
    code: 'GOVT',
    label: 'Government',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-refuel',
    code: 'REFUEL',
    label: 'Tech / Refuel',
    defaultPscBillable: false,
    isActive: true,
  },
  {
    id: 'cat-preposition',
    code: 'PREPOSITION',
    label: 'Preposition',
    defaultPscBillable: false,
    isActive: true,
  },
];

export const INITIAL_AIRLINES: Airline[] = [
  {
    id: 'air-sq',
    iataCode: 'SQ',
    icaoCode: 'SIA',
    name: 'Singapore Airlines',
    carrierType: 'INTERNATIONAL',
    counterRefundApplicable: true,
    isOnboarded: true,
    isActive: true,
    billingEmail: 'crk-billing@singaporeair.example',
  },
  {
    id: 'air-pr',
    iataCode: 'PR',
    icaoCode: 'PAL',
    name: 'Philippine Airlines',
    carrierType: 'DOMESTIC',
    counterRefundApplicable: false,
    isOnboarded: true,
    isActive: true,
    billingEmail: 'crk-billing@pal.example',
  },
  {
    id: 'air-5j',
    iataCode: '5J',
    icaoCode: 'CEB',
    name: 'Cebu Pacific',
    carrierType: 'INTERNATIONAL',
    counterRefundApplicable: true,
    isOnboarded: true,
    isActive: true,
    billingEmail: 'crk-billing@cebupacific.example',
  },
  {
    id: 'air-ke',
    iataCode: 'KE',
    icaoCode: 'KAL',
    name: 'Korean Air',
    carrierType: 'INTERNATIONAL',
    counterRefundApplicable: true,
    isOnboarded: true,
    isActive: true,
    billingEmail: 'crk-billing@koreanair.example',
  },
  {
    id: 'air-ek',
    iataCode: 'EK',
    icaoCode: 'UAE',
    name: 'Emirates',
    carrierType: 'INTERNATIONAL',
    counterRefundApplicable: true,
    isOnboarded: true,
    isActive: true,
    billingEmail: 'crk-billing@emirates.example',
  },
  {
    id: 'air-z2',
    iataCode: 'Z2',
    icaoCode: 'APG',
    name: 'Philippines AirAsia',
    carrierType: 'DOMESTIC',
    counterRefundApplicable: false,
    isOnboarded: false,
    isActive: true,
    billingEmail: 'crk-station@airasia.example',
  },
  {
    id: 'air-ga',
    iataCode: 'GA',
    icaoCode: 'GEN',
    name: 'Air Mabuhay General Aviation',
    carrierType: 'GA_CHARTER',
    counterRefundApplicable: false,
    isOnboarded: false,
    isActive: true,
    billingEmail: 'ops@airmabuhay.example',
  },
];

function buildFlight(params: {
  id: string;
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
  opsStatus: FlightRecord['opsStatus'];
  opsAdultPax: number;
  opsInfantPax: number;
  opsExemptPax: number;
  isGaAdvisory?: boolean;
  remarks: string;
}): FlightRecord {
  const facility = INITIAL_FACILITIES.find((f) => f.id === params.facilityId)!;
  const category = INITIAL_CATEGORIES.find((c) => c.id === params.categoryId)!;
  const crossover = computeCrossoverFields({
    checkInStartUtc: params.checkInStartUtc,
    takeoffOrStdUtc: params.atdUtc ?? params.stdUtc,
    billingBasis: INITIAL_SETTINGS.crossover_billing_basis,
  });

  return {
    id: params.id,
    fmDate: crossover.fmDate,
    checkInDate: crossover.checkInDate,
    revenueMonth: crossover.revenueMonth,
    flightNumber: params.flightNumber,
    direction: 'DEPARTURE',
    airlineId: params.airlineId,
    facilityId: params.facilityId,
    categoryId: params.categoryId,
    aircraftType: params.aircraftType,
    tailNumber: params.tailNumber,
    originIata: 'CRK',
    destinationIata: params.destinationIata,
    bayNumber: params.bayNumber,
    checkInStartUtc: params.checkInStartUtc,
    stdUtc: params.stdUtc,
    atdUtc: params.atdUtc,
    opsStatus: params.opsStatus,
    opsAdultPax: params.opsAdultPax,
    opsInfantPax: params.opsInfantPax,
    opsExemptPax: params.opsExemptPax,
    isCrossoverDay: crossover.isCrossoverDay,
    isPscBillable: evaluatePscBillable({
      direction: 'DEPARTURE',
      facility,
      category,
      settings: INITIAL_SETTINGS,
    }),
    isGaAdvisory: Boolean(params.isGaAdvisory),
    remarks: params.remarks,
    rowVersion: 1,
    updatedAt: DEMO_REFERENCE_NOW_UTC,
    updatedByName: 'Ms. Sheymie Dizon (Ops Planning)',
  };
}

/**
 * Clean Step-1 Demo Preset (Default):
 * Only 2 freshly departed flights waiting for Airline Manifest Upload,
 * with zero pre-filled manifests, zero pre-baked alerts, and empty activity history
 * so you can walk through Step 1 -> Lock -> Discrepancy -> Billing cleanly from scratch.
 */
export function createCleanStep1SeedState() {
  const flights: FlightRecord[] = [
    buildFlight({
      id: 'flt-ek338',
      flightNumber: 'EK338',
      airlineId: 'air-ek',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'B777-300ER',
      tailNumber: 'A6-ENH',
      destinationIata: 'DXB',
      bayNumber: 'B18',
      checkInStartUtc: '2026-12-01T05:00:00.000Z', // 13:00 PHT Dec 1
      stdUtc: '2026-12-01T07:35:00.000Z', // 15:35 PHT Dec 1
      atdUtc: '2026-12-01T07:40:00.000Z', // 15:40 PHT Dec 1 (20m post-ATD)
      opsStatus: 'DEPARTED',
      opsAdultPax: 196,
      opsInfantPax: 0,
      opsExemptPax: 22,
      remarks: 'Departed from MTB — ready for Emirates Station manifest upload',
    }),
    buildFlight({
      id: 'flt-5j612',
      flightNumber: '5J612',
      airlineId: 'air-5j',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A320neo',
      tailNumber: 'RP-C4129',
      destinationIata: 'HKG',
      bayNumber: 'B11',
      checkInStartUtc: '2026-12-01T05:15:00.000Z', // 13:15 PHT Dec 1
      stdUtc: '2026-12-01T07:40:00.000Z', // 15:40 PHT Dec 1
      atdUtc: '2026-12-01T07:45:00.000Z', // 15:45 PHT Dec 1 (15m post-ATD)
      opsStatus: 'DEPARTED',
      opsAdultPax: 178,
      opsInfantPax: 2,
      opsExemptPax: 0,
      remarks:
        'Departed from MTB — ready for Cebu Pacific manifest upload (Ops counted 178A / 2I)',
    }),
  ];

  return {
    settings: { ...INITIAL_SETTINGS },
    facilities: INITIAL_FACILITIES.map((f) => ({ ...f })),
    categories: INITIAL_CATEGORIES.map((c) => ({ ...c })),
    airlines: INITIAL_AIRLINES.map((a) => ({ ...a })),
    flights,
    manifests: [] as FlightManifest[],
    amendments: [] as ManifestAmendmentRequest[],
    variances: [] as VarianceRecord[],
    auditLogs: [] as AuditLogEntry[],
  };
}

export function createInitialSeedState() {
  // The 8 Must-Pass Edge Cases & Demo Flights from Master Developer Context Section 8
  const flights: FlightRecord[] = [
    // 1. SQ915 CRK-SIN: Clean matched International flight
    buildFlight({
      id: 'flt-sq915',
      flightNumber: 'SQ915',
      airlineId: 'air-sq',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'B737-8 MAX',
      tailNumber: '9V-MBH',
      destinationIata: 'SIN',
      bayNumber: 'B14',
      checkInStartUtc: '2026-12-01T01:30:00.000Z', // 09:30 PHT Dec 1
      stdUtc: '2026-12-01T04:00:00.000Z', // 12:00 PHT Dec 1
      atdUtc: '2026-12-01T04:08:00.000Z', // 12:08 PHT Dec 1
      opsStatus: 'DEPARTED',
      opsAdultPax: 146,
      opsInfantPax: 4,
      opsExemptPax: 2,
      remarks: 'Clean International commercial departure — matched & PSC Ready',
    }),
    // 2. PR2831 CRK-CEB: Clean matched Domestic flight (counter_refund_applicable = FALSE)
    buildFlight({
      id: 'flt-pr2831',
      flightNumber: 'PR2831',
      airlineId: 'air-pr',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A321-231',
      tailNumber: 'RP-C9908',
      destinationIata: 'CEB',
      bayNumber: 'B08',
      checkInStartUtc: '2026-12-01T00:00:00.000Z', // 08:00 PHT Dec 1
      stdUtc: '2026-12-01T02:15:00.000Z', // 10:15 PHT Dec 1
      atdUtc: '2026-12-01T02:20:00.000Z', // 10:20 PHT Dec 1
      opsStatus: 'DEPARTED',
      opsAdultPax: 162,
      opsInfantPax: 3,
      opsExemptPax: 0,
      remarks: 'Domestic commercial — counter refund excluded per Treasury Q2',
    }),
    // 3. 5J612 CRK-HKG: Undeclared Infant (178A/2I=180 vs 180A/0I=180) -> BREAKDOWN_MISMATCH
    buildFlight({
      id: 'flt-5j612',
      flightNumber: '5J612',
      airlineId: 'air-5j',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A320neo',
      tailNumber: 'RP-C4129',
      destinationIata: 'HKG',
      bayNumber: 'B11',
      checkInStartUtc: '2026-12-01T01:00:00.000Z', // 09:00 PHT Dec 1
      stdUtc: '2026-12-01T03:30:00.000Z', // 11:30 PHT Dec 1
      atdUtc: '2026-12-01T03:35:00.000Z', // 11:35 PHT Dec 1
      opsStatus: 'DEPARTED',
      opsAdultPax: 178,
      opsInfantPax: 2,
      opsExemptPax: 0,
      remarks:
        'Ops counted 2 infants at boarding gate; airline reported 180 Adults / 0 Infants',
    }),
    // 4. 5J321 CRK-MNL: Diverted Marked Cancelled -> STATUS_CONFLICT -> DISPUTE_PENDING_FINANCE
    buildFlight({
      id: 'flt-5j321',
      flightNumber: '5J321',
      airlineId: 'air-5j',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A320-214',
      tailNumber: 'RP-C3274',
      destinationIata: 'MNL',
      bayNumber: 'B09',
      checkInStartUtc: '2026-12-01T02:00:00.000Z', // 10:00 PHT Dec 1
      stdUtc: '2026-12-01T04:30:00.000Z', // 12:30 PHT Dec 1
      atdUtc: '2026-12-01T04:42:00.000Z', // 12:42 PHT Dec 1
      opsStatus: 'DIVERTED',
      opsAdultPax: 153,
      opsInfantPax: 2,
      opsExemptPax: 0,
      remarks:
        'Physically departed & used MTB facilities before weather diversion; airline marked CANCELLED',
    }),
    // 5. KE624 CRK-ICN: Midnight Crossover (Nov 30 22:30 PHT check-in / Dec 1 00:15 PHT takeoff)
    buildFlight({
      id: 'flt-ke624',
      flightNumber: 'KE624',
      airlineId: 'air-ke',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A330-300',
      tailNumber: 'HL8026',
      destinationIata: 'ICN',
      bayNumber: 'B16',
      checkInStartUtc: '2026-11-30T14:30:00.000Z', // 2026-11-30 22:30 PHT
      stdUtc: '2026-11-30T16:05:00.000Z', // 2026-12-01 00:05 PHT
      atdUtc: '2026-11-30T16:15:00.000Z', // 2026-12-01 00:15 PHT
      opsStatus: 'DEPARTED',
      opsAdultPax: 212,
      opsInfantPax: 3,
      opsExemptPax: 5,
      remarks:
        'Check-in opened Nov 30 22:30 PHT; physical takeoff Dec 1 00:15 PHT',
    }),
    // 6. EK337 CRK-DXB: Self-Offload Two-Stage Lock (Station 245 -> HQ locks 243 + 2 offloaded)
    buildFlight({
      id: 'flt-ek337',
      flightNumber: 'EK337',
      airlineId: 'air-ek',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'B777-300ER',
      tailNumber: 'A6-EPU',
      destinationIata: 'DXB',
      bayNumber: 'B18',
      checkInStartUtc: '2026-12-01T00:30:00.000Z', // 08:30 PHT Dec 1
      stdUtc: '2026-12-01T03:00:00.000Z', // 11:00 PHT Dec 1
      atdUtc: '2026-12-01T03:12:00.000Z', // 11:12 PHT Dec 1
      opsStatus: 'DEPARTED',
      opsAdultPax: 239,
      opsInfantPax: 4,
      opsExemptPax: 12,
      remarks:
        '2 last-minute medical self-offloads confirmed by Emirates Main HQ lock',
    }),
    // 6b. EK338 CRK-DXB: Newly departed flight awaiting live Airline Station Upload (20m post-ATD, within SLA)
    buildFlight({
      id: 'flt-ek338',
      flightNumber: 'EK338',
      airlineId: 'air-ek',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'B777-300ER',
      tailNumber: 'A6-ENH',
      destinationIata: 'DXB',
      bayNumber: 'B19',
      checkInStartUtc: '2026-12-01T05:00:00.000Z', // 13:00 PHT Dec 1
      stdUtc: '2026-12-01T07:35:00.000Z', // 15:35 PHT Dec 1
      atdUtc: '2026-12-01T07:40:00.000Z', // 15:40 PHT Dec 1 (20m before 16:00 PHT ref — within upload SLA)
      opsStatus: 'DEPARTED',
      opsAdultPax: 196,
      opsInfantPax: 0,
      opsExemptPax: 22,
      remarks:
        'Recently departed — awaiting airline Station Agent manifest upload',
    }),
    // 7. Z2881 CRK-MPH: Missing Manifest SLA Breach (>60m post-ATD, no upload)
    buildFlight({
      id: 'flt-z2881',
      flightNumber: 'Z2881',
      airlineId: 'air-z2',
      facilityId: 'fac-mtb',
      categoryId: 'cat-commercial',
      aircraftType: 'A320-216',
      tailNumber: 'RP-C8955',
      destinationIata: 'MPH',
      bayNumber: 'B05',
      checkInStartUtc: '2026-12-01T03:00:00.000Z', // 11:00 PHT Dec 1
      stdUtc: '2026-12-01T05:15:00.000Z', // 13:15 PHT Dec 1
      atdUtc: '2026-12-01T05:25:00.000Z', // 13:25 PHT Dec 1 (155 mins before 16:00 PHT ref)
      opsStatus: 'DEPARTED',
      opsAdultPax: 138,
      opsInfantPax: 2,
      opsExemptPax: 0,
      remarks:
        'Non-onboarded station — emailed manifest pending Upload on Behalf',
    }),
    // 8. GA-8891 CRK-HKG: Air Mabuhay GA Flight (is_psc_billable = false, Lease Share)
    buildFlight({
      id: 'flt-ga8891',
      flightNumber: 'GA-8891',
      airlineId: 'air-ga',
      facilityId: 'fac-air-mabuhay',
      categoryId: 'cat-genav',
      aircraftType: 'Gulfstream G650',
      tailNumber: 'B-KGA',
      destinationIata: 'HKG',
      bayNumber: 'GA-02',
      checkInStartUtc: '2026-12-01T03:30:00.000Z', // 11:30 PHT Dec 1
      stdUtc: '2026-12-01T04:45:00.000Z', // 12:45 PHT Dec 1
      atdUtc: '2026-12-01T04:50:00.000Z', // 12:50 PHT Dec 1
      opsStatus: 'DEPARTED',
      opsAdultPax: 9,
      opsInfantPax: 0,
      opsExemptPax: 0,
      isGaAdvisory: true,
      remarks:
        'GA Flight Advisory via Air Mabuhay Lounge — Lease/Revenue Share (non-PSC)',
    }),
  ];

  const manifests: FlightManifest[] = [
    // SQ915 — Locked clean match
    {
      id: 'man-sq915-v1',
      flightId: 'flt-sq915',
      airlineId: 'air-sq',
      versionNo: 1,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'DEPARTED',
      adultPax: 146,
      infantPax: 4,
      exemptPax: 2,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: null,
      attachmentName: 'SQ915_20261201_Final_Manifest.pdf',
      submittedByName: 'SQ CRK Station Agent',
      submittedAt: '2026-12-01T04:30:00.000Z',
      lockedByName: 'SQ Main HQ Billing',
      lockedAt: '2026-12-01T05:10:00.000Z',
      updatedAt: '2026-12-01T05:10:00.000Z',
    },
    // PR2831 — Locked clean Domestic match
    {
      id: 'man-pr2831-v1',
      flightId: 'flt-pr2831',
      airlineId: 'air-pr',
      versionNo: 1,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_CSV',
      reportedStatus: 'DEPARTED',
      adultPax: 162,
      infantPax: 3,
      exemptPax: 0,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: null,
      attachmentName: 'PR2831_20261201_Final_Manifest.pdf',
      submittedByName: 'PAL CRK Station',
      submittedAt: '2026-12-01T02:45:00.000Z',
      lockedByName: 'PAL Main HQ Revenue',
      lockedAt: '2026-12-01T03:20:00.000Z',
      updatedAt: '2026-12-01T03:20:00.000Z',
    },
    // 5J612 — Undeclared Infant (180A/0I vs Ops 178A/2I -> BREAKDOWN_MISMATCH)
    {
      id: 'man-5j612-v1',
      flightId: 'flt-5j612',
      airlineId: 'air-5j',
      versionNo: 1,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'DEPARTED',
      adultPax: 180,
      infantPax: 0,
      exemptPax: 0,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: null,
      attachmentName: '5J612_20261201_Manifest.pdf',
      submittedByName: '5J CRK Station',
      submittedAt: '2026-12-01T03:55:00.000Z',
      lockedByName: 'Cebu Pacific Main HQ Billing (5J)',
      lockedAt: '2026-12-01T04:40:00.000Z',
      updatedAt: '2026-12-01T04:40:00.000Z',
    },
    // 5J321 — Diverted marked Cancelled -> STATUS_CONFLICT -> Finance queue
    {
      id: 'man-5j321-v1',
      flightId: 'flt-5j321',
      airlineId: 'air-5j',
      versionNo: 1,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'CANCELLED',
      adultPax: 0,
      infantPax: 0,
      exemptPax: 0,
      offloadedPax: 0,
      offloadReason: 'Airline marked flight cancelled post-diversion',
      emailReference: null,
      attachmentName: '5J321_Cancellation_Notice.pdf',
      submittedByName: '5J CRK Station',
      submittedAt: '2026-12-01T05:05:00.000Z',
      lockedByName: 'Cebu Pacific Main HQ Billing (5J)',
      lockedAt: '2026-12-01T05:45:00.000Z',
      updatedAt: '2026-12-01T05:45:00.000Z',
    },
    // KE624 — Midnight Crossover clean locked match
    {
      id: 'man-ke624-v1',
      flightId: 'flt-ke624',
      airlineId: 'air-ke',
      versionNo: 1,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'DEPARTED',
      adultPax: 212,
      infantPax: 3,
      exemptPax: 5,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: null,
      attachmentName: 'KE624_Crossover_Final.pdf',
      submittedByName: 'KE CRK Station',
      submittedAt: '2026-11-30T16:40:00.000Z',
      lockedByName: 'Korean Air HQ Billing',
      lockedAt: '2026-12-01T01:30:00.000Z',
      updatedAt: '2026-12-01T01:30:00.000Z',
    },
    // EK337 — Version 1 (Station Provisional: 245 pax) -> superseded by Version 2
    {
      id: 'man-ek337-v1',
      flightId: 'flt-ek337',
      airlineId: 'air-ek',
      versionNo: 1,
      isCurrent: false,
      stage: 'STATION_PROVISIONAL',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'DEPARTED',
      adultPax: 241,
      infantPax: 4,
      exemptPax: 12,
      offloadedPax: 0,
      offloadReason: null,
      emailReference: null,
      attachmentName: 'EK337_Stage1_Station_Provisional.pdf',
      submittedByName: 'Emirates CRK Station Agent (EK)',
      submittedAt: '2026-12-01T03:35:00.000Z',
      lockedByName: null,
      lockedAt: null,
      updatedAt: '2026-12-01T03:35:00.000Z',
    },
    // EK337 — Version 2 (Main HQ Locked: 243 pax + 2 self-offloaded)
    {
      id: 'man-ek337-v2',
      flightId: 'flt-ek337',
      airlineId: 'air-ek',
      versionNo: 2,
      isCurrent: true,
      stage: 'MAIN_AIRLINE_LOCKED',
      submissionChannel: 'PORTAL_WEB',
      reportedStatus: 'DEPARTED',
      adultPax: 239,
      infantPax: 4,
      exemptPax: 12,
      offloadedPax: 2,
      offloadReason:
        '2 passengers self-offloaded at gate due to family emergency',
      emailReference: null,
      attachmentName: 'EK337_Stage2_HQ_Final_Manifest.pdf',
      submittedByName: 'Emirates CRK Station Agent (EK)',
      submittedAt: '2026-12-01T03:35:00.000Z',
      lockedByName: 'Emirates Main HQ Billing (EK)',
      lockedAt: '2026-12-01T04:55:00.000Z',
      updatedAt: '2026-12-01T04:55:00.000Z',
    },
  ];

  // Auto-evaluate initial 5-rule variances for all 8 flights
  const variances: VarianceRecord[] = [];
  for (const flight of flights) {
    const current =
      manifests.find((m) => m.flightId === flight.id && m.isCurrent) ?? null;
    const evaluated = evaluateFlightVariances({
      flight,
      manifest: current,
      settings: INITIAL_SETTINGS,
      nowUtcIso: DEMO_REFERENCE_NOW_UTC,
    });
    evaluated.forEach((ev, idx) => {
      variances.push({
        id: `var-${flight.id}-${ev.ruleCode.toLowerCase()}-${idx + 1}`,
        flightId: flight.id,
        airlineId: flight.airlineId,
        ruleCode: ev.ruleCode,
        severity: ev.severity,
        status: ev.status,
        summary: ev.summary,
        diffPayload: ev.diffPayload,
        resolutionNotes:
          ev.ruleCode === 'CROSSOVER_FLAG'
            ? 'Auto-tagged inline crossover remark for Billing & Treasury main report.'
            : null,
        resolvedByName:
          ev.ruleCode === 'CROSSOVER_FLAG' ? 'Automated Variance Engine' : null,
        resolvedAt:
          ev.ruleCode === 'CROSSOVER_FLAG' ? DEMO_REFERENCE_NOW_UTC : null,
        createdAt: DEMO_REFERENCE_NOW_UTC,
      });
    });
  }

  const amendments: ManifestAmendmentRequest[] = [];

  const auditLogs: AuditLogEntry[] = [
    {
      id: 'aud-ek337-lock',
      entityType: 'MANIFEST',
      entityId: 'flt-ek337',
      action: 'STAGE2_MAIN_AIRLINE_LOCK',
      actorId: 'usr-ek-hq',
      actorName: 'Emirates Main HQ Billing (EK)',
      actorRole: 'AIRLINE_HQ',
      reason: '2 passengers self-offloaded at gate due to family emergency',
      beforeData: {
        flightNumber: 'EK337',
        versionNo: 1,
        stage: 'STATION_PROVISIONAL',
        adultPax: 241,
        infantPax: 4,
        totalPax: 245,
        offloadedPax: 0,
      },
      afterData: {
        flightNumber: 'EK337',
        versionNo: 2,
        stage: 'MAIN_AIRLINE_LOCKED',
        adultPax: 239,
        infantPax: 4,
        totalPax: 243,
        offloadedPax: 2,
      },
      createdAt: '2026-12-01T04:55:00.000Z',
    },
    {
      id: 'aud-5j321-dispute',
      entityType: 'VARIANCE',
      entityId: 'flt-5j321',
      action: 'AUTO_ROUTE_FINANCE_DISPUTE',
      actorId: 'system-variance-engine',
      actorName: 'Automated Variance Engine',
      actorRole: 'SYSTEM_ADMIN',
      reason: 'BR-06: Ops DIVERTED (155 pax) vs Airline CANCELLED',
      beforeData: { opsStatus: 'DIVERTED', opsTotalPax: 155 },
      afterData: {
        airlineReportedStatus: 'CANCELLED',
        varianceStatus: 'DISPUTE_PENDING_FINANCE',
      },
      createdAt: '2026-12-01T05:45:05.000Z',
    },
    {
      id: 'aud-5j612-breakdown',
      entityType: 'VARIANCE',
      entityId: 'flt-5j612',
      action: 'AUTO_FLAG_BREAKDOWN_MISMATCH',
      actorId: 'system-variance-engine',
      actorName: 'Automated Variance Engine',
      actorRole: 'SYSTEM_ADMIN',
      reason: 'BR-10: Totals match (180) but Adult/Infant split differs',
      beforeData: { opsAdult: 178, opsInfant: 2, opsTotal: 180 },
      afterData: { airlineAdult: 180, airlineInfant: 0, airlineTotal: 180 },
      createdAt: '2026-12-01T04:40:05.000Z',
    },
    {
      id: 'aud-ke624-crossover',
      entityType: 'FLIGHT',
      entityId: 'flt-ke624',
      action: 'AUTO_DETECT_CROSSOVER_DAY',
      actorId: 'usr-ops-planning',
      actorName: 'Ms. Pamela Tejada (Ops Planning)',
      actorRole: 'OPS_PLANNING',
      reason: 'BR-05: Asia/Manila check-in date != takeoff date',
      beforeData: { checkInDate: '2026-11-30', fmDate: '2026-12-01' },
      afterData: {
        isCrossoverDay: true,
        revenueMonth: '2026-11',
        inlineRemark:
          'CROSSOVER DAY: Check-In 2026-11-30 / Takeoff 2026-12-01 (Revenue Month: 2026-11)',
      },
      createdAt: '2026-12-01T01:30:05.000Z',
    },
    {
      id: 'aud-sq915-lock',
      entityType: 'MANIFEST',
      entityId: 'flt-sq915',
      action: 'STAGE2_MAIN_AIRLINE_LOCK',
      actorId: 'usr-sq-hq',
      actorName: 'SQ Main HQ Billing',
      actorRole: 'AIRLINE_HQ',
      reason: 'Clean International manifest confirmed & locked',
      beforeData: { stage: 'STATION_PROVISIONAL', totalPax: 150 },
      afterData: {
        stage: 'MAIN_AIRLINE_LOCKED',
        totalPax: 150,
        openVariances: 0,
      },
      createdAt: '2026-12-01T05:10:00.000Z',
    },
  ];

  return {
    settings: { ...INITIAL_SETTINGS },
    facilities: INITIAL_FACILITIES.map((f) => ({ ...f })),
    categories: INITIAL_CATEGORIES.map((c) => ({ ...c })),
    airlines: INITIAL_AIRLINES.map((a) => ({ ...a })),
    flights,
    manifests,
    amendments,
    variances,
    auditLogs,
  };
}
