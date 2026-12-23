import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canResolveVariance } from '@/lib/domain/rbac';
import { DomainError, fmpRepository } from '@/lib/repositories/fmp-repository';

const ResolveVarianceSchema = z.object({
  status: z.enum(['RESOLVED', 'WAIVED']),
  resolutionNotes: z.string().min(3),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSessionUser();
  if (!canResolveVariance(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only PSC, Ops Planning, Finance Manager, or Admin may resolve variances.',
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  try {
    const parsed = ResolveVarianceSchema.parse(await request.json());
    const variance = fmpRepository.resolveVariance(user, id, parsed);
    return NextResponse.json({ variance });
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid variance action' },
      { status: 400 }
    );
  }
}
