import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canImportSchedule } from '@/lib/domain/rbac';
import { fmpRepository } from '@/lib/repositories/fmp-repository';

const ImportSchema = z.object({
  csvText: z.string().min(5),
});

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!canImportSchedule(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only Operations Planning or System Admin can import schedules.',
      },
      { status: 403 }
    );
  }

  try {
    const { csvText } = ImportSchema.parse(await request.json());
    const { airlines, facilities, categories } = fmpRepository.getMasterData();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      return NextResponse.json(
        { error: 'CSV must include a header row and at least one flight row.' },
        { status: 400 }
      );
    }

    const created: string[] = [];
    const errors: string[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const [
        flightNumber,
        airlineCode,
        destinationIata,
        facilityCode,
        categoryCode,
        bayNumber,
        checkInStartUtc,
        stdUtc,
        adultStr,
        infantStr,
      ] = cols;

      const airline = airlines.find(
        (a) => a.iataCode.toUpperCase() === (airlineCode || '').toUpperCase()
      );
      const facility =
        facilities.find(
          (f) => f.code.toUpperCase() === (facilityCode || 'MTB').toUpperCase()
        ) ?? facilities[0];
      const category =
        categories.find(
          (c) =>
            c.code.toUpperCase() ===
            (categoryCode || 'COMMERCIAL').toUpperCase()
        ) ?? categories[0];

      if (!flightNumber || !airline || !destinationIata) {
        errors.push(
          `Row ${i + 1}: missing or unknown flight/airline/destination.`
        );
        continue;
      }

      try {
        fmpRepository.createFlight(user, {
          flightNumber,
          airlineId: airline.id,
          facilityId: facility.id,
          categoryId: category.id,
          aircraftType: 'A320',
          tailNumber: 'TBD',
          destinationIata,
          bayNumber: bayNumber || 'B10',
          checkInStartUtc: checkInStartUtc || '2026-12-01T01:00:00.000Z',
          stdUtc: stdUtc || '2026-12-01T03:30:00.000Z',
          atdUtc: stdUtc || '2026-12-01T03:30:00.000Z',
          opsStatus: 'DEPARTED',
          opsAdultPax: Number.parseInt(adultStr || '0', 10) || 0,
          opsInfantPax: Number.parseInt(infantStr || '0', 10) || 0,
          opsExemptPax: 0,
          remarks: 'Imported via daily FM CSV schedule upload',
        });
        created.push(flightNumber.toUpperCase());
      } catch (rowErr) {
        errors.push(
          `Row ${i + 1} (${flightNumber}): ${rowErr instanceof Error ? rowErr.message : 'Failed'}`
        );
      }
    }

    return NextResponse.json({ created, errors });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid CSV payload' },
      { status: 400 }
    );
  }
}
