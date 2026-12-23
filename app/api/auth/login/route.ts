import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  DEMO_ACCOUNTS,
  encodeSessionToken,
  FMP_SESSION_COOKIE,
} from '@/lib/auth/session';
import { getDefaultRouteForRole } from '@/lib/domain/rbac';
import { isDemoRoleSwitcherEnabled } from '@/lib/environment';

const LoginSchema = z.object({
  accountId: z.string().optional(),
  email: z.string().email().optional(),
});

export async function POST(request: Request) {
  try {
    const body = LoginSchema.parse(await request.json());

    let account = body.accountId
      ? DEMO_ACCOUNTS.find((a) => a.id === body.accountId)
      : body.email
        ? DEMO_ACCOUNTS.find(
            (a) => a.email.toLowerCase() === body.email?.toLowerCase()
          )
        : undefined;

    if (!account && !isDemoRoleSwitcherEnabled()) {
      return NextResponse.json(
        { error: 'Demo authentication is disabled in production.' },
        { status: 403 }
      );
    }

    if (!account) {
      account = DEMO_ACCOUNTS[0];
    }

    const token = encodeSessionToken(account);
    const response = NextResponse.json({
      user: account,
      redirectTo: getDefaultRouteForRole(account.role),
    });

    response.cookies.set(FMP_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 12,
    });

    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid login payload' },
      { status: 400 }
    );
  }
}
