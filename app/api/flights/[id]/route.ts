import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canEditFmGrid } from '@/lib/domain/rbac';
import {
  DomainError,
  fmpRepository,
  OptimisticLockError,
} from '@/lib/repositories/fmp-repository';

const UpdateFlightSchema = z.object({
  rowVersion: z.number().int().min(1),
  facilityId: z.string().optional(),
  categoryId: z.string().optional(),
  bayNumber: z.string().optional(),
  tailNumber: z.string().optional(),
  opsStatus: z
    .enum([
      'SCHEDULED',
      'BOARDING',
      'DEPARTED',
      'DIVERTED',
      'CANCELLED',
      'RETURN_TO_BAY',
    ])
    .optional(),
  opsAdultPax: z.number().int().min(0).optional(),
  opsInfantPax: z.number().int().min(0).optional(),
  opsExemptPax: z.number().int().min(0).optional(),
  checkInStartUtc: z.string().optional(),
  atdUtc: z.string().nullable().optional(),
  remarks: z.string().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSessionUser();
  const { id } = await context.params;
  try {
    const flight = fmpRepository.getFlightById(user, id);
    return NextResponse.json({ flight });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: 'Unable to load flight' },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSessionUser();
  if (!canEditFmGrid(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only Operations Planning or Airside Ops can edit FM rows.',
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const parsed = UpdateFlightSchema.parse(await request.json());
    const flight = fmpRepository.updateFlightOptimistic(user, id, parsed);
    return NextResponse.json({ flight });
  } catch (err) {
    if (err instanceof OptimisticLockError) {
      return NextResponse.json(
        {
          error: err.message,
          code: 'OPTIMISTIC_LOCK_CONFLICT',
          latestFlight: err.latestFlight,
        },
        { status: 409 }
      );
    }
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid update payload' },
      { status: 400 }
    );
  }
}
