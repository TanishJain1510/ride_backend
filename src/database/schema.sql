CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE ride_status AS ENUM (
  'REQUESTED', 'SEARCHING', 'DRIVER_ASSIGNED', 
  'DRIVER_ARRIVED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'
);

CREATE TYPE driver_status AS ENUM (
  'OFFLINE', 'AVAILABLE', 'BUSY', 'ON_BREAK'
);

CREATE TYPE payment_status AS ENUM (
  'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'REFUNDED'
);

CREATE TYPE payment_method AS ENUM (
  'CASH', 'CARD', 'WALLET', 'UPI'
);

CREATE TYPE ride_tier AS ENUM (
  'ECONOMY', 'PREMIUM', 'LUXURY'
);

CREATE TABLE riders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(20) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  rating DECIMAL(3, 2) DEFAULT 5.00,
  total_rides INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE drivers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  phone VARCHAR(20) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  status driver_status DEFAULT 'OFFLINE',
  vehicle_type ride_tier NOT NULL,
  vehicle_number VARCHAR(50) NOT NULL,
  rating DECIMAL(3, 2) DEFAULT 5.00,
  total_rides INTEGER DEFAULT 0,
  current_latitude DECIMAL(10, 8),
  current_longitude DECIMAL(11, 8),
  last_location_update TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE rides (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rider_id UUID NOT NULL REFERENCES riders(id),
  driver_id UUID REFERENCES drivers(id),
  pickup_latitude DECIMAL(10, 8) NOT NULL,
  pickup_longitude DECIMAL(11, 8) NOT NULL,
  pickup_address TEXT,
  dropoff_latitude DECIMAL(10, 8) NOT NULL,
  dropoff_longitude DECIMAL(11, 8) NOT NULL,
  dropoff_address TEXT,
  status ride_status DEFAULT 'REQUESTED',
  tier ride_tier NOT NULL,
  payment_method payment_method NOT NULL,
  estimated_fare DECIMAL(10, 2),
  final_fare DECIMAL(10, 2),
  surge_multiplier DECIMAL(3, 2) DEFAULT 1.00,
  distance_km DECIMAL(10, 2),
  duration_minutes INTEGER,
  requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  accepted_at TIMESTAMP,
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  cancelled_at TIMESTAMP,
  idempotency_key VARCHAR(255) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  ride_id UUID NOT NULL REFERENCES rides(id),
  rider_id UUID NOT NULL REFERENCES riders(id),
  amount DECIMAL(10, 2) NOT NULL,
  payment_method payment_method NOT NULL,
  status payment_status DEFAULT 'PENDING',
  transaction_id VARCHAR(255),
  gateway_response JSONB,
  idempotency_key VARCHAR(255) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE driver_locations (
  id BIGSERIAL PRIMARY KEY,
  driver_id UUID NOT NULL REFERENCES drivers(id),
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE surge_areas (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  area_id VARCHAR(100) UNIQUE NOT NULL,
  center_latitude DECIMAL(10, 8) NOT NULL,
  center_longitude DECIMAL(11, 8) NOT NULL,
  radius_km DECIMAL(5, 2) NOT NULL,
  multiplier DECIMAL(3, 2) NOT NULL,
  active_rides INTEGER DEFAULT 0,
  available_drivers INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_drivers_status_location ON drivers(status, current_latitude, current_longitude) 
  WHERE status = 'AVAILABLE';

CREATE INDEX idx_rides_idempotency_key ON rides(idempotency_key);
CREATE INDEX idx_rides_status_requested ON rides(status, requested_at DESC);

CREATE INDEX idx_payments_idempotency_key ON payments(idempotency_key);

CREATE INDEX idx_driver_locations_driver_timestamp ON driver_locations(driver_id, timestamp DESC);

CREATE INDEX idx_surge_areas_area_id ON surge_areas(area_id);
