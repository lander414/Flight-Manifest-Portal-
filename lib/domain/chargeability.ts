import type {
  MasterFacility,
  MasterFlightCategory,
  SystemSettings,
} from './types';

/**
 * BR-03 (Dual Tagging) & BR-04 (PSC Chargeability Matrix):
 * - MTB / CONTINGENCY Commercial/Charter/Special departures are PSC billable.
 * - AIR_MABUHAY & ALPHALAND are non-PSC (lease / revenue share).
 * - CARGO_BSP follows the GAP-03 policy toggle (exclude_cargo_bsp_from_psc).
 * - ARRIVAL flights are not departing PSC-billed flights.
 */
export function evaluatePscBillable(params: {
  direction: 'DEPARTURE' | 'ARRIVAL';
  facility: MasterFacility;
  category: MasterFlightCategory;
  settings: Pick<SystemSettings, 'exclude_cargo_bsp_from_psc'>;
}): boolean {
  if (params.direction !== 'DEPARTURE') return false;
  if (!params.facility.isPscChargeable || params.facility.isLeaseRevenueShare) {
    return false;
  }
  if (params.category.code === 'CARGO_BSP') {
    return !params.settings.exclude_cargo_bsp_from_psc;
  }
  return params.category.defaultPscBillable;
}
