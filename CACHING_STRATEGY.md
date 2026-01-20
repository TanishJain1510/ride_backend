# Caching Strategy - GoComet

## Overview

The GoComet backend uses a **Write-Through + Redis Pub/Sub** caching strategy for optimal performance and consistency across multiple backend instances.

## Architecture

### CacheService (`src/services/cache.service.ts`)

Centralized cache management service that handles:
- **Get/Set operations** with automatic JSON serialization
- **Write-through updates** that update cache and notify other instances
- **Invalidation** with multi-instance synchronization via Pub/Sub
- **Pattern-based invalidation** for bulk cache clearing

### Redis Pub/Sub Channels

**Channels:**
- `cache:invalidate` - Single key invalidation
- `cache:update` - Write-through cache updates
- `cache:invalidate:pattern` - Pattern-based invalidation

**Benefits:**
- All backend instances stay synchronized
- No stale data across horizontal scaling
- Immediate cache consistency

## Cache Invalidation Strategy

### ❌ Old Approach (TTL-Only)
```typescript
// Problem: Stale data for up to 60 seconds
await redisClient.setex(key, 60, JSON.stringify(data));
```

### ✅ New Approach (Write-Through + Pub/Sub)
```typescript
// Write-through: Update cache immediately after DB write
await CacheService.update(key, data, ttl);

// Invalidate: Clear cache immediately on state change
await CacheService.invalidate(key);

// Pattern invalidation: Clear related caches
await CacheService.invalidatePattern('drivers:available:*');
```

## Implementation Examples

### 1. Ride Status Updates
```typescript
// Update database
await query('UPDATE rides SET status = $1 WHERE id = $2', [status, rideId]);

// Invalidate cache immediately (all instances notified)
await CacheService.invalidate(CACHE_KEYS.RIDE(rideId));
```

### 2. Driver Location Updates
```typescript
// Update database
await query('UPDATE drivers SET current_latitude = $1, current_longitude = $2 WHERE id = $3', 
  [lat, lng, driverId]);

// Write-through: Update cache with fresh data
await CacheService.update(
  CACHE_KEYS.DRIVER_LOCATION(driverId),
  { latitude: lat, longitude: lng, timestamp: new Date() },
  CACHE_TTL.DRIVER_LOCATION
);

// Invalidate affected caches
await CacheService.invalidatePattern('drivers:available:*');
```

### 3. Surge Pricing
```typescript
// Update database
await query('INSERT INTO surge_areas ... ON CONFLICT DO UPDATE ...');

// Write-through: Cache the calculated multiplier
await CacheService.update(cacheKey, multiplier, CACHE_TTL.SURGE_PRICING);
```

## Cache Keys

Defined in `src/config/redis.ts`:

```typescript
CACHE_KEYS = {
  DRIVER_LOCATION: (driverId) => `driver:location:${driverId}`,
  DRIVER_STATUS: (driverId) => `driver:status:${driverId}`,
  RIDE: (rideId) => `ride:${rideId}`,
  AVAILABLE_DRIVERS: (lat, lng, tier) => `drivers:available:${lat}:${lng}:${tier}`,
  SURGE_AREA: (areaId) => `surge:area:${areaId}`,
  IDEMPOTENCY: (key) => `idempotency:${key}`,
}
```

## Cache TTLs

```typescript
CACHE_TTL = {
  DRIVER_LOCATION: 10,      // 10 seconds (high-frequency updates)
  RIDE_STATUS: 60,          // 60 seconds
  SURGE_PRICING: 30,        // 30 seconds (dynamic pricing)
  AVAILABLE_DRIVERS: 5,     // 5 seconds (real-time matching)
}
```

## Database Triggers

The `updated_at` triggers are **kept for audit trails and monitoring**, but **NOT used for cache invalidation**.

### Purpose of Triggers:
✅ **Audit trails** - Track when records were last modified  
✅ **Debugging** - Investigate issues with timestamps  
✅ **Analytics** - Monitor update frequency patterns  
✅ **New Relic dashboards** - Track data change patterns  

❌ **NOT for cache invalidation** - Use CacheService instead

## Performance Benefits

| Metric | Before | After |
|--------|--------|-------|
| **Cache consistency** | Stale up to 60s | Immediate |
| **Multi-instance sync** | ❌ No | ✅ Yes |
| **Cache miss penalty** | Same | Reduced (write-through) |
| **Horizontal scaling** | ❌ Issues | ✅ Supported |

## Best Practices

### DO ✅
- Use `CacheService.update()` for write-through caching
- Use `CacheService.invalidate()` immediately after DB updates
- Use `CacheService.invalidatePattern()` for related caches
- Keep TTLs short for frequently changing data

### DON'T ❌
- Don't use `redisClient` directly (use CacheService)
- Don't rely on TTL-only for consistency
- Don't forget to invalidate related caches
- Don't use `updated_at` for cache invalidation logic

## Scaling Considerations

### Horizontal Scaling
- ✅ Pub/Sub ensures all instances stay synchronized
- ✅ No manual coordination needed
- ✅ Works with load balancers

### High Traffic (10k requests/min)
- ✅ Write-through reduces cache misses
- ✅ Pattern invalidation is efficient
- ✅ Short TTLs prevent memory bloat

### 200k Location Updates/sec
- ✅ Write-through updates are async
- ✅ Pattern invalidation batches related keys
- ✅ TTL of 10s prevents cache overflow

## Monitoring

Track these metrics in New Relic:
- Cache hit/miss ratio
- Pub/Sub message latency
- Pattern invalidation frequency
- Cache memory usage

## Migration Notes

All controllers and services have been migrated to use `CacheService`:
- ✅ `ride.controller.ts`
- ✅ `driver.controller.ts`
- ✅ `matching.service.ts`
- ✅ `surge.service.ts`
- ✅ `payment.service.ts`

Direct `redisClient` usage has been removed in favor of centralized `CacheService`.
