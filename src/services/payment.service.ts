import axios from 'axios';
import { query } from '../config/database';
import { CACHE_KEYS } from '../config/redis';
import { PaymentMethod, PaymentStatus } from '../types';
import { CacheService } from './cache.service';
import { v4 as uuidv4 } from 'uuid';

export class PaymentService {
  private readonly GATEWAY_URL = process.env.PAYMENT_GATEWAY_URL || '';
  private readonly GATEWAY_KEY = process.env.PAYMENT_GATEWAY_KEY || '';

  async processPayment(
    rideId: string,
    riderId: string,
    amount: number,
    paymentMethod: PaymentMethod,
    idempotencyKey?: string
  ): Promise<{ paymentId: string; status: PaymentStatus; transactionId?: string }> {
    const effectiveIdempotencyKey = idempotencyKey || uuidv4();

    const existingPayment = await this.checkIdempotency(effectiveIdempotencyKey);
    if (existingPayment) {
      return existingPayment;
    }

    const client = await query('BEGIN', []);

    try {
      const paymentId = uuidv4();

      await query(
        `INSERT INTO payments (id, ride_id, rider_id, amount, payment_method, status, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [paymentId, rideId, riderId, amount, paymentMethod, PaymentStatus.PENDING, effectiveIdempotencyKey]
      );

      let transactionId: string | undefined;
      let status = PaymentStatus.COMPLETED;
      let gatewayResponse: any = null;

      if (paymentMethod !== PaymentMethod.CASH) {
        try {
          const response = await this.callPaymentGateway(paymentId, amount, paymentMethod);
          transactionId = response.transactionId;
          status = response.status;
          gatewayResponse = response;
        } catch (error) {
          status = PaymentStatus.FAILED;
          gatewayResponse = { error: (error as Error).message };
        }
      }

      await query(
        `UPDATE payments 
         SET status = $1, transaction_id = $2, gateway_response = $3, updated_at = NOW()
         WHERE id = $4`,
        [status, transactionId, JSON.stringify(gatewayResponse), paymentId]
      );

      await query('COMMIT', []);

      const result = { paymentId, status, transactionId };
      await CacheService.set(
        CACHE_KEYS.IDEMPOTENCY(effectiveIdempotencyKey),
        result,
        3600
      );

      return result;
    } catch (error) {
      await query('ROLLBACK', []);
      throw error;
    }
  }

  private async checkIdempotency(idempotencyKey: string): Promise<any | null> {
    const cached = await CacheService.get(CACHE_KEYS.IDEMPOTENCY(idempotencyKey));
    if (cached) {
      return cached;
    }

    const result = await query(
      'SELECT id, status, transaction_id FROM payments WHERE idempotency_key = $1',
      [idempotencyKey]
    );

    if (result.rows.length > 0) {
      const payment = result.rows[0];
      return {
        paymentId: payment.id,
        status: payment.status,
        transactionId: payment.transaction_id
      };
    }

    return null;
  }

  private async callPaymentGateway(
    paymentId: string,
    amount: number,
    paymentMethod: PaymentMethod
  ): Promise<{ transactionId: string; status: PaymentStatus }> {
    if (!this.GATEWAY_URL) {
      return {
        transactionId: `mock_txn_${Date.now()}`,
        status: PaymentStatus.COMPLETED
      };
    }

    try {
      const response = await axios.post(
        `${this.GATEWAY_URL}/payments`,
        {
          paymentId,
          amount,
          paymentMethod,
          currency: 'INR'
        },
        {
          headers: {
            'Authorization': `Bearer ${this.GATEWAY_KEY}`,
            'Content-Type': 'application/json'
          },
          timeout: 5000
        }
      );

      return {
        transactionId: response.data.transactionId,
        status: response.data.status === 'success' ? PaymentStatus.COMPLETED : PaymentStatus.FAILED
      };
    } catch (error) {
      throw new Error(`Payment gateway error: ${(error as Error).message}`);
    }
  }
}
