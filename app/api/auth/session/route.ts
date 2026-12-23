import { NextResponse } from 'next/server';
import { DEMO_ACCOUNTS, getCurrentSessionUser } from '@/lib/auth/session';
import {
  getAppEnvironment,
  getDataMode,
  isDemoRoleSwitcherEnabled,
} from '@/lib/environment';

export async function GET() {
  const user = await getCurrentSessionUser();
  const demoEnabled = isDemoRoleSwitcherEnabled();
  return NextResponse.json({
    user,
    environment: getAppEnvironment(),
    dataMode: getDataMode(),
    demoRoleSwitcherEnabled: demoEnabled,
    demoAccounts: demoEnabled ? DEMO_ACCOUNTS : [],
  });
}
