/**
 * Generated-style TypeScript definitions matching supabase/migrations/*_fmp_*.sql.
 * Can be regenerated directly with `supabase gen types typescript` once linked.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      fmp_airlines: {
        Row: {
          id: string;
          iata_code: string;
          icao_code: string | null;
          name: string;
          carrier_type: 'INTERNATIONAL' | 'DOMESTIC' | 'GA_CHARTER';
          counter_refund_applicable: boolean;
          is_onboarded: boolean;
          is_active: boolean;
          billing_email: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['fmp_airlines']['Row']> & {
          iata_code: string;
          name: string;
          carrier_type: 'INTERNATIONAL' | 'DOMESTIC' | 'GA_CHARTER';
        };
        Update: Partial<Database['public']['Tables']['fmp_airlines']['Row']>;
      };
      fmp_flights: {
        Row: {
          id: string;
          fm_date: string;
          check_in_date: string;
          revenue_month: string;
          flight_number: string;
          direction: 'DEPARTURE' | 'ARRIVAL';
          airline_id: string;
          facility_id: string;
          category_id: string;
          aircraft_type: string | null;
          tail_number: string | null;
          origin_iata: string;
          destination_iata: string;
          bay_number: string | null;
          std_utc: string | null;
          atd_utc: string | null;
          sta_utc: string | null;
          ata_utc: string | null;
          ops_status:
            | 'SCHEDULED'
            | 'BOARDING'
            | 'DEPARTED'
            | 'DIVERTED'
            | 'CANCELLED'
            | 'RETURN_TO_BAY';
          ops_adult_pax: number;
          ops_infant_pax: number;
          ops_exempt_pax: number;
          is_crossover_day: boolean;
          is_psc_billable: boolean;
          is_ga_advisory: boolean;
          remarks: string | null;
          row_version: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database['public']['Tables']['fmp_flights']['Row']> & {
          fm_date: string;
          check_in_date: string;
          revenue_month: string;
          flight_number: string;
          airline_id: string;
          facility_id: string;
          category_id: string;
          destination_iata: string;
        };
        Update: Partial<Database['public']['Tables']['fmp_flights']['Row']>;
      };
      fmp_flight_manifests: {
        Row: {
          id: string;
          flight_id: string;
          airline_id: string;
          version_no: number;
          is_current: boolean;
          stage:
            | 'PENDING_MANIFEST'
            | 'OVERDUE_MISSING'
            | 'STATION_PROVISIONAL'
            | 'MAIN_AIRLINE_LOCKED'
            | 'AMENDMENT_PENDING'
            | 'FROZEN_FOR_SOA';
          submission_channel: 'PORTAL_WEB' | 'PORTAL_CSV' | 'UPLOAD_ON_BEHALF';
          reported_status: 'DEPARTED' | 'DIVERTED' | 'CANCELLED';
          adult_pax: number;
          infant_pax: number;
          exempt_pax: number;
          offloaded_pax: number;
          offload_reason: string | null;
          email_reference: string | null;
          attachment_name: string | null;
          attachment_path: string | null;
          submitted_by: string | null;
          submitted_at: string | null;
          locked_by: string | null;
          locked_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<
          Database['public']['Tables']['fmp_flight_manifests']['Row']
        > & {
          flight_id: string;
          airline_id: string;
          stage: Database['public']['Tables']['fmp_flight_manifests']['Row']['stage'];
        };
        Update: Partial<
          Database['public']['Tables']['fmp_flight_manifests']['Row']
        >;
      };
      fmp_audit_logs: {
        Row: {
          id: string;
          entity_type: string;
          entity_id: string;
          action: string;
          actor_id: string | null;
          actor_name: string;
          actor_role: string;
          reason: string | null;
          before_data: Json | null;
          after_data: Json | null;
          created_at: string;
        };
        Insert: {
          entity_type: string;
          entity_id: string;
          action: string;
          actor_id?: string | null;
          actor_name: string;
          actor_role: string;
          reason?: string | null;
          before_data?: Json | null;
          after_data?: Json | null;
        };
        Update: never;
      };
    };
  };
}
