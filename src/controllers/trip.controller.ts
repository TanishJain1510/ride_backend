import { Request, Response } from 'express';
import { query } from '../config/database';
import { redisClient, CACHE_KEYS } from '../config/redis';
import { FareService } from '../services/fare.service';
import { RideStatus, DriverStatus } from '../types';

const fareService = new FareService();

export class TripController {
  async startTrip(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const rideCheck = await query(
        'SELECT status, driver_id FROM rides WHERE id = $1',
        [id]
      );

      if (rideCheck.rows.length === 0) {
        res.status(404).json({ error: 'Ride not found' });
        return;
      }

      if (rideCheck.rows[0].status !== 'DRIVER_ASSIGNED' && rideCheck.rows[0].status !== 'DRIVER_ARRIVED') {
        res.status(400).json({ error: 'Cannot start trip in current status' });
        return;
      }

      await query(
        `UPDATE rides 
         SET status = $1, started_at = NOW(), updated_at = NOW()
         WHERE id = $2`,
        [RideStatus.IN_PROGRESS, id]
      );

      await redisClient.del(CACHE_KEYS.RIDE(id));

      res.status(200).json({ success: true, message: 'Trip started' });
    } catch (error) {
      console.error('Start trip error:', error);
      res.status(500).json({ error: 'Failed to start trip' });
    }
  }

  async endTrip(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const { actual_distance_km, actual_duration_minutes } = req.body;

      const rideResult = await query(
        'SELECT * FROM rides WHERE id = $1',
        [id]
      );

      if (rideResult.rows.length === 0) {
        res.status(404).json({ error: 'Ride not found' });
        return;
      }

      const ride = rideResult.rows[0];

      if (ride.status !== RideStatus.IN_PROGRESS) {
        res.status(400).json({ error: 'Trip is not in progress' });
        return;
      }

      const finalFare = fareService.calculateFinalFare(
        actual_distance_km || ride.distance_km,
        actual_duration_minutes || ride.duration_minutes,
        ride.tier,
        parseFloat(ride.surge_multiplier)
      );

      await query('BEGIN');

      try {
        await query(
          `UPDATE rides 
           SET status = $1, completed_at = NOW(), final_fare = $2,
               distance_km = $3, duration_minutes = $4, updated_at = NOW()
           WHERE id = $5`,
          [
            RideStatus.COMPLETED,
            finalFare,
            actual_distance_km || ride.distance_km,
            actual_duration_minutes || ride.duration_minutes,
            id
          ]
        );

        if (ride.driver_id) {
          await query(
            `UPDATE drivers 
             SET status = $1, total_rides = total_rides + 1, updated_at = NOW()
             WHERE id = $2`,
            [DriverStatus.AVAILABLE, ride.driver_id]
          );
        }

        await query(
          'UPDATE riders SET total_rides = total_rides + 1, updated_at = NOW() WHERE id = $1',
          [ride.rider_id]
        );

        await query('COMMIT');

        await Promise.all([
          redisClient.del(CACHE_KEYS.RIDE(id)),
          ride.driver_id ? redisClient.del(CACHE_KEYS.DRIVER_STATUS(ride.driver_id)) : Promise.resolve()
        ]);

        res.status(200).json({
          success: true,
          message: 'Trip completed',
          final_fare: finalFare
        });
      } catch (error) {
        await query('ROLLBACK');
        throw error;
      }
    } catch (error) {
      console.error('End trip error:', error);
      res.status(500).json({ error: 'Failed to end trip' });
    }
  }
}
