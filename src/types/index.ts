export enum RideStatus {
  REQUESTED = 'REQUESTED',
  SEARCHING = 'SEARCHING',
  DRIVER_ASSIGNED = 'DRIVER_ASSIGNED',
  DRIVER_ARRIVED = 'DRIVER_ARRIVED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export enum DriverStatus {
  OFFLINE = 'OFFLINE',
  AVAILABLE = 'AVAILABLE',
  BUSY = 'BUSY',
  ON_BREAK = 'ON_BREAK'
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED'
}

export enum PaymentMethod {
  CASH = 'CASH',
  CARD = 'CARD',
  WALLET = 'WALLET',
  UPI = 'UPI'
}

export enum RideTier {
  ECONOMY = 'ECONOMY',
  PREMIUM = 'PREMIUM',
  LUXURY = 'LUXURY'
}

export interface Location {
  latitude: number;
  longitude: number;
  address?: string;
}

export interface Driver {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: DriverStatus;
  vehicle_type: RideTier;
  vehicle_number: string;
  rating: number;
  total_rides: number;
  current_location?: Location;
  last_location_update?: Date;
  created_at: Date;
  updated_at: Date;
}

export interface Rider {
  id: string;
  name: string;
  email: string;
  phone: string;
  rating: number;
  total_rides: number;
  created_at: Date;
  updated_at: Date;
}

export interface Ride {
  id: string;
  rider_id: string;
  driver_id?: string;
  pickup_location: Location;
  dropoff_location: Location;
  status: RideStatus;
  tier: RideTier;
  payment_method: PaymentMethod;
  estimated_fare?: number;
  final_fare?: number;
  surge_multiplier: number;
  distance_km?: number;
  duration_minutes?: number;
  requested_at: Date;
  accepted_at?: Date;
  started_at?: Date;
  completed_at?: Date;
  cancelled_at?: Date;
  idempotency_key?: string;
  created_at: Date;
  updated_at: Date;
}

export interface Payment {
  id: string;
  ride_id: string;
  rider_id: string;
  amount: number;
  payment_method: PaymentMethod;
  status: PaymentStatus;
  transaction_id?: string;
  gateway_response?: any;
  idempotency_key?: string;
  created_at: Date;
  updated_at: Date;
}

export interface DriverLocation {
  driver_id: string;
  latitude: number;
  longitude: number;
  timestamp: Date;
}

export interface SurgeArea {
  area_id: string;
  center: Location;
  radius_km: number;
  multiplier: number;
  active_rides: number;
  available_drivers: number;
  updated_at: Date;
}
