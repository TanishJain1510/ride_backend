import { Router } from 'express';
import { RideController } from '../controllers/ride.controller';
import { DriverController } from '../controllers/driver.controller';
import {
  validateRequest,
  createRideSchema,
  updateLocationSchema,
  acceptRideSchema
} from '../middleware/validation';

const router = Router();

const rideController = new RideController();
const driverController = new DriverController();

router.post('/v1/rides', validateRequest(createRideSchema), rideController.createRide);
router.get('/v1/rides/:id', rideController.getRide);

router.get('/v1/drivers/:id/available-rides', driverController.getAvailableRides);
router.post('/v1/drivers/:id/location', validateRequest(updateLocationSchema), driverController.updateLocation);
router.post('/v1/drivers/:id/accept', validateRequest(acceptRideSchema), driverController.acceptRide);
router.put('/v1/drivers/:id/status', driverController.updateStatus);

export default router;
