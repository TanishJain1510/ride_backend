import { Request, Response } from 'express';
import { query } from '../config/database';
import { CACHE_KEYS, CACHE_TTL } from '../config/redis';
import { DriverStatus } from '../types';
import { CacheService } from '../services/cache.service';

export class DriverController {
  getAvailableRides = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;

      const driver = await query(
        'SELECT current_latitude, current_longitude FROM drivers WHERE id = $1',
        [id]
      );

      if (driver.rows.length === 0) {
        res.status(404).json({ error: 'Driver not found' });
        return;
      }

      const { current_latitude, current_longitude } = driver.rows[0];

      const rides = await query(
        `SELECT * FROM rides 
         WHERE status IN ('REQUESTED', 'SEARCHING')
         AND pickup_latitude BETWEEN $1 AND $2
         AND pickup_longitude BETWEEN $3 AND $4
         ORDER BY requested_at ASC
         LIMIT 10`,
        [
          parseFloat(current_latitude) - 0.1,
          parseFloat(current_latitude) + 0.1,
          parseFloat(current_longitude) - 0.1,
          parseFloat(current_longitude) + 0.1
        ]
      );

      res.status(200).json({ rides: rides.rows });
    } catch (error) {
      console.error('Get available rides error:', error);
      res.status(500).json({ error: 'Failed to get available rides' });
    }
  }

  updateLocation = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { latitude, longitude } = req.body;

      await Promise.all([
        query(
          `UPDATE drivers 
           SET current_latitude = $1, current_longitude = $2, 
               last_location_update = NOW(), updated_at = NOW()
           WHERE id = $3`,
          [latitude, longitude, id]
        ),
        query(
          'INSERT INTO driver_locations (driver_id, latitude, longitude) VALUES ($1, $2, $3)',
          [id, latitude, longitude]
        )
      ]);

      await CacheService.update(
        CACHE_KEYS.DRIVER_LOCATION(id),
        { latitude, longitude, timestamp: new Date() },
        CACHE_TTL.DRIVER_LOCATION
      );

      await CacheService.invalidatePattern('drivers:available:*');

      res.status(200).json({ success: true, message: 'Location updated' });
    } catch (error) {
      console.error('Update location error:', error);
      res.status(500).json({ error: 'Failed to update location' });
    }
  }

  acceptRide = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { ride_id } = req.body;

      const driverCheck = await query(
        'SELECT status FROM drivers WHERE id = $1',
        [id]
      );

      if (driverCheck.rows.length === 0) {
        res.status(404).json({ error: 'Driver not found' });
        return;
      }

      if (driverCheck.rows[0].status !== DriverStatus.AVAILABLE) {
        res.status(400).json({ error: 'Driver not available' });
        return;
      }

      const rideCheck = await query(
        'SELECT status, driver_id FROM rides WHERE id = $1',
        [ride_id]
      );

      if (rideCheck.rows.length === 0) {
        res.status(404).json({ error: 'Ride not found' });
        return;
      }

      if (rideCheck.rows[0].driver_id && rideCheck.rows[0].driver_id !== id) {
        res.status(400).json({ error: 'Ride already assigned to another driver' });
        return;
      }

      await query('BEGIN');

      try {
        await query(
          'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
          [DriverStatus.BUSY, id]
        );

        await query(
          `UPDATE rides 
           SET driver_id = $1, status = $2, accepted_at = NOW(), updated_at = NOW()
           WHERE id = $3`,
          ['DRIVER_ASSIGNED', id, ride_id]
        );

        await query('COMMIT');

        await Promise.all([
          CacheService.invalidate(CACHE_KEYS.DRIVER_STATUS(id)),
          CacheService.invalidate(CACHE_KEYS.RIDE(ride_id)),
          CacheService.invalidatePattern('drivers:available:*')
        ]);

        res.status(200).json({ success: true, message: 'Ride accepted' });
      } catch (error) {
        await query('ROLLBACK');
        throw error;
      }
    } catch (error) {
      console.error('Accept ride error:', error);
      res.status(500).json({ error: 'Failed to accept ride' });
    }
  }

  updateStatus = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { status } = req.body;

      await query(
        'UPDATE drivers SET status = $1, updated_at = NOW() WHERE id = $2',
        [status, id]
      );

      await CacheService.invalidate(CACHE_KEYS.DRIVER_STATUS(id));
      await CacheService.invalidatePattern('drivers:available:*');

      res.status(200).json({ success: true, message: 'Status updated' });
    } catch (error) {
      console.error('Update status error:', error);
      res.status(500).json({ error: 'Failed to update status' });
    }
  }
}
