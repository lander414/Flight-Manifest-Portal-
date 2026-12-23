import crypto from 'node:crypto';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export type StoredMimeType =
  | 'application/pdf'
  | 'text/plain'
  | 'text/csv'
  | 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  | 'image/png'
  | 'image/jpeg';

export interface StoredManifestDocument {
  id: string;
  fileName: string;
  mimeType: StoredMimeType;
  sizeBytes: number;
  bytes: Uint8Array;
  uploadedBy: string;
  uploadedAt: string;
}

export const MAX_MANIFEST_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB per NFRs
export const MAX_PDF_SIZE_BYTES = MAX_MANIFEST_SIZE_BYTES;

declare global {
  var __fmpDocStore: Map<string, StoredManifestDocument> | undefined;
}

function getDocStore(): Map<string, StoredManifestDocument> {
  if (!globalThis.__fmpDocStore) {
    globalThis.__fmpDocStore = new Map<string, StoredManifestDocument>();
  }
  return globalThis.__fmpDocStore;
}

function detectMimeType(fileName: string): StoredMimeType | null {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return null;
}

export function saveUploadedManifestFile(params: {
  fileName: string;
  bytes: Uint8Array;
  uploadedBy: string;
}): StoredManifestDocument {
  const cleanName = params.fileName.trim() || 'Flight_Manifest.pdf';
  const mimeType = detectMimeType(cleanName);

  if (!mimeType) {
    throw new Error(
      'Supported manifest file formats: PDF (.pdf), Text (.txt), Excel (.xlsx), CSV (.csv), or Image Scan (.png, .jpg).'
    );
  }
  if (params.bytes.byteLength === 0) {
    throw new Error('The selected file is empty.');
  }
  if (params.bytes.byteLength > MAX_MANIFEST_SIZE_BYTES) {
    throw new Error('File exceeds the 15 MB maximum file size limit.');
  }

  if (mimeType === 'application/pdf') {
    const header = Buffer.from(params.bytes.subarray(0, 5)).toString('utf8');
    if (!header.startsWith('%PDF-')) {
      throw new Error(
        'This file does not look like a valid PDF document. Please re-export as PDF or upload another supported format.'
      );
    }
  }

  const doc: StoredManifestDocument = {
    id: `doc-${crypto.randomUUID().slice(0, 10)}`,
    fileName: cleanName,
    mimeType,
    sizeBytes: params.bytes.byteLength,
    bytes: params.bytes,
    uploadedBy: params.uploadedBy,
    uploadedAt: new Date().toISOString(),
  };

  getDocStore().set(doc.id, doc);
  return doc;
}

/** Strict PDF-only helper for post-lock amendments / tests. */
export function saveUploadedPdf(params: {
  fileName: string;
  bytes: Uint8Array;
  uploadedBy: string;
}): StoredManifestDocument {
  if (!params.fileName.trim().toLowerCase().endsWith('.pdf')) {
    throw new Error('Only PDF files (.pdf) are accepted.');
  }
  return saveUploadedManifestFile(params);
}

export function getStoredDocument(id: string): StoredManifestDocument | null {
  return getDocStore().get(id) ?? null;
}

export const getStoredPdf = getStoredDocument;

/**
 * Generates a realistic, 100% synthetic airline DCS .txt manifest
 * (zero real passenger data) so presenters can demo .txt auto-fill live.
 */
export function generateSampleDcsTextManifest(params: {
  flightNumber: string;
  routeFrom: string;
  routeTo: string;
  adultPax: number;
  infantPax: number;
  exemptPax?: number;
}): Uint8Array {
  const total = params.adultPax + params.infantPax;
  const business = Math.min(12, Math.floor(total * 0.08));
  const economy = Math.max(0, total - business);
  const exempt = params.exemptPax ?? 0;

  const lines: string[] = [
    `${params.flightNumber.padEnd(8)} 01DEC ${params.routeFrom} ${params.routeTo} 1540       15L |PW                     FF`,
    `LIST OF - PAX ACCEPTED BY REF NR                   ${business}J      ${economy}Y`,
    `                                                    SAMPLE/DEMO`,
  ];

  let rowNum = 1;
  for (let i = 0; i < params.adultPax; i++) {
    const cabin = i < business ? 'J' : 'Y';
    const seatRow = String(10 + (i % 35)).padStart(2, '0');
    const seatCol = ['A', 'B', 'C', 'D', 'E', 'F'][i % 6];
    const gender = i % 2 === 0 ? 'M' : 'F';
    const remark = i < exempt ? 'CKIN-EX/OFW' : 'CKIN-T/STD';
    lines.push(
      `${String(rowNum).padStart(3)}.DEMO${String(rowNum).padStart(4, '0')} P ${params.routeTo} ${cabin} $       ${seatRow}${seatCol} ${gender} 1/20 ${remark}|${String(500 + rowNum).padStart(4, '0')} G@`
    );
    rowNum += 1;
  }

  for (let i = 0; i < params.infantPax; i++) {
    const seatRow = String(12 + i).padStart(2, '0');
    lines.push(
      `${String(rowNum).padStart(3)}.INFANT${String(i + 1).padStart(2, '0')} I ${params.routeTo} Y $       ${seatRow}A I 0/0 INF-LAP   |${String(500 + rowNum).padStart(4, '0')} G@`
    );
    rowNum += 1;
  }

  lines.push('END NAMES');
  return new TextEncoder().encode(lines.join('\n'));
}

/**
 * Generates a realistic, presentation-ready Flight Manifest PDF on the fly
 * for pre-seeded demo flights and sample uploads (100% synthetic data).
 */
export function generateFlightManifestPdf(params: {
  flightNumber: string;
  airlineName: string;
  airlineCode: string;
  route: string;
  fmDate: string;
  checkInDate: string;
  revenueMonth: string;
  stageLabel: string;
  versionNo: number;
  adultPax: number;
  infantPax: number;
  exemptPax: number;
  offloadedPax: number;
  offloadReason?: string | null;
  reportedStatus: string;
  submittedBy: string;
  lockedBy?: string | null;
}): Uint8Array {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(0, 48, 135);
  doc.rect(0, 0, pageWidth, 72, 'F');
  doc.setFillColor(254, 80, 0);
  doc.rect(0, 72, pageWidth, 4, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('FINAL FLIGHT PASSENGER MANIFEST', 40, 32);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `Clark International Airport (CRK)  |  ${params.airlineName} (${params.airlineCode})`,
    40,
    52
  );

  doc.setTextColor(0, 48, 135);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `Flight ${params.flightNumber}  •  ${params.route}  •  Manifest v${params.versionNo}`,
    40,
    102
  );
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Status: ${params.stageLabel}   |   Reported Flight Status: ${params.reportedStatus}`,
    40,
    118
  );

  autoTable(doc, {
    startY: 134,
    theme: 'grid',
    head: [
      ['Flight Information', 'Value', 'Operational Calendar (PHT)', 'Value'],
    ],
    body: [
      [
        'Flight Number',
        params.flightNumber,
        'Takeoff / FM Date',
        params.fmDate,
      ],
      [
        'Carrier',
        `${params.airlineName} (${params.airlineCode})`,
        'Check-In Date',
        params.checkInDate,
      ],
      ['Route', params.route, 'Revenue Month', params.revenueMonth],
      [
        'Submitted By',
        params.submittedBy,
        'Confirmed & Locked By',
        params.lockedBy || 'Pending Main HQ Lock',
      ],
    ],
    headStyles: { fillColor: [0, 48, 135], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
  });

  const totalBoarded = params.adultPax + params.infantPax;
  const chargeablePax = Math.max(
    0,
    totalBoarded - params.infantPax - params.exemptPax
  );

  const nextY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 260) + 22;

  doc.setTextColor(0, 48, 135);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Departing Passenger Summary', 40, nextY);

  autoTable(doc, {
    startY: nextY + 10,
    theme: 'grid',
    head: [['Passenger Category', 'Count', 'Notes']],
    body: [
      ['Adult Passengers', String(params.adultPax), 'Boarded departing adults'],
      [
        'Infant Passengers (Under 2 yrs)',
        String(params.infantPax),
        'Exempt from PSC with Birth Certificate proof',
      ],
      [
        'Exempted Passengers (OFW / Diplomat / A-A)',
        String(params.exemptPax),
        'Subject to 24-hour exemption proof review',
      ],
      [
        'Total Boarded Passengers',
        String(totalBoarded),
        'Adult + Infant total on board',
      ],
      [
        'Net PSC-Chargeable Estimate',
        String(chargeablePax),
        'Subject to final PSC reconciliation',
      ],
      [
        'Self-Offloaded Passengers',
        String(params.offloadedPax),
        params.offloadReason || 'None reported after check-in',
      ],
    ],
    headStyles: { fillColor: [0, 48, 135], textColor: 255, fontSize: 9 },
    styles: { fontSize: 9, cellPadding: 6 },
  });

  const footerY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 480) + 34;

  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(40, footerY, pageWidth - 80, 74, 6, 6, 'S');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Airline Authorized Representative Certification', 54, footerY + 20);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'We certify that the departing passenger counts and self-offload adjustments declared above accurately reflect',
    54,
    footerY + 38
  );
  doc.text(
    'the final boarding manifest for Passenger Service Charge (PSC) billing at Clark International Airport (CRK).',
    54,
    footerY + 51
  );

  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    'LIPAD Flight Manifest Portal  •  Official Digital Manifest Attachment (PDF)',
    40,
    doc.internal.pageSize.getHeight() - 28
  );

  return new Uint8Array(doc.output('arraybuffer'));
}
