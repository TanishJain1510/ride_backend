# GoComet Ride Hailing Backend

A scalable, multi-tenant ride-hailing platform built with Node.js, TypeScript, PostgreSQL, and Redis.

## Features

- **Real-time Driver Matching**: Sub-second driver-rider matching with geospatial indexing
- **Dynamic Surge Pricing**: Demand-based pricing with configurable multipliers
- **Trip Lifecycle Management**: Complete ride flow from request to completion
- **Payment Integration**: Support for multiple payment methods with idempotency
- **High Performance**: Optimized for 100k+ drivers and 10k+ requests/min
- **Monitoring**: Integrated New Relic APM for performance tracking
- **Real-time Updates**: WebSocket support for live ride updates

## Tech Stack

- **Runtime**: Node.js 20+ with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL with PostGIS for geospatial queries
- **Cache**: Redis for high-speed data access
- **Monitoring**: New Relic APM
- **Testing**: Jest with coverage reporting

## Prerequisites

- Node.js 20+
- PostgreSQL 14+ with PostGIS extension
- Redis 7+
- npm or yarn

## Installation

```bash
# Install dependencies
cd backend
npm install

# Copy environment variables
cp .env.example .env

# Update .env with your configuration
```

## Database Setup

```bash
# Create database
createdb gocomet

# Enable PostGIS extension
psql gocomet -c "CREATE EXTENSION postgis;"

# Run migrations
psql gocomet < src/database/schema.sql
```

## Running the Application

```bash
# Development mode with hot reload
npm run dev

# Production build
npm run build
npm start

# Run tests
npm test

# Run tests with coverage
npm run test
```

## API Endpoints

### Rides

- `POST /v1/rides` - Create a new ride request
- `GET /v1/rides/:id` - Get ride status

### Drivers

- `POST /v1/drivers/:id/location` - Update driver location
- `POST /v1/drivers/:id/accept` - Accept ride assignment
- `PUT /v1/drivers/:id/status` - Update driver status

### Trips

- `POST /v1/trips/:id/start` - Start a trip
- `POST /v1/trips/:id/end` - End trip and calculate fare

### Payments

- `POST /v1/payments` - Process payment
- `GET /v1/payments/:id` - Get payment status

## Performance Optimizations

### Database Indexing

- Composite indexes on frequently queried columns
- Geospatial indexes for location-based queries
- Partial indexes for status-based filtering

### Caching Strategy

- Driver locations cached for 10 seconds
- Ride status cached for 60 seconds
- Surge pricing cached for 30 seconds
- Available drivers cached for 5 seconds

### Query Optimization

- Connection pooling (2-20 connections)
- Prepared statements for repeated queries
- Batch operations where possible
- Slow query logging (>100ms)

## Monitoring with New Relic

1. Sign up for New Relic (100GB free tier)
2. Get your license key
3. Update `NEW_RELIC_LICENSE_KEY` in `.env`
4. Start the application
5. View metrics at https://one.newrelic.com

### Key Metrics to Monitor

- API response times (p50, p95, p99)
- Database query performance
- Cache hit rates
- Error rates
- Throughput (requests/min)

## Architecture

### Scalability Features

- Stateless API servers for horizontal scaling
- Redis for distributed caching
- Connection pooling for database efficiency
- Async processing for non-blocking operations

### Consistency Guarantees

- Database transactions for atomic operations
- Idempotency keys for duplicate prevention
- Optimistic locking for concurrent updates
- Cache invalidation on data changes

## Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Generate coverage report
npm test -- --coverage
```

## Environment Variables

See `.env.example` for all available configuration options.

## License

MIT
