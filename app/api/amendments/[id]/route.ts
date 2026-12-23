import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { DomainError, fmpRepository } from '@/lib/repositories/fmp-repository';

const AmendmentDecisionSchema = z.object({
  action: z.enum(['APPROVE_OPS', 'APPROVE_PSC', 'REJECT']),
  notes: z.string().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentSessionUser();
  const { id } = await context.params;
  try {
    const parsed = AmendmentDecisionSchema.parse(await request.json());
    const result = fmpRepository.actOnAmendment(
      user,
      id,
      parsed.action,
      parsed.notes
    );
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof DomainError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Invalid decision payload',
      },
      { status: 400 }
    );
  }
}
