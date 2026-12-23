export type UserRole =
  | 'SYSTEM_ADMIN'
  | 'FINANCE_MANAGER'
  | 'OPS_PLANNING'
  | 'AIRSIDE_OPS'
  | 'PSC'
  | 'BILLING_AR'
  | 'TREASURY'
  | 'AIRLINE_STATION'
  | 'AIRLINE_HQ';

export type CarrierType = 'INTERNATIONAL' | 'DOMESTIC' | 'GA_CHARTER';

export type OpsFlightStatus =
  | 'SCHEDULED'
  | 'BOARDING'
  | 'DEPARTED'
  | 'DIVERTED'
  | 'CANCELLED'
  | 'RETURN_TO_BAY';

export type ManifestStage =
  | 'PENDING_MANIFEST'
  | 'OVERDUE_MISSING'
  | 'STATION_PROVISIONAL'
  | 'MAIN_AIRLINE_LOCKED'
  | 'AMENDMENT_PENDING'
  | 'FROZEN_FOR_SOA';

export type SubmissionChannel =
  'PORTAL_WEB' | 'PORTAL_CSV' | 'UPLOAD_ON_BEHALF';

export type ReportedFlightStatus = 'DEPARTED' | 'DIVERTED' | 'CANCELLED';

export type VarianceRuleCode =
  | 'TOTAL_MISMATCH'
  | 'BREAKDOWN_MISMATCH'
  | 'MISSING_MANIFEST'
  | 'STATUS_CONFLICT'
  | 'CROSSOVER_FLAG';

export type VarianceSeverity = 'INFO' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type VarianceStatus =
  'OPEN' | 'DISPUTE_PENDING_FINANCE' | 'RESOLVED' | 'WAIVED';

export type AmendmentReasonCode =
  | 'SELF_OFFLOAD'
  | 'INFANT_CORRECTION'
  | 'EXEMPTION_ADJUSTMENT'
  | 'STATUS_CORRECTION'
  | 'OTHER';

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  airlineId: string | null;
  airlineCode?: string | null;
  airlineName?: string | null;
  department: string;
}

export interface Airline {
  id: string;
  iataCode: string;
  icaoCode: string;
  name: string;
  carrierType: CarrierType;
  counterRefundApplicable: boolean;
  isOnboarded: boolean;
  isActive: boolean;
  billingEmail: string;
}

export interface MasterFacility {
  id: string;
  code: string;
  name: string;
  isPscChargeable: boolean;
  isLeaseRevenueShare: boolean;
  isActive: boolean;
}

export interface MasterFlightCategory {
  id: string;
  code: string;
  label: string;
  defaultPscBillable: boolean;
  isActive: boolean;
}

export interface SystemSettings {
  portal_upload_sla_minutes: number;
  portal_upload_grace_minutes: number;
  exemption_window_hours: number;
  variance_dispute_sla_days: number;
  bill_diverted_marked_cancelled: boolean;
  exclude_cargo_bsp_from_psc: boolean;
  crossover_billing_basis: 'CHECK_IN_MONTH' | 'TAKEOFF_MONTH';
  crossover_report_mode: 'INLINE_MAIN_ONLY';
  auto_deduct_acknowledged_refunds_on_soa: boolean;
}

export interface FlightRecord {
  id: string;
  fmDate: string; // YYYY-MM-DD in Asia/Manila (takeoff date)
  checkInDate: string; // YYYY-MM-DD in Asia/Manila
  revenueMonth: string; // YYYY-MM
  flightNumber: string;
  direction: 'DEPARTURE' | 'ARRIVAL';
  airlineId: string;
  facilityId: string;
  categoryId: string;
  aircraftType: string;
  tailNumber: string;
  originIata: string;
  destinationIata: string;
  bayNumber: string;
  checkInStartUtc: string;
  stdUtc: string;
  atdUtc: string | null;
  opsStatus: OpsFlightStatus;
  opsAdultPax: number;
  opsInfantPax: number;
  opsExemptPax: number;
  isCrossoverDay: boolean;
  isPscBillable: boolean;
  isGaAdvisory: boolean;
  remarks: string;
  rowVersion: number;
  updatedAt: string;
  updatedByName: string;
}

export interface FlightManifest {
  id: string;
  flightId: string;
  airlineId: string;
  versionNo: number;
  isCurrent: boolean;
  stage: ManifestStage;
  submissionChannel: SubmissionChannel;
  reportedStatus: ReportedFlightStatus;
  adultPax: number;
  infantPax: number;
  exemptPax: number;
  offloadedPax: number;
  offloadReason: string | null;
  emailReference: string | null;
  attachmentId?: string | null;
  attachmentName: string | null;
  submittedByName: string | null;
  submittedAt: string | null;
  lockedByName: string | null;
  lockedAt: string | null;
  updatedAt: string;
}

export interface ManifestAmendmentRequest {
  id: string;
  flightId: string;
  manifestId: string;
  airlineId: string;
  reasonCode: AmendmentReasonCode;
  reasonNotes: string;
  proposedAdultPax: number;
  proposedInfantPax: number;
  proposedExemptPax: number;
  proposedOffloadedPax: number;
  proofPdfId?: string | null;
  proofPdfName: string;
  status: 'PENDING_DUAL_APPROVAL' | 'APPROVED' | 'REJECTED';
  opsApprovedByName: string | null;
  opsApprovedAt: string | null;
  pscApprovedByName: string | null;
  pscApprovedAt: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectionNotes: string | null;
  requestedByName: string;
  createdAt: string;
}

export interface VarianceRecord {
  id: string;
  flightId: string;
  airlineId: string;
  ruleCode: VarianceRuleCode;
  severity: VarianceSeverity;
  status: VarianceStatus;
  summary: string;
  diffPayload: Record<string, unknown>;
  resolutionNotes: string | null;
  resolvedByName: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  entityType:
    'FLIGHT' | 'MANIFEST' | 'AMENDMENT' | 'VARIANCE' | 'SETTINGS' | 'EXPORT';
  entityId: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  reason: string | null;
  beforeData: Record<string, unknown> | null;
  afterData: Record<string, unknown> | null;
  createdAt: string;
}

export interface EnrichedFlight extends FlightRecord {
  airline: Airline;
  facility: MasterFacility;
  category: MasterFlightCategory;
  currentManifest: FlightManifest | null;
  manifestHistory: FlightManifest[];
  variances: VarianceRecord[];
  pendingAmendment: ManifestAmendmentRequest | null;
  inlineCrossoverRemark: string | null;
  isPscReady: boolean;
  nextDayCutoffUtc: string;
  minutesSinceAtd: number | null;
}

export interface ResourceAirlineLockSummary {
  airlineId: string;
  iataCode: string;
  airlineName: string;
  carrierType: CarrierType;
  isOnboarded: boolean;
  totalBillableFlights: number;
  lockedFlights: number;
  provisionalFlights: number;
  missingOrPendingFlights: number;
  completionPercent: number;
}
