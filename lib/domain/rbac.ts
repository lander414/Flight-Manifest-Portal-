import type { SessionUser, UserRole } from './types';

export const ROLE_LABELS: Record<UserRole, string> = {
  SYSTEM_ADMIN: 'System Admin',
  FINANCE_MANAGER: 'Finance Manager',
  OPS_PLANNING: 'Operations Planning',
  AIRSIDE_OPS: 'Airside Operations',
  PSC: 'PSC Team',
  BILLING_AR: 'Billing & AR',
  TREASURY: 'Treasury & Collections',
  AIRLINE_STATION: 'Airline Station Agent',
  AIRLINE_HQ: 'Main Airline HQ Billing',
};

export function isExternalAirlineRole(role: UserRole): boolean {
  return role === 'AIRLINE_STATION' || role === 'AIRLINE_HQ';
}

export function canAccessAirlineData(
  user: SessionUser,
  airlineId: string
): boolean {
  if (!isExternalAirlineRole(user.role)) return true;
  return user.airlineId === airlineId;
}

export function canEditFmGrid(role: UserRole): boolean {
  return (
    role === 'SYSTEM_ADMIN' || role === 'OPS_PLANNING' || role === 'AIRSIDE_OPS'
  );
}

export function canImportSchedule(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'OPS_PLANNING';
}

export function canUploadOnBehalf(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'OPS_PLANNING' || role === 'PSC';
}

export function canSubmitManifestStage1(role: UserRole): boolean {
  return (
    role === 'SYSTEM_ADMIN' ||
    role === 'AIRLINE_STATION' ||
    role === 'AIRLINE_HQ'
  );
}

export function canLockManifestStage2(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'AIRLINE_HQ';
}

export function canRequestAmendment(role: UserRole): boolean {
  return (
    role === 'SYSTEM_ADMIN' ||
    role === 'AIRLINE_HQ' ||
    role === 'AIRLINE_STATION'
  );
}

export function canApproveAmendmentAsOps(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'OPS_PLANNING';
}

export function canApproveAmendmentAsPsc(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'PSC';
}

export function canResolveVariance(role: UserRole): boolean {
  return (
    role === 'SYSTEM_ADMIN' ||
    role === 'PSC' ||
    role === 'OPS_PLANNING' ||
    role === 'FINANCE_MANAGER'
  );
}

export function canRuleFinanceDispute(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'FINANCE_MANAGER';
}

export function canExportReports(role: UserRole): boolean {
  return !isExternalAirlineRole(role);
}

export function canManageSettings(role: UserRole): boolean {
  return role === 'SYSTEM_ADMIN' || role === 'FINANCE_MANAGER';
}

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'AIRLINE_STATION':
    case 'AIRLINE_HQ':
      return '/portal/airline';
    case 'PSC':
    case 'FINANCE_MANAGER':
      return '/portal/variances';
    case 'BILLING_AR':
    case 'TREASURY':
      return '/portal/billing';
    default:
      return '/portal/fm';
  }
}
