import { NextResponse } from 'next/server';
import { getCurrentSessionUser } from '@/lib/auth/session';
import {
  generateFlightManifestPdf,
  getStoredDocument,
} from '@/lib/repositories/document-store';
import { fmpRepository } from '@/lib/repositories/fmp-repository';

/**
 * GET /api/documents/[id]
 * Serves any uploaded manifest file (.pdf, .txt, .csv, .xlsx, .png, .jpg) inline,
 * or generates a realistic Flight Manifest PDF for pre-seeded demo flights.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSessionUser();
  const { id } = await context.params;

  const stored = getStoredDocument(id);
  if (stored) {
    const contentType =
      stored.mimeType === 'text/plain'
        ? 'text/plain; charset=utf-8'
        : stored.mimeType === 'text/csv'
          ? 'text/csv; charset=utf-8'
          : stored.mimeType;

    const disposition =
      stored.mimeType ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ? `attachment; filename="${stored.fileName}"`
        : `inline; filename="${stored.fileName}"`;

    return new NextResponse(Buffer.from(stored.bytes), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Disposition': disposition,
        'Cache-Control': 'no-store',
      },
    });
  }

  const flights = fmpRepository.listFlights(user);
  for (const flight of flights) {
    const manifest = flight.manifestHistory.find((m) => m.id === id);
    if (manifest) {
      const stageLabel =
        manifest.stage === 'MAIN_AIRLINE_LOCKED'
          ? 'Confirmed & Locked by Main Airline HQ'
          : manifest.stage === 'STATION_PROVISIONAL'
            ? 'Provisional Upload (Station Agent)'
            : manifest.stage === 'AMENDMENT_PENDING'
              ? 'Correction Under Dual Review'
              : 'Submitted Manifest';

      const bytes = generateFlightManifestPdf({
        flightNumber: flight.flightNumber,
        airlineName: flight.airline.name,
        airlineCode: flight.airline.iataCode,
        route: `${flight.originIata} → ${flight.destinationIata}`,
        fmDate: flight.fmDate,
        checkInDate: flight.checkInDate,
        revenueMonth: flight.revenueMonth,
        stageLabel,
        versionNo: manifest.versionNo,
        adultPax: manifest.adultPax,
        infantPax: manifest.infantPax,
        exemptPax: manifest.exemptPax,
        offloadedPax: manifest.offloadedPax,
        offloadReason: manifest.offloadReason,
        reportedStatus: manifest.reportedStatus,
        submittedBy:
          manifest.submittedByName || `${flight.airline.name} Station`,
        lockedBy: manifest.lockedByName,
      });

      const fileName =
        manifest.attachmentName || `${flight.flightNumber}_Manifest.pdf`;
      return new NextResponse(Buffer.from(bytes), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `inline; filename="${fileName}"`,
          'Cache-Control': 'no-store',
        },
      });
    }
  }

  return NextResponse.json(
    { error: 'Manifest file not found or access restricted.' },
    { status: 404 }
  );
}
