import { NextResponse } from 'next/server';
import { extractText } from 'unpdf';
import { getCurrentSessionUser } from '@/lib/auth/session';
import {
  parseManifestText,
  type ParsedManifestSummary,
} from '@/lib/domain/manifest-parser';
import {
  generateFlightManifestPdf,
  generateSampleDcsTextManifest,
  MAX_MANIFEST_SIZE_BYTES,
  saveUploadedManifestFile,
} from '@/lib/repositories/document-store';

/**
 * POST /api/documents
 * Accepts any common airline manifest file (.pdf, .txt, .xlsx, .csv, .png, .jpg; max 15 MB),
 * stores it, and best-effort auto-reads counts whenever text is available.
 */
export async function POST(request: Request) {
  const user = await getCurrentSessionUser();

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const expectedFlight = formData.get('expectedFlightNumber');
    const expectedFlightStr =
      typeof expectedFlight === 'string' && expectedFlight.trim()
        ? expectedFlight.trim()
        : undefined;

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Please select a manifest file to upload.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_MANIFEST_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'File is larger than the 15 MB limit.' },
        { status: 400 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const stored = saveUploadedManifestFile({
      fileName: file.name,
      bytes,
      uploadedBy: user.fullName,
    });

    let parsed: ParsedManifestSummary = {
      detected: false,
      formatLabel:
        stored.mimeType === 'text/plain'
          ? 'Text Manifest (.txt)'
          : stored.mimeType === 'text/csv'
            ? 'CSV Manifest (.csv)'
            : stored.mimeType === 'application/pdf'
              ? 'Manifest PDF (.pdf)'
              : stored.mimeType.startsWith('image/')
                ? 'Scanned Manifest Image'
                : 'Excel Manifest (.xlsx)',
      documentKind: 'UNKNOWN',
      flightNumber: null,
      route: null,
      tailNumber: null,
      adultPax: null,
      infantPax: null,
      exemptPax: null,
      offloadedPax: null,
      totalPax: null,
      warnings: [],
      summaryText:
        'File attached! Please enter or verify the passenger counts below before submitting.',
    };

    try {
      let extractedText = '';
      if (stored.mimeType === 'text/plain' || stored.mimeType === 'text/csv') {
        extractedText = new TextDecoder('utf-8').decode(bytes);
      } else if (stored.mimeType === 'application/pdf') {
        const res = await extractText(new Uint8Array(bytes), {
          mergePages: true,
        });
        extractedText = Array.isArray(res.text)
          ? res.text.join('\n')
          : String(res.text || '');
      }
      if (extractedText.trim().length > 0) {
        parsed = parseManifestText(extractedText, expectedFlightStr);
      }
    } catch {
      parsed.summaryText =
        'File attached! Please enter or verify the passenger counts below before submitting.';
    }

    return NextResponse.json(
      {
        documentId: stored.id,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        viewUrl: `/api/documents/${stored.id}`,
        parsed,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to upload manifest file.',
      },
      { status: 400 }
    );
  }
}

/**
 * GET /api/documents?sampleFlight=EK338&sampleType=pdf|txt
 * Downloads a synthetic sample manifest (.pdf or .txt) for easy live demos.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const flightNumber = (
    searchParams.get('sampleFlight') || 'EK338'
  ).toUpperCase();
  const sampleType = (searchParams.get('sampleType') || 'pdf').toLowerCase();
  const airlineName = searchParams.get('airlineName') || 'Emirates';
  const airlineCode = (searchParams.get('airlineCode') || 'EK').toUpperCase();
  const route = searchParams.get('route') || 'CRK → DXB';
  const adult = Number(searchParams.get('adult') || '196') || 196;
  const infant = Number(searchParams.get('infant') || '0') || 0;

  if (sampleType === 'txt') {
    const [from, to] = route.split(/→|-/).map((s) => s.trim() || 'CRK');
    const bytes = generateSampleDcsTextManifest({
      flightNumber,
      routeFrom: from || 'CRK',
      routeTo: to || 'DXB',
      adultPax: adult,
      infantPax: infant,
    });
    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': `attachment; filename="PAX_BY_REF_${flightNumber}_SAMPLE.txt"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const bytes = generateFlightManifestPdf({
    flightNumber,
    airlineName,
    airlineCode,
    route,
    fmDate: '2026-12-01',
    checkInDate: '2026-12-01',
    revenueMonth: '2026-12',
    stageLabel: 'Airline Manifest Copy (Ready to Upload)',
    versionNo: 1,
    adultPax: adult,
    infantPax: infant,
    exemptPax: 0,
    offloadedPax: 0,
    reportedStatus: 'DEPARTED',
    submittedBy: `${airlineName} Station Desk`,
    lockedBy: null,
  });

  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${flightNumber}_Sample_Manifest.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
