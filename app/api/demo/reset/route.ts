import { NextResponse } from 'next/server';
import { isDemoRoleSwitcherEnabled } from '@/lib/environment';
import {
  resetFmpStore,
  type FmpSeedPreset,
} from '@/lib/repositories/fmp-repository';

export async function POST(request: Request) {
  if (!isDemoRoleSwitcherEnabled()) {
    return NextResponse.json(
      { error: 'Demo reset is disabled in production.' },
      { status: 403 }
    );
  }

  let preset: FmpSeedPreset = 'clean';
  try {
    const body = (await request.json()) as { preset?: string };
    if (body?.preset === 'full') preset = 'full';
  } catch {
    // Empty body defaults to 'clean' Step-1 state
  }

  resetFmpStore(preset);
  return NextResponse.json({ ok: true, preset });
}
