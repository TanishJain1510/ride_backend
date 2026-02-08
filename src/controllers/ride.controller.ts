import { Request, Response } from 'express';
import { query } from '../config/database';
import { CACHE_KEYS, CACHE_TTL } from '../config/redis';
import { MatchingService } from '../services/matching.service';
import { SurgeService } from '../services/surge.service';
import { FareService } from '../services/fare.service';
import { CacheService } from '../services/cache.service';
import { RideStatus, RideTier } from '../types';
import { v4 as uuidv4 } from 'uuid';

const matchingService = new MatchingService();
const surgeService = new SurgeService();
const fareService = new FareService();

export class RideController {
  createRide = async (req: Request, res: Response): Promise<void> => {
    try {
      const {
        rider_id,
        pickup_location,
        dropoff_location,
        tier,
        payment_method,
        idempotency_key
      } = req.body;

      if (idempotency_key) {
        const cached = await CacheService.get(CACHE_KEYS.IDEMPOTENCY(idempotency_key));
        if (cached) {
          res.status(200).json(cached);
          return;
        }

        const existing = await query(
          'SELECT * FROM rides WHERE idempotency_key = $1',
          [idempotency_key]
        );

        if (existing.rows.length > 0) {
          const ride = this.formatRide(existing.rows[0]);
          res.status(200).json(ride);
          return;
        }
      }

      const surgeMultiplier = await surgeService.calculateSurgeMultiplier(pickup_location);

      const fareEstimate = fareService.calculateEstimatedFare(
        pickup_location,
        dropoff_location,
        tier,
        surgeMultiplier
      );

      const rideId = uuidv4();
      const effectiveIdempotencyKey = idempotency_key || uuidv4();

      const result = await query(
        `INSERT INTO rides (
          id, rider_id, pickup_latitude, pickup_longitude, pickup_address,
          dropoff_latitude, dropoff_longitude, dropoff_address,
          status, tier, payment_method, estimated_fare, surge_multiplier,
          distance_km, duration_minutes, idempotency_key
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        RETURNING *`,
        [
          rideId,
          rider_id,
          pickup_location.latitude,
          pickup_location.longitude,
          pickup_location.address || null,
          dropoff_location.latitude,
          dropoff_location.longitude,
          dropoff_location.address || null,
          RideStatus.REQUESTED,
          tier,
          payment_method,
          fareEstimate.estimatedFare,
          surgeMultiplier,
          fareEstimate.distanceKm,
          fareEstimate.estimatedDurationMinutes,
          effectiveIdempotencyKey
        ]
      );
      console.log(result.rows);

      const ride = this.formatRide(result.rows[0]);


      await CacheService.update(CACHE_KEYS.RIDE(rideId), ride, CACHE_TTL.RIDE_STATUS);

      if (idempotency_key) {
        await CacheService.set(CACHE_KEYS.IDEMPOTENCY(idempotency_key), ride, 3600);
      }

      this.searchForDriver(rideId, pickup_location, tier);

      res.status(201).json(ride);
    } catch (error) {
      console.error('Create ride error:', error);
      res.status(500).json({ error: 'Failed to create ride' });
    }
  }

  getRide = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const cached = await CacheService.get(CACHE_KEYS.RIDE(id));
      if (cached) {
        res.status(200).json(cached);
        return;
      }

      const result = await query(
        'SELECT * FROM rides WHERE id = $1',
        [id]
      );

      if (result.rows.length === 0) {
        res.status(404).json({ error: 'Ride not found' });
        return;
      }

      const ride = this.formatRide(result.rows[0]);

      await CacheService.update(CACHE_KEYS.RIDE(id), ride, CACHE_TTL.RIDE_STATUS);

      res.status(200).json(ride);
    } catch (error) {
      console.error('Get ride error:', error);
      res.status(500).json({ error: 'Failed to get ride' });
    }
  }

  private async searchForDriver(rideId: string, pickupLocation: any, tier: RideTier): Promise<void> {
    try {
      await query(
        'UPDATE rides SET status = $1, updated_at = NOW() WHERE id = $2',
        [RideStatus.SEARCHING, rideId]
      );

      await CacheService.invalidate(CACHE_KEYS.RIDE(rideId));

      const drivers = await matchingService.findNearbyDrivers(pickupLocation, tier, 5);

      if (drivers.length > 0) {
        await matchingService.assignDriverToRide(rideId, drivers[0].id);
      }
    } catch (error) {
      console.error('Search for driver error:', error);
    }
  }

  private formatRide(row: any): any {
    return {
      id: row.id,
      rider_id: row.rider_id,
      driver_id: row.driver_id,
      pickup_location: {
        latitude: parseFloat(row.pickup_latitude),
        longitude: parseFloat(row.pickup_longitude),
        address: row.pickup_address
      },
      dropoff_location: {
        latitude: parseFloat(row.dropoff_latitude),
        longitude: parseFloat(row.dropoff_longitude),
        address: row.dropoff_address
      },
      status: row.status,
      tier: row.tier,
      payment_method: row.payment_method,
      estimated_fare: row.estimated_fare ? parseFloat(row.estimated_fare) : null,
      final_fare: row.final_fare ? parseFloat(row.final_fare) : null,
      surge_multiplier: parseFloat(row.surge_multiplier),
      distance_km: row.distance_km ? parseFloat(row.distance_km) : null,
      duration_minutes: row.duration_minutes,
      requested_at: row.requested_at,
      accepted_at: row.accepted_at,
      started_at: row.started_at,
      completed_at: row.completed_at,
      cancelled_at: row.cancelled_at,
      created_at: row.created_at,
      updated_at: row.updated_at
    };
  }
}
