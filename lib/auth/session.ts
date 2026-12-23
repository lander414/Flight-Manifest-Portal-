import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { SessionUser } from '@/lib/domain/types';

export const FMP_SESSION_COOKIE = 'fmp_session';

export const DEMO_ACCOUNTS: SessionUser[] = [
  {
    id: 'usr-ops-planning',
    email: 'ops.planning@lipad.example',
    fullName: 'Ms. Pamela Tejada (Ops Planning)',
    role: 'OPS_PLANNING',
    airlineId: null,
    department: 'Operations Planning',
  },
  {
    id: 'usr-airside',
    email: 'airside.ops@lipad.example',
    fullName: 'Ms. Jean Pare (Airside Ops)',
    role: 'AIRSIDE_OPS',
    airlineId: null,
    department: 'Airside Operations',
  },
  {
    id: 'usr-psc',
    email: 'psc.approver@lipad.example',
    fullName: 'PSC Reconciliation Approver',
    role: 'PSC',
    airlineId: null,
    department: 'Passenger Service Count (PSC)',
  },
  {
    id: 'usr-finance',
    email: 'paul.ladi@lipad.example',
    fullName: 'Mr. Paul Marvin Ladi (Finance)',
    role: 'FINANCE_MANAGER',
    airlineId: null,
    department: 'Finance (Executive Sponsor)',
  },
  {
    id: 'usr-billing',
    email: 'gina.dejesus@lipad.example',
    fullName: 'Ms. Gina De Jesus (Billing & AR)',
    role: 'BILLING_AR',
    airlineId: null,
    department: 'Billing & Accounts Receivable',
  },
  {
    id: 'usr-treasury',
    email: 'alin.manalansan@lipad.example',
    fullName: 'Ms. Alin Manalansan (Treasury)',
    role: 'TREASURY',
    airlineId: null,
    department: 'Treasury & Collections',
  },
  {
    id: 'usr-admin',
    email: 'neal.alim@lipad.example',
    fullName: 'Mr. Neal Parado Alim (IT Admin)',
    role: 'SYSTEM_ADMIN',
    airlineId: null,
    department: 'IT Software Development',
  },
  {
    id: 'usr-ek-station',
    email: 'station@emirates.example',
    fullName: 'Emirates CRK Station Agent (EK)',
    role: 'AIRLINE_STATION',
    airlineId: 'air-ek',
    airlineCode: 'EK',
    airlineName: 'Emirates',
    department: 'External Airline — Emirates',
  },
  {
    id: 'usr-ek-hq',
    email: 'hq.billing@emirates.example',
    fullName: 'Emirates Main HQ Billing (EK)',
    role: 'AIRLINE_HQ',
    airlineId: 'air-ek',
    airlineCode: 'EK',
    airlineName: 'Emirates',
    department: 'External Airline — Emirates HQ',
  },
  {
    id: 'usr-5j-station',
    email: 'station@cebupacific.example',
    fullName: 'Cebu Pacific CRK Station Agent (5J)',
    role: 'AIRLINE_STATION',
    airlineId: 'air-5j',
    airlineCode: '5J',
    airlineName: 'Cebu Pacific',
    department: 'External Airline — Cebu Pacific',
  },
  {
    id: 'usr-5j-hq',
    email: 'hq.billing@cebupacific.example',
    fullName: 'Cebu Pacific Main HQ Billing (5J)',
    role: 'AIRLINE_HQ',
    airlineId: 'air-5j',
    airlineCode: '5J',
    airlineName: 'Cebu Pacific',
    department: 'External Airline — Cebu Pacific HQ',
  },
];

function getSessionSecret(): string {
  return (
    process.env.FMP_SESSION_SECRET ||
    'fmp-local-dev-session-secret-not-for-production'
  );
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function encodeSessionToken(user: SessionUser): string {
  const payloadB64 = Buffer.from(JSON.stringify(user), 'utf8').toString(
    'base64url'
  );
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function decodeSessionToken(
  token: string | undefined
): SessionUser | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  const expectedSig = signPayload(payloadB64);
  if (providedSig.length !== expectedSig.length) return null;
  if (
    !crypto.timingSafeEqual(Buffer.from(providedSig), Buffer.from(expectedSig))
  ) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as SessionUser;
    if (!parsed.id || !parsed.role || !parsed.email) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getCurrentSessionUser(): Promise<SessionUser> {
  const cookieStore = await cookies();
  const token = cookieStore.get(FMP_SESSION_COOKIE)?.value;
  const decoded = decodeSessionToken(token);
  if (decoded) return decoded;
  // Default to Ops Planning in local preview so direct deep-links work seamlessly
  return DEMO_ACCOUNTS[0];
}

export async function getOptionalSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(FMP_SESSION_COOKIE)?.value;
  return decodeSessionToken(token);
}
