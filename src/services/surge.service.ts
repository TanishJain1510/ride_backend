import { query } from '../config/database';
import { CACHE_KEYS, CACHE_TTL } from '../config/redis';
import { Location } from '../types';
import { CacheService } from './cache.service';

export class SurgeService {
  private readonly MAX_MULTIPLIER = parseFloat(process.env.SURGE_MULTIPLIER_MAX || '3.0');
  private readonly MIN_MULTIPLIER = parseFloat(process.env.SURGE_MULTIPLIER_MIN || '1.0');

  async calculateSurgeMultiplier(location: Location): Promise<number> {
    const areaId = this.getAreaId(location);
    const cacheKey = CACHE_KEYS.SURGE_AREA(areaId);

    const cached = await CacheService.get<number>(cacheKey);
    if (cached) {
      return cached;
    }

    const radiusKm = 2;
    const radiusInDegrees = radiusKm / 111.32;

    const [activeRidesResult, availableDriversResult] = await Promise.all([
      query(
        `SELECT COUNT(*) as count FROM rides 
         WHERE status IN ('REQUESTED', 'SEARCHING', 'DRIVER_ASSIGNED')
         AND pickup_latitude BETWEEN $1 AND $2
         AND pickup_longitude BETWEEN $3 AND $4
         AND requested_at > NOW() - INTERVAL '15 minutes'`,
        [
          location.latitude - radiusInDegrees,
          location.latitude + radiusInDegrees,
          location.longitude - radiusInDegrees,
          location.longitude + radiusInDegrees
        ]
      ),
      query(
        `SELECT COUNT(*) as count FROM drivers 
         WHERE status = 'AVAILABLE'
         AND current_latitude BETWEEN $1 AND $2
         AND current_longitude BETWEEN $3 AND $4
         AND last_location_update > NOW() - INTERVAL '30 seconds'`,
        [
          location.latitude - radiusInDegrees,
          location.latitude + radiusInDegrees,
          location.longitude - radiusInDegrees,
          location.longitude + radiusInDegrees
        ]
      )
    ]);

    const activeRides = parseInt(activeRidesResult.rows[0].count);
    const availableDrivers = parseInt(availableDriversResult.rows[0].count);

    let multiplier = this.MIN_MULTIPLIER;

    if (availableDrivers === 0) {
      multiplier = this.MAX_MULTIPLIER;
    } else {
      const demandSupplyRatio = activeRides / availableDrivers;
      
      if (demandSupplyRatio > 3) {
        multiplier = this.MAX_MULTIPLIER;
      } else if (demandSupplyRatio > 2) {
        multiplier = 2.5;
      } else if (demandSupplyRatio > 1.5) {
        multiplier = 2.0;
      } else if (demandSupplyRatio > 1) {
        multiplier = 1.5;
      }
    }

    await query(
      `INSERT INTO surge_areas (area_id, center_latitude, center_longitude, radius_km, multiplier, active_rides, available_drivers)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (area_id) 
       DO UPDATE SET multiplier = $5, active_rides = $6, available_drivers = $7, updated_at = NOW()`,
      [areaId, location.latitude, location.longitude, radiusKm, multiplier, activeRides, availableDrivers]
    );

    await CacheService.update(cacheKey, multiplier, CACHE_TTL.SURGE_PRICING);

    return multiplier;
  }

  private getAreaId(location: Location): string {
    const lat = Math.floor(location.latitude * 100) / 100;
    const lng = Math.floor(location.longitude * 100) / 100;
    return `area_${lat}_${lng}`;
  }
}
