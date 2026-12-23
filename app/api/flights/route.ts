import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canEditFmGrid } from '@/lib/domain/rbac';
import { DomainError, fmpRepository } from '@/lib/repositories/fmp-repository';

const CreateFlightSchema = z.object({
  flightNumber: z.string().min(2).max(16),
  airlineId: z.string().min(1),
  facilityId: z.string().min(1),
  categoryId: z.string().min(1),
  aircraftType: z.string().default('A320'),
  tailNumber: z.string().default('TBD'),
  destinationIata: z.string().min(3).max(4),
  bayNumber: z.string().default('B01'),
  checkInStartUtc: z.string().min(10),
  stdUtc: z.string().min(10),
  atdUtc: z.string().nullable().optional(),
  opsStatus: z
    .enum([
      'SCHEDULED',
      'BOARDING',
      'DEPARTED',
      'DIVERTED',
      'CANCELLED',
      'RETURN_TO_BAY',
    ])
    .default('DEPARTED'),
  opsAdultPax: z.number().int().min(0),
  opsInfantPax: z.number().int().min(0).default(0),
  opsExemptPax: z.number().int().min(0).default(0),
  isGaAdvisory: z.boolean().optional(),
  remarks: z.string().optional(),
});

export async function GET() {
  const user = await getCurrentSessionUser();
  const flights = fmpRepository.listFlights(user);
  const masterData = fmpRepository.getMasterData();
  const resourceSummary = fmpRepository.getResourceLockSummary();
  const amendments = fmpRepository.listAmendments(user);

  return NextResponse.json({
    user,
    flights,
    masterData,
    resourceSummary,
    amendments,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!canEditFmGrid(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only Operations Planning or Airside Ops can create FM flights.',
      },
      { status: 403 }
    );
  }

  try {
    const parsed = CreateFlightSchema.parse(await request.json());
    const flight = fmpRepository.createFlight(user, {
      ...parsed,
      atdUtc: parsed.atdUtc ?? null,
    });
    return NextResponse.json({ flight }, { status: 201 });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid flight payload' },
      { status: 400 }
    );
  }
}
