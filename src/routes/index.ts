import { Router } from 'express';
import { RideController } from '../controllers/ride.controller';
import { DriverController } from '../controllers/driver.controller';
import { TripController } from '../controllers/trip.controller';
import { PaymentController } from '../controllers/payment.controller';
import {
  validateRequest,
  createRideSchema,
  updateLocationSchema,
  acceptRideSchema,
  endTripSchema,
  processPaymentSchema
} from '../middleware/validation';

const router = Router();

const rideController = new RideController();
const driverController = new DriverController();
const tripController = new TripController();
const paymentController = new PaymentController();

router.post('/v1/rides', validateRequest(createRideSchema), (req, res) => rideController.createRide(req, res));
router.get('/v1/rides/:id', (req, res) => rideController.getRide(req, res));

router.post('/v1/drivers/:id/location', validateRequest(updateLocationSchema), (req, res) => driverController.updateLocation(req, res));
router.post('/v1/drivers/:id/accept', validateRequest(acceptRideSchema), (req, res) => driverController.acceptRide(req, res));
router.put('/v1/drivers/:id/status', (req, res) => driverController.updateStatus(req, res));

router.post('/v1/trips/:id/start', (req, res) => tripController.startTrip(req, res));
router.post('/v1/trips/:id/end', validateRequest(endTripSchema), (req, res) => tripController.endTrip(req, res));

router.post('/v1/payments', validateRequest(processPaymentSchema), (req, res) => paymentController.processPayment(req, res));
router.get('/v1/payments/:id', (req, res) => paymentController.getPaymentStatus(req, res));

export default router;
