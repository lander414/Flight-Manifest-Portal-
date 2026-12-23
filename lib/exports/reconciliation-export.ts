import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { EnrichedFlight } from '@/lib/domain/types';

/**
 * Generates a formatted Excel (.xlsx) Main Reconciliation Report with
 * inline Crossover Day remarks (Treasury Q4 — no separate crossover sheet).
 */
export async function generateReconciliationExcel(
  flights: EnrichedFlight[],
  generatedBy: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'LIPAD Flight Manifest Portal (FMP)';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Reconciliation Report', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  // Title banner
  sheet.mergeCells('A1:P1');
  const titleCell = sheet.getCell('A1');
  titleCell.value =
    'LIPAD — FLIGHT MANIFEST PORTAL (CRK) | MAIN RECONCILIATION REPORT';
  titleCell.font = {
    name: 'Calibri',
    size: 13,
    bold: true,
    color: { argb: 'FFFFFFFF' },
  };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF003087' },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  // Subtitle / metadata
  sheet.mergeCells('A2:P2');
  const metaCell = sheet.getCell('A2');
  metaCell.value = `Generated: ${new Date().toISOString()} UTC | Timezone Basis: Asia/Manila (UTC+08:00) | Exported By: ${generatedBy} | Crossover Mode: Inline Main Report Only`;
  metaCell.font = {
    name: 'Calibri',
    size: 9,
    italic: true,
    color: { argb: 'FF4B5563' },
  };
  sheet.getRow(2).height = 18;

  const headers = [
    'FM Date (Takeoff)',
    'Check-In Date',
    'Revenue Month',
    'Flight No.',
    'Airline',
    'Route',
    'Facility',
    'Category',
    'PSC Billable',
    'Ops Status',
    'Ops Pax (A/I/E = Total)',
    'Airline Pax (A/I/E = Total)',
    'Offloaded',
    'Manifest Stage',
    'Reconciliation Status',
    'Inline Crossover & Audit Remarks',
  ];

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = {
      name: 'Calibri',
      size: 10,
      bold: true,
      color: { argb: 'FFFFFFFF' },
    };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF003087' },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: 'center',
      wrapText: true,
    };
    cell.border = {
      bottom: { style: 'medium', color: { argb: 'FFFE5000' } },
    };
  });

  flights.forEach((f, idx) => {
    const opsTotal = f.opsAdultPax + f.opsInfantPax;
    const airAdult = f.currentManifest?.adultPax ?? 0;
    const airInfant = f.currentManifest?.infantPax ?? 0;
    const airExempt = f.currentManifest?.exemptPax ?? 0;
    const airTotal = airAdult + airInfant;
    const offloaded = f.currentManifest?.offloadedPax ?? 0;
    const openVars = f.variances.filter(
      (v) => v.status === 'OPEN' || v.status === 'DISPUTE_PENDING_FINANCE'
    );

    const statusLabel = !f.isPscBillable
      ? 'NON-PSC (LEASE/GA)'
      : f.isPscReady
        ? 'PSC READY'
        : openVars.length > 0
          ? openVars.map((v) => v.ruleCode).join(', ')
          : (f.currentManifest?.stage ?? 'PENDING');

    const remarksParts = [
      f.inlineCrossoverRemark,
      offloaded > 0 ? `Self-Offloaded: ${offloaded}` : null,
      !f.airline.counterRefundApplicable && f.airline.carrierType === 'DOMESTIC'
        ? 'Domestic (No Counter Refund)'
        : null,
      f.remarks || null,
    ].filter(Boolean);

    const row = sheet.addRow([
      f.fmDate,
      f.checkInDate,
      f.revenueMonth,
      f.flightNumber,
      `${f.airline.iataCode} — ${f.airline.name}`,
      `${f.originIata}-${f.destinationIata}`,
      f.facility.code,
      f.category.label,
      f.isPscBillable ? 'YES' : 'NO',
      f.opsStatus,
      `${f.opsAdultPax}A/${f.opsInfantPax}I/${f.opsExemptPax}E = ${opsTotal}`,
      f.currentManifest
        ? `${airAdult}A/${airInfant}I/${airExempt}E = ${airTotal}`
        : 'NO UPLOAD',
      offloaded,
      f.currentManifest?.stage ?? 'PENDING_MANIFEST',
      statusLabel,
      remarksParts.join(' | '),
    ]);

    row.font = { name: 'Calibri', size: 10 };
    if (idx % 2 === 1) {
      row.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8FAFC' },
        };
      });
    }
    if (f.isCrossoverDay) {
      const remarkCell = row.getCell(16);
      remarkCell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: 'FF003087' },
      };
    }
  });

  const widths = [
    16, 14, 14, 12, 24, 12, 15, 16, 12, 12, 22, 22, 10, 22, 24, 48,
  ];
  widths.forEach((w, i) => {
    sheet.getColumn(i + 1).width = w;
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Generates a formatted PDF Main Reconciliation Report with LIPAD header
 * and inline Crossover Day remarks (Treasury Q4 & Billing Q10).
 */
export function generateReconciliationPdf(
  flights: EnrichedFlight[],
  generatedBy: string
): Buffer {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  // LIPAD Navy top header bar
  doc.setFillColor(0, 48, 135);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 54, 'F');
  doc.setFillColor(254, 80, 0);
  doc.rect(0, 54, doc.internal.pageSize.getWidth(), 3, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LIPAD — Flight Manifest Portal (CRK)', 32, 24);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    'Main Passenger Service Charge (PSC) Reconciliation Report — Inline Crossover Remarks',
    32,
    40
  );

  doc.setTextColor(75, 85, 99);
  doc.setFontSize(8);
  doc.text(
    `Exported by: ${generatedBy}   |   UTC Timestamp: ${new Date().toISOString()}   |   Operational Calendar: Asia/Manila (UTC+08:00)`,
    32,
    72
  );

  const rows = flights.map((f) => {
    const opsTotal = f.opsAdultPax + f.opsInfantPax;
    const airTotal = f.currentManifest
      ? f.currentManifest.adultPax + f.currentManifest.infantPax
      : 0;
    const openVars = f.variances.filter(
      (v) => v.status === 'OPEN' || v.status === 'DISPUTE_PENDING_FINANCE'
    );
    const status = !f.isPscBillable
      ? 'NON-PSC (LEASE)'
      : f.isPscReady
        ? 'PSC READY'
        : openVars.length > 0
          ? openVars.map((v) => v.ruleCode).join(', ')
          : (f.currentManifest?.stage ?? 'PENDING');

    const inlineRemark = [
      f.inlineCrossoverRemark,
      f.currentManifest?.offloadedPax
        ? `Self-Offloaded: ${f.currentManifest.offloadedPax}`
        : null,
      f.remarks,
    ]
      .filter(Boolean)
      .join(' | ');

    return [
      f.fmDate,
      f.revenueMonth,
      f.flightNumber,
      f.airline.iataCode,
      `${f.originIata}-${f.destinationIata}`,
      f.facility.code,
      `${f.opsAdultPax}A/${f.opsInfantPax}I (${opsTotal})`,
      f.currentManifest
        ? `${f.currentManifest.adultPax}A/${f.currentManifest.infantPax}I (${airTotal})`
        : 'NO UPLOAD',
      status,
      inlineRemark || '—',
    ];
  });

  autoTable(doc, {
    startY: 84,
    head: [
      [
        'FM Date',
        'Rev Month',
        'Flight',
        'Carrier',
        'Route',
        'Facility',
        'Ops Pax',
        'Airline Pax',
        'Status',
        'Inline Crossover & Audit Remarks',
      ],
    ],
    body: rows,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 4,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [0, 48, 135],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      9: { cellWidth: 185 },
    },
  });

  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer);
}
