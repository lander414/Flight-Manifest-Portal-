export type EnvironmentBadgeKind = 'development' | 'test';

export function getAppEnvironment(): 'development' | 'test' | 'production' {
  const raw = (
    process.env.NEXT_PUBLIC_APP_ENV ||
    process.env.NODE_ENV ||
    'development'
  ).toLowerCase();
  if (raw === 'production' || raw === 'prod') return 'production';
  if (raw === 'test' || raw === 'staging' || raw === 'uat') return 'test';
  return 'development';
}

export function getEnvironmentBadgeKind(): EnvironmentBadgeKind | null {
  const env = getAppEnvironment();
  if (env === 'production') return null;
  return env;
}

export function isDemoRoleSwitcherEnabled(): boolean {
  if (getAppEnvironment() === 'production') return false;
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_ROLE_SWITCHER !== 'false';
}

export function getDataMode(): 'mock' | 'supabase' {
  const mode = (process.env.FMP_DATA_MODE || 'mock').toLowerCase();
  if (mode === 'supabase') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL_FMP;
    const key = process.env.SUPABASE_SECRET_KEY_FMP;
    if (url && key) return 'supabase';
  }
  return 'mock';
}
