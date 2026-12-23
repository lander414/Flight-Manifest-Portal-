import { NextResponse } from 'next/server';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canExportReports } from '@/lib/domain/rbac';
import {
  generateReconciliationExcel,
  generateReconciliationPdf,
} from '@/lib/exports/reconciliation-export';
import { fmpRepository } from '@/lib/repositories/fmp-repository';

export async function GET(request: Request) {
  const user = await getCurrentSessionUser();
  if (!canExportReports(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: External airline accounts cannot export internal reconciliation packs.',
      },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const format = (searchParams.get('format') || 'xlsx').toLowerCase();
  const onlyReady = searchParams.get('onlyReady') === 'true';

  let flights = fmpRepository.listFlights(user);
  if (onlyReady) {
    flights = flights.filter((f) => f.isPscReady);
  }

  const stamp = new Date().toISOString().slice(0, 10);

  if (format === 'pdf') {
    const buffer = generateReconciliationPdf(flights, user.fullName);
    fmpRepository.logExport(user, 'PDF', flights.length);
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="LIPAD_FMP_Reconciliation_${stamp}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  }

  const buffer = await generateReconciliationExcel(flights, user.fullName);
  fmpRepository.logExport(user, 'XLSX', flights.length);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="LIPAD_FMP_Reconciliation_${stamp}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  });
}
