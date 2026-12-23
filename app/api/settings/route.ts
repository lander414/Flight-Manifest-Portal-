import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getCurrentSessionUser } from '@/lib/auth/session';
import { canManageSettings } from '@/lib/domain/rbac';
import { fmpRepository } from '@/lib/repositories/fmp-repository';

const SettingsPatchSchema = z.object({
  portal_upload_sla_minutes: z.number().int().min(5).max(240).optional(),
  portal_upload_grace_minutes: z.number().int().min(10).max(480).optional(),
  exemption_window_hours: z.number().int().min(1).max(168).optional(),
  variance_dispute_sla_days: z.number().int().min(1).max(30).optional(),
  bill_diverted_marked_cancelled: z.boolean().optional(),
  exclude_cargo_bsp_from_psc: z.boolean().optional(),
  crossover_billing_basis: z
    .enum(['CHECK_IN_MONTH', 'TAKEOFF_MONTH'])
    .optional(),
  auto_deduct_acknowledged_refunds_on_soa: z.boolean().optional(),
});

export async function GET() {
  const masterData = fmpRepository.getMasterData();
  return NextResponse.json(masterData);
}

export async function PATCH(request: Request) {
  const user = await getCurrentSessionUser();
  if (!canManageSettings(user.role)) {
    return NextResponse.json(
      {
        error:
          'Forbidden: Only System Admin or Finance Manager can modify GAP-01..05 policy settings.',
      },
      { status: 403 }
    );
  }

  try {
    const parsed = SettingsPatchSchema.parse(await request.json());
    const settings = fmpRepository.updateSettings(user, parsed);
    return NextResponse.json({ settings });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : 'Invalid settings payload',
      },
      { status: 400 }
    );
  }
}
