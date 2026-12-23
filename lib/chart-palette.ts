/** LIPAD corporate navy — primary chart fill/stroke. */
export const BRAND_NAVY = '#003087';

/** LIPAD corporate orange — compact highlights, accents, alerts. */
export const BRAND_ORANGE = '#fe5000';

/** Navy opacity steps keeping multi-series charts strictly inside LIPAD's palette. */
export const NAVY_SERIES = [
  'rgba(0, 48, 135, 0.95)',
  'rgba(0, 48, 135, 0.78)',
  'rgba(0, 48, 135, 0.62)',
  'rgba(0, 48, 135, 0.46)',
  'rgba(0, 48, 135, 0.32)',
  'rgba(0, 48, 135, 0.2)',
] as const;

export function navySeriesColor(index: number): string {
  return NAVY_SERIES[index % NAVY_SERIES.length];
}
