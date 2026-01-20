import { Request, Response, NextFunction } from 'express';
import Joi from 'joi';

export const validateRequest = (schema: Joi.ObjectSchema) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const { error } = schema.validate(req.body, { abortEarly: false });
    
    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));
      
      res.status(400).json({ error: 'Validation failed', details: errors });
      return;
    }
    
    next();
  };
};

export const createRideSchema = Joi.object({
  rider_id: Joi.string().uuid().required(),
  pickup_location: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required(),
    address: Joi.string().optional()
  }).required(),
  dropoff_location: Joi.object({
    latitude: Joi.number().min(-90).max(90).required(),
    longitude: Joi.number().min(-180).max(180).required(),
    address: Joi.string().optional()
  }).required(),
  tier: Joi.string().valid('ECONOMY', 'PREMIUM', 'LUXURY').required(),
  payment_method: Joi.string().valid('CASH', 'CARD', 'WALLET', 'UPI').required(),
  idempotency_key: Joi.string().optional()
});

export const updateLocationSchema = Joi.object({
  latitude: Joi.number().min(-90).max(90).required(),
  longitude: Joi.number().min(-180).max(180).required()
});

export const acceptRideSchema = Joi.object({
  ride_id: Joi.string().uuid().required()
});

export const endTripSchema = Joi.object({
  actual_distance_km: Joi.number().min(0).optional(),
  actual_duration_minutes: Joi.number().integer().min(0).optional()
});

export const processPaymentSchema = Joi.object({
  ride_id: Joi.string().uuid().required(),
  rider_id: Joi.string().uuid().required(),
  amount: Joi.number().min(0).required(),
  payment_method: Joi.string().valid('CASH', 'CARD', 'WALLET', 'UPI').required(),
  idempotency_key: Joi.string().optional()
});
