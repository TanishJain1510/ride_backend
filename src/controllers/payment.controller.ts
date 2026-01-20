import { Request, Response } from 'express';
import { PaymentService } from '../services/payment.service';
import { query } from '../config/database';

const paymentService = new PaymentService();

export class PaymentController {
  async processPayment(req: Request, res: Response): Promise<void> {
    try {
      const { ride_id, rider_id, amount, payment_method, idempotency_key } = req.body;

      const rideCheck = await query(
        'SELECT status FROM rides WHERE id = $1',
        [ride_id]
      );

      if (rideCheck.rows.length === 0) {
        res.status(404).json({ error: 'Ride not found' });
        return;
      }

      if (rideCheck.rows[0].status !== 'COMPLETED') {
        res.status(400).json({ error: 'Ride must be completed before payment' });
        return;
      }

      const result = await paymentService.processPayment(
        ride_id,
        rider_id,
        amount,
        payment_method,
        idempotency_key
      );

      res.status(200).json(result);
    } catch (error) {
      console.error('Process payment error:', error);
      res.status(500).json({ error: 'Failed to process payment' });
    }
  }

  async getPaymentStatus(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const result = await query(
        'SELECT * FROM payments WHERE id = $1',
        [id]
      );

      if (result.rows.length === 0) {
        res.status(404).json({ error: 'Payment not found' });
        return;
      }

      res.status(200).json(result.rows[0]);
    } catch (error) {
      console.error('Get payment status error:', error);
      res.status(500).json({ error: 'Failed to get payment status' });
    }
  }
}
