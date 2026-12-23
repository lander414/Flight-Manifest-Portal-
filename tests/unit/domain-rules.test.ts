import { beforeEach, describe, expect, it } from 'vitest';
import { DEMO_ACCOUNTS } from '@/lib/auth/session';
import { parseManifestText } from '@/lib/domain/manifest-parser';
import { computeCrossoverFields } from '@/lib/domain/timezone';
import {
  generateReconciliationExcel,
  generateReconciliationPdf,
} from '@/lib/exports/reconciliation-export';
import {
  generateFlightManifestPdf,
  generateSampleDcsTextManifest,
  getStoredPdf,
  saveUploadedManifestFile,
  saveUploadedPdf,
} from '@/lib/repositories/document-store';
import {
  DomainError,
  fmpRepository,
  OptimisticLockError,
  resetFmpStore,
} from '@/lib/repositories/fmp-repository';

const opsUser = DEMO_ACCOUNTS.find((u) => u.role === 'OPS_PLANNING')!;
const pscUser = DEMO_ACCOUNTS.find((u) => u.role === 'PSC')!;
const financeUser = DEMO_ACCOUNTS.find((u) => u.role === 'FINANCE_MANAGER')!;
const ekHqUser = DEMO_ACCOUNTS.find((u) => u.id === 'usr-ek-hq')!;
const ceHqUser = DEMO_ACCOUNTS.find((u) => u.id === 'usr-5j-hq')!;

describe('Flight Manifest Portal — Core Business Rules & 8 Demo Flights', () => {
  beforeEach(() => {
    resetFmpStore('full');
  });

  it('clean Step-1 preset starts uncluttered with 2 flights awaiting airline upload and empty logs', () => {
    resetFmpStore('clean');
    const flights = fmpRepository.listFlights(opsUser);
    expect(flights).toHaveLength(2);
    expect(flights.map((f) => f.flightNumber).sort()).toEqual([
      '5J612',
      'EK338',
    ]);
    expect(flights.every((f) => f.currentManifest === null)).toBe(true);
    expect(fmpRepository.listAuditLogs(opsUser)).toHaveLength(0);
  });

  it('seeds all 8 must-pass edge cases plus EK338 awaiting live airline upload', () => {
    const flights = fmpRepository.listFlights(opsUser);
    expect(flights).toHaveLength(9);

    const byNo = new Map(flights.map((f) => [f.flightNumber, f]));

    // 1. SQ915: Clean matched International -> PSC Ready
    const sq = byNo.get('SQ915')!;
    expect(sq.isPscReady).toBe(true);
    expect(sq.currentManifest?.stage).toBe('MAIN_AIRLINE_LOCKED');

    // 2. PR2831: Clean matched Domestic -> counter_refund_applicable = false, PSC Ready
    const pr = byNo.get('PR2831')!;
    expect(pr.airline.counterRefundApplicable).toBe(false);
    expect(pr.isPscReady).toBe(true);

    // 3. 5J612: Undeclared Infant (178A/2I=180 vs 180A/0I=180) -> BREAKDOWN_MISMATCH only
    const fj612 = byNo.get('5J612')!;
    const fj612Rules = fj612.variances.map((v) => v.ruleCode);
    expect(fj612Rules).toContain('BREAKDOWN_MISMATCH');
    expect(fj612Rules).not.toContain('TOTAL_MISMATCH');
    expect(fj612.isPscReady).toBe(false);

    // 4. 5J321: Diverted vs Cancelled -> STATUS_CONFLICT routed to DISPUTE_PENDING_FINANCE
    const fj321 = byNo.get('5J321')!;
    const statusConflict = fj321.variances.find(
      (v) => v.ruleCode === 'STATUS_CONFLICT'
    );
    expect(statusConflict?.status).toBe('DISPUTE_PENDING_FINANCE');

    // 5. KE624: Midnight Crossover (Nov 30 check-in / Dec 1 takeoff -> Rev Month 2026-11)
    const ke = byNo.get('KE624')!;
    expect(ke.isCrossoverDay).toBe(true);
    expect(ke.checkInDate).toBe('2026-11-30');
    expect(ke.fmDate).toBe('2026-12-01');
    expect(ke.revenueMonth).toBe('2026-11');
    expect(ke.inlineCrossoverRemark).toContain('CROSSOVER DAY');
    expect(ke.isPscReady).toBe(true);

    // 6. EK337: Self-Offload Two-Stage Lock (v1 245 -> v2 243 + 2 offloaded)
    const ek = byNo.get('EK337')!;
    expect(ek.currentManifest?.versionNo).toBe(2);
    expect(ek.currentManifest?.offloadedPax).toBe(2);
    expect(ek.manifestHistory).toHaveLength(2);
    expect(ek.isPscReady).toBe(true);

    // 6b. EK338: Recently departed (20m ago) -> waiting for live Airline Station upload, NOT overdue
    const ek338 = byNo.get('EK338')!;
    expect(ek338.currentManifest).toBeNull();
    expect(ek338.variances.some((v) => v.ruleCode === 'MISSING_MANIFEST')).toBe(
      false
    );

    // 7. Z2881: Missing Manifest SLA Breach
    const z2 = byNo.get('Z2881')!;
    expect(z2.variances.some((v) => v.ruleCode === 'MISSING_MANIFEST')).toBe(
      true
    );

    // 8. GA-8891: Air Mabuhay GA -> non-PSC, zero alerts
    const ga = byNo.get('GA-8891')!;
    expect(ga.isPscBillable).toBe(false);
    expect(ga.variances).toHaveLength(0);
  });

  it('BR-05: computes Asia/Manila crossover dates accurately across UTC boundary', () => {
    const res = computeCrossoverFields({
      checkInStartUtc: '2026-11-30T14:30:00.000Z', // 22:30 PHT Nov 30
      takeoffOrStdUtc: '2026-11-30T16:15:00.000Z', // 00:15 PHT Dec 1
      billingBasis: 'CHECK_IN_MONTH',
    });
    expect(res.checkInDate).toBe('2026-11-30');
    expect(res.fmDate).toBe('2026-12-01');
    expect(res.revenueMonth).toBe('2026-11');
    expect(res.isCrossoverDay).toBe(true);
  });

  it('BR-02: rejects stale concurrent FM edits with 409 OptimisticLockError', () => {
    const sq = fmpRepository.getFlightById(opsUser, 'flt-sq915');
    expect(sq.rowVersion).toBe(1);

    const updated = fmpRepository.updateFlightOptimistic(opsUser, sq.id, {
      rowVersion: 1,
      bayNumber: 'B15',
    });
    expect(updated.rowVersion).toBe(2);

    expect(() =>
      fmpRepository.updateFlightOptimistic(opsUser, sq.id, {
        rowVersion: 1,
        bayNumber: 'B99',
      })
    ).toThrow(OptimisticLockError);
  });

  it('BR-08: resolves Z2881 MISSING_MANIFEST via Upload on Behalf + Stage 2 Lock', () => {
    const afterStage1 = fmpRepository.submitStage1Manifest(opsUser, {
      flightId: 'flt-z2881',
      adultPax: 138,
      infantPax: 2,
      exemptPax: 0,
      reportedStatus: 'DEPARTED',
      submissionChannel: 'UPLOAD_ON_BEHALF',
      emailReference: 'airasia-crk-20261201@example.com',
    });
    expect(afterStage1.currentManifest?.stage).toBe('STATION_PROVISIONAL');
    expect(
      afterStage1.variances.some((v) => v.ruleCode === 'MISSING_MANIFEST')
    ).toBe(false);

    const locked = fmpRepository.lockStage2Manifest(opsUser, {
      flightId: 'flt-z2881',
      adultPax: 138,
      infantPax: 2,
      exemptPax: 0,
      offloadedPax: 0,
      reportedStatus: 'DEPARTED',
    });
    expect(locked.isPscReady).toBe(true);
  });

  it('BR-09: enforces mandatory PDF proof and Ops+PSC dual approval on post-lock amendments', () => {
    // Reject missing PDF
    expect(() =>
      fmpRepository.requestPostLockAmendment(ceHqUser, {
        flightId: 'flt-5j612',
        reasonCode: 'INFANT_CORRECTION',
        reasonNotes: 'Correcting 2 undeclared infants',
        proposedAdultPax: 178,
        proposedInfantPax: 2,
        proposedExemptPax: 0,
        proposedOffloadedPax: 0,
        proofPdfName: '',
      })
    ).toThrow(DomainError);

    // Valid submission with PDF
    const amd = fmpRepository.requestPostLockAmendment(ceHqUser, {
      flightId: 'flt-5j612',
      reasonCode: 'INFANT_CORRECTION',
      reasonNotes: 'Correcting 2 undeclared infants per final manifest',
      proposedAdultPax: 178,
      proposedInfantPax: 2,
      proposedExemptPax: 0,
      proposedOffloadedPax: 0,
      proofPdfName: '5J612_Final_Corrected.pdf',
    });

    // Ops approves first -> version MUST remain v1 until PSC approves too
    const afterOps = fmpRepository.actOnAmendment(
      opsUser,
      amd.id,
      'APPROVE_OPS'
    );
    expect(afterOps.amendment.status).toBe('PENDING_DUAL_APPROVAL');
    expect(afterOps.flight.currentManifest?.versionNo).toBe(1);

    // PSC approves second -> version bumps to v2 and BREAKDOWN_MISMATCH clears!
    const afterPsc = fmpRepository.actOnAmendment(
      pscUser,
      amd.id,
      'APPROVE_PSC'
    );
    expect(afterPsc.amendment.status).toBe('APPROVED');
    expect(afterPsc.flight.currentManifest?.versionNo).toBe(2);
    expect(afterPsc.flight.isPscReady).toBe(true);
  });

  it('BR-06 & FR-02: enforces Finance Manager ruling authority and airline tenant isolation', () => {
    const fj321 = fmpRepository.getFlightById(opsUser, 'flt-5j321');
    const conflict = fj321.variances.find(
      (v) => v.ruleCode === 'STATUS_CONFLICT'
    )!;

    // PSC cannot close Finance Manager dispute
    expect(() =>
      fmpRepository.resolveVariance(pscUser, conflict.id, {
        status: 'RESOLVED',
        resolutionNotes: 'Attempting unauthorized ruling',
      })
    ).toThrow(DomainError);

    // Finance Manager can rule
    const ruled = fmpRepository.resolveVariance(financeUser, conflict.id, {
      status: 'RESOLVED',
      resolutionNotes: 'Finance ruling: PSC billable due to facility usage',
    });
    expect(ruled.status).toBe('RESOLVED');

    // External Emirates HQ sees ONLY EK flights (EK337 + EK338) & gets 403 on SQ915
    const ekFlights = fmpRepository.listFlights(ekHqUser);
    expect(ekFlights).toHaveLength(2);
    expect(ekFlights.map((f) => f.flightNumber).sort()).toEqual([
      'EK337',
      'EK338',
    ]);
    expect(() => fmpRepository.getFlightById(ekHqUser, 'flt-sq915')).toThrow(
      DomainError
    );
  });

  it('FR-20: generates valid Excel (.xlsx) and PDF (.pdf) reconciliation buffers', async () => {
    const flights = fmpRepository.listFlights(opsUser);
    const xlsxBuffer = await generateReconciliationExcel(
      flights,
      opsUser.fullName
    );
    const pdfBuffer = generateReconciliationPdf(flights, opsUser.fullName);

    // XLSX files start with ZIP magic header PK (0x50 0x4B)
    expect(xlsxBuffer.byteLength).toBeGreaterThan(2000);
    expect(xlsxBuffer[0]).toBe(0x50);
    expect(xlsxBuffer[1]).toBe(0x4b);

    // PDF files start with %PDF
    expect(pdfBuffer.byteLength).toBeGreaterThan(2000);
    expect(pdfBuffer.subarray(0, 4).toString('utf8')).toBe('%PDF');
  });

  it('PDF Manifest Store: validates %PDF- uploads and generates inline manifest PDFs', () => {
    // Reject non-PDF filename
    expect(() =>
      saveUploadedPdf({
        fileName: 'manifest.txt',
        bytes: new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]),
        uploadedBy: opsUser.fullName,
      })
    ).toThrow();

    // Reject forged .pdf without %PDF- header
    expect(() =>
      saveUploadedPdf({
        fileName: 'fake.pdf',
        bytes: new TextEncoder().encode('not a real pdf'),
        uploadedBy: opsUser.fullName,
      })
    ).toThrow();

    // Generate authentic Flight Manifest PDF and store/retrieve it
    const generated = generateFlightManifestPdf({
      flightNumber: 'EK337',
      airlineName: 'Emirates',
      airlineCode: 'EK',
      route: 'CRK → DXB',
      fmDate: '2026-12-01',
      checkInDate: '2026-12-01',
      revenueMonth: '2026-12',
      stageLabel: 'Confirmed & Locked by Main Airline HQ',
      versionNo: 2,
      adultPax: 239,
      infantPax: 4,
      exemptPax: 12,
      offloadedPax: 2,
      offloadReason: '2 self-offloaded at gate',
      reportedStatus: 'DEPARTED',
      submittedBy: 'Emirates Station',
      lockedBy: 'Emirates Main HQ',
    });

    const saved = saveUploadedPdf({
      fileName: 'EK337_Final_Manifest.pdf',
      bytes: generated,
      uploadedBy: ekHqUser.fullName,
    });
    const loaded = getStoredPdf(saved.id);
    expect(loaded).not.toBeNull();
    expect(loaded?.fileName).toBe('EK337_Final_Manifest.pdf');
    expect(Buffer.from(loaded!.bytes.subarray(0, 5)).toString('utf8')).toBe(
      '%PDF-'
    );
  });

  it('Smart Manifest Auto-Reader: parses Sunlight, Jin Air, Emirates .txt, and flags General Declarations', () => {
    // 1. Sunlight Air DCS PDF text layout (synthetic)
    const sunlight = parseManifestText(
      `FLIGHT # 2R989 - 23 Dec 2026
Departure: CRK - 23 Dec 2026 05:30
Arrival: IAO - 23 Dec 2026 07:50
PASSENGER M 14
F 17
C 0
I with seat 0
I on lap 1
PASSENGER TOTAL 32`,
      '2R989'
    );
    expect(sunlight.detected).toBe(true);
    expect(sunlight.adultPax).toBe(31);
    expect(sunlight.infantPax).toBe(1);
    expect(sunlight.totalPax).toBe(32);
    expect(sunlight.warnings).toHaveLength(0);

    // 2. Jin Air Detail Report layout (synthetic) + wrong flight warning
    const jinAir = parseManifestText(
      `Passenger Manifest Detail Report
LJ46 /KE5764* 23-Dec-2026 TYPE 738
CONFIG 189Y REGN HL8012
LTD LTA STN TOTAL ACCEPTED
02:00 06:55 CRK - ICN TTL PAX: 167
INF: 1`,
      'Z2881'
    );
    expect(jinAir.flightNumber).toBe('LJ46');
    expect(jinAir.tailNumber).toBe('HL8012');
    expect(jinAir.adultPax).toBe(167);
    expect(jinAir.infantPax).toBe(1);
    expect(jinAir.totalPax).toBe(168);
    expect(jinAir.warnings.some((w) => w.includes('Check flight number'))).toBe(
      true
    );

    // 3. Emirates DCS .txt layout (synthetic sample generator)
    const ekTxtBytes = generateSampleDcsTextManifest({
      flightNumber: 'EK0337',
      routeFrom: 'CRK',
      routeTo: 'DXB',
      adultPax: 239,
      infantPax: 4,
      exemptPax: 12,
    });
    const savedTxt = saveUploadedManifestFile({
      fileName: 'PAX_BY_REF_EK337.txt',
      bytes: ekTxtBytes,
      uploadedBy: ekHqUser.fullName,
    });
    expect(savedTxt.mimeType).toBe('text/plain');

    const ekParsed = parseManifestText(
      new TextDecoder('utf-8').decode(ekTxtBytes),
      'EK337'
    );
    expect(ekParsed.flightNumber).toBe('EK337');
    expect(ekParsed.adultPax).toBe(239);
    expect(ekParsed.infantPax).toBe(4);
    expect(ekParsed.exemptPax).toBe(12);
    expect(ekParsed.totalPax).toBe(243);

    // 4. General Declaration (Arrival Crew GD with blank Embarking line -> warning, null counts)
    const gd = parseManifestText(
      `GENERAL DECLARATION
ICAO ANNEX 9 APPENDIX 1
Operator Sample Air Aircraft 321
Marks of Nationality and Registration VN-A524 Flight VJ1870 Date 22/Dec/26
Departure from SGN Arrival at CRK
Embarking:
6638 SAMPLE CREW FA`,
      'VJ1870'
    );
    expect(gd.documentKind).toBe('GENERAL_DECLARATION');
    expect(gd.adultPax).toBeNull();
    expect(gd.warnings.length).toBeGreaterThan(0);

    // 5. Universal upload formats (.xlsx, .csv, .png) accepted cleanly
    const csvDoc = saveUploadedManifestFile({
      fileName: 'manifest.csv',
      bytes: new TextEncoder().encode('Adult,Infant\n150,2'),
      uploadedBy: ekHqUser.fullName,
    });
    expect(csvDoc.mimeType).toBe('text/csv');

    const imgDoc = saveUploadedManifestFile({
      fileName: 'signed_manifest_scan.png',
      bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]),
      uploadedBy: ekHqUser.fullName,
    });
    expect(imgDoc.mimeType).toBe('image/png');
  });
});
