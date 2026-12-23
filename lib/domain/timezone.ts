/**
 * Strict Asia/Manila (UTC+08:00) operational calendar & midnight crossover utilities.
 * Timestamps are stored in UTC; all operational dates, 12:00 PM cutoffs, and
 * midnight crossover checks are evaluated in Asia/Manila (BR-05, BR-07).
 */

export const MANILA_TIMEZONE = 'Asia/Manila';

const manilaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: MANILA_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const manilaDateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA_TIMEZONE,
  year: 'numeric',
  month: 'short',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function toManilaDateString(isoUtc: string): string {
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid UTC timestamp: ${isoUtc}`);
  }
  return manilaDateFormatter.format(parsed);
}

export function formatManilaDateTime(isoUtc: string | null): string {
  if (!isoUtc) return '—';
  const parsed = new Date(isoUtc);
  if (Number.isNaN(parsed.getTime())) return '—';
  return `${manilaDateTimeFormatter.format(parsed)} PHT`;
}

export function computeCrossoverFields(params: {
  checkInStartUtc: string;
  takeoffOrStdUtc: string;
  billingBasis?: 'CHECK_IN_MONTH' | 'TAKEOFF_MONTH';
}): {
  fmDate: string;
  checkInDate: string;
  revenueMonth: string;
  isCrossoverDay: boolean;
  inlineCrossoverRemark: string | null;
} {
  const checkInDate = toManilaDateString(params.checkInStartUtc);
  const fmDate = toManilaDateString(params.takeoffOrStdUtc);
  const isCrossoverDay = checkInDate !== fmDate;
  const basis = params.billingBasis ?? 'CHECK_IN_MONTH';
  const revenueMonth =
    basis === 'CHECK_IN_MONTH' ? checkInDate.slice(0, 7) : fmDate.slice(0, 7);

  const inlineCrossoverRemark = isCrossoverDay
    ? `CROSSOVER DAY: Check-In ${checkInDate} / Takeoff ${fmDate} (Revenue Month: ${revenueMonth})`
    : null;

  return {
    fmDate,
    checkInDate,
    revenueMonth,
    isCrossoverDay,
    inlineCrossoverRemark,
  };
}

/**
 * Operations daily cutoff: 12:00 PM PHT (04:00:00 UTC) on the day following fmDate.
 */
export function computeNextDayNoonManilaUtc(fmDate: string): string {
  const [y, m, d] = fmDate.split('-').map(Number);
  const nextDayUtc = new Date(Date.UTC(y, m - 1, d + 1, 4, 0, 0));
  return nextDayUtc.toISOString();
}

export function minutesBetweenUtc(
  startIsoUtc: string | null,
  referenceIsoUtc: string
): number | null {
  if (!startIsoUtc) return null;
  const startMs = new Date(startIsoUtc).getTime();
  const refMs = new Date(referenceIsoUtc).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(refMs)) return null;
  return Math.max(0, Math.round((refMs - startMs) / 60000));
}
