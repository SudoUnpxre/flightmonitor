/** Types aligned with Duffel Flights API (Duffel-Version: v2) offer request / offer schemas. */

export type DuffelCabinClass = "economy" | "premium_economy" | "business" | "first";

export interface DuffelPassengerInput {
  type?: "adult";
  age?: number;
}

export interface DuffelSliceInput {
  origin: string;
  destination: string;
  departure_date: string;
}

export interface DuffelOfferRequestBody {
  data: {
    slices: DuffelSliceInput[];
    passengers: DuffelPassengerInput[];
    cabin_class?: DuffelCabinClass;
    max_connections?: number;
  };
}

export interface DuffelAirline {
  iata_code?: string | null;
  name?: string | null;
  id?: string;
}

export interface DuffelPlace {
  iata_code?: string | null;
  name?: string | null;
  city_name?: string | null;
}

export interface DuffelBaggage {
  type?: string | null;
  quantity?: number | null;
}

export interface DuffelSegmentPassenger {
  passenger_id?: string;
  cabin_class?: string | null;
  cabin_class_marketing_name?: string | null;
  fare_basis_code?: string | null;
  baggages?: DuffelBaggage[] | null;
}

export interface DuffelSegment {
  id?: string;
  departing_at?: string;
  arriving_at?: string;
  duration?: string | null;
  origin?: DuffelPlace;
  destination?: DuffelPlace;
  marketing_carrier?: DuffelAirline | null;
  operating_carrier?: DuffelAirline | null;
  marketing_carrier_flight_number?: string | null;
  operating_carrier_flight_number?: string | null;
  passengers?: DuffelSegmentPassenger[] | null;
}

export interface DuffelSlice {
  id?: string;
  duration?: string | null;
  origin?: DuffelPlace;
  destination?: DuffelPlace;
  segments?: DuffelSegment[] | null;
}

export interface DuffelOffer {
  id: string;
  total_amount?: string | null;
  total_currency?: string | null;
  base_amount?: string | null;
  base_currency?: string | null;
  tax_amount?: string | null;
  tax_currency?: string | null;
  expires_at?: string | null;
  created_at?: string | null;
  live_mode?: boolean;
  slices?: DuffelSlice[] | null;
  owner?: DuffelAirline | null;
}

export interface DuffelOfferRequestResponse {
  data: {
    id: string;
    live_mode?: boolean;
    cabin_class?: string | null;
    created_at?: string;
    offers?: DuffelOffer[] | null;
    slices?: unknown[];
    passengers?: unknown[];
  };
}

export interface DuffelErrorBody {
  errors?: Array<{
    type?: string;
    title?: string;
    message?: string;
    code?: string;
    documentation_url?: string;
  }>;
  meta?: Record<string, unknown>;
}
