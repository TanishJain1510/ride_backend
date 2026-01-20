import { getDistance } from 'geolib';
import { query } from '../config/database';
import { CACHE_KEYS, CACHE_TTL } from '../config/redis';
import { Driver, Location, RideTier, DriverStatus } from '../types';
import { CacheService } from './cache.service';

export class MatchingService {
  private readonly SEARCH_RADIUS_KM = parseFloat(process.env.DRIVER_SEARCH_RADIUS_KM || '5');
  private readonly MAX_RESULTS = parseInt(process.env.MAX_DRIVER_RESULTS || '20');

  async findNearbyDrivers(
    pickupLocation: Location,
    tier: RideTier,
    limit: number = this.MAX_RESULTS
  ): Promise<Driver[]> {
    const cacheKey = CACHE_KEYS.AVAILABLE_DRIVERS(
      pickupLocation.latitude,
      pickupLocation.longitude,
      tier
    );

    const cached = await CacheService.get<Driver[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const radiusInDegrees = this.SEARCH_RADIUS_KM / 111.32;

    const result = await query(
      `SELECT 
        id, name, email, phone, status, vehicle_type, vehicle_number,
        rating, total_rides, current_latitude, current_longitude,
        last_location_update, created_at, updated_at
      FROM drivers
      WHERE status = $1
        AND vehicle_type = $2
        AND current_latitude IS NOT NULL
        AND current_longitude IS NOT NULL
        AND current_latitude BETWEEN $3 AND $4
        AND current_longitude BETWEEN $5 AND $6
        AND last_location_update > NOW() - INTERVAL '30 seconds'
      ORDER BY 
        (current_latitude - $7) * (current_latitude - $7) + 
        (current_longitude - $8) * (current_longitude - $8)
      LIMIT $9`,
      [
        DriverStatus.AVAILABLE,
        tier,
        pickupLocation.latitude - radiusInDegrees,
        pickupLocation.latitude + radiusInDegrees,
        pickupLocation.longitude - radiusInDegrees,
        pickupLocation.longitude + radiusInDegrees,
        pickupLocation.latitude,
        pickupLocation.longitude,
        limit
      ]
    );

    const drivers: Driver[] = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      status: row.status,
      vehicle_type: row.vehicle_type,
      vehicle_number: row.vehicle_number,
      rating: parseFloat(row.rating),
      total_rides: row.total_rides,
      current_location: row.current_latitude && row.current_longitude ? {
        latitude: parseFloat(row.current_latitude),
        longitude: parseFloat(row.current_longitude)
      } : undefined,
      last_location_update: row.last_location_update,
      created_at: row.created_at,
      updated_at: row.updated_at
    }));

    const driversWithDistance = drivers
      .map(driver => ({
        driver,
        distance: driver.current_location ? getDistance(
          { latitude: pickupLocation.latitude, longitude: pickupLocation.longitude },
          { latitude: driver.current_location.latitude, longitude: driver.current_location.longitude }
        ) / 1000 : Infinity
      }))
      .filter(item => item.distance <= this.SEARCH_RADIUS_KM)
      .sort((a, b) => {
        if (Math.abs(a.distance - b.distance) < 0.5) {
          return b.driver.rating - a.driver.rating;
        }
        return a.distance - b.distance;
      })
      .map(item => item.driver);

    await CacheService.set(cacheKey, driversWithDistance, CACHE_TTL.AVAILABLE_DRIVERS);

    return driversWithDistance;
  }

  async assignDriverToRide(rideId: string, driverId: string): Promise<boolean> {
    const client = await query('BEGIN', []);
    
    try {
      const driverCheck = await query(
        'SELECT status FROM drivers WHERE id = $1 FOR UPDATE',
        [driverId]
      );

      if (driverCheck.rows.length === 0 || driverCheck.rows[0].status !== DriverStatus.AVAILABLE) {
        await query('ROLLBACK', []);
        return false;
      }

      await query(
        'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
        [DriverStatus.BUSY, driverId]
      );

      await query(
        'UPDATE rides SET driver_id = $1, status = $2, accepted_at = NOW(), updated_at = NOW() WHERE id = $3',
        ['DRIVER_ASSIGNED', driverId, rideId]
      );

      await query('COMMIT', []);

      await CacheService.invalidate(CACHE_KEYS.DRIVER_STATUS(driverId));
      await CacheService.invalidate(CACHE_KEYS.RIDE(rideId));
      await CacheService.invalidatePattern('drivers:available:*');

      return true;
    } catch (error) {
      await query('ROLLBACK', []);
      throw error;
    }
  }
}
