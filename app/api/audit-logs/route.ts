import { NextResponse } from 'next/server';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { fmpRepository } from '@/lib/repositories/fmp-repository';

export async function GET() {
  const user = await getCurrentSessionUser();
  return NextResponse.json({ auditLogs: fmpRepository.listAuditLogs(user) });
}

export async function PATCH() {
  return NextResponse.json(
    { error: 'BR-16: Audit logs are strictly append-only and immutable.' },
    { status: 405 }
  );
}

export async function DELETE() {
  return NextResponse.json(
    {
      error:
        'BR-16: Audit logs are strictly append-only and cannot be deleted.',
    },
    { status: 405 }
  );
}
