import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canRequestAmendment } from '@/lib/domain/rbac';
import { DomainError, fmpRepository } from '@/lib/repositories/fmp-repository';

const CreateAmendmentSchema = z.object({
  flightId: z.string().min(1),
  reasonCode: z.enum([
    'SELF_OFFLOAD',
    'INFANT_CORRECTION',
    'EXEMPTION_ADJUSTMENT',
    'STATUS_CORRECTION',
    'OTHER',
  ]),
  reasonNotes: z.string().min(3),
  proposedAdultPax: z.number().int().min(0),
  proposedInfantPax: z.number().int().min(0),
  proposedExemptPax: z.number().int().min(0).default(0),
  proposedOffloadedPax: z.number().int().min(0).default(0),
  proofPdfId: z.string().optional(),
  proofPdfName: z.string(),
});

export async function GET() {
  const user = await getCurrentSessionUser();
  return NextResponse.json({ amendments: fmpRepository.listAmendments(user) });
}

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!canRequestAmendment(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only Airline accounts or Admin can request post-lock amendments.',
      },
      { status: 403 }
    );
  }

  try {
    const parsed = CreateAmendmentSchema.parse(await request.json());
    const amendment = fmpRepository.requestPostLockAmendment(user, parsed);
    return NextResponse.json({ amendment }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Invalid amendment request',
      },
      { status: 400 }
    );
  }
}
