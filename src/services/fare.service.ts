import { getDistance } from 'geolib';
import { Location, RideTier } from '../types';

export class FareService {
  private readonly BASE_FARES = {
    [RideTier.ECONOMY]: 50,
    [RideTier.PREMIUM]: 100,
    [RideTier.LUXURY]: 200
  };

  private readonly PER_KM_RATES = {
    [RideTier.ECONOMY]: 12,
    [RideTier.PREMIUM]: 20,
    [RideTier.LUXURY]: 35
  };

  private readonly PER_MINUTE_RATES = {
    [RideTier.ECONOMY]: 2,
    [RideTier.PREMIUM]: 3,
    [RideTier.LUXURY]: 5
  };

  calculateEstimatedFare(
    pickupLocation: Location,
    dropoffLocation: Location,
    tier: RideTier,
    surgeMultiplier: number = 1.0
  ): { estimatedFare: number; distanceKm: number; estimatedDurationMinutes: number } {
    const distanceMeters = getDistance(
      { latitude: pickupLocation.latitude, longitude: pickupLocation.longitude },
      { latitude: dropoffLocation.latitude, longitude: dropoffLocation.longitude }
    );

    const distanceKm = distanceMeters / 1000;
    const estimatedDurationMinutes = Math.ceil(distanceKm / 0.5);

    const baseFare = this.BASE_FARES[tier];
    const distanceFare = distanceKm * this.PER_KM_RATES[tier];
    const timeFare = estimatedDurationMinutes * this.PER_MINUTE_RATES[tier];

    const totalFare = (baseFare + distanceFare + timeFare) * surgeMultiplier;

    return {
      estimatedFare: Math.round(totalFare * 100) / 100,
      distanceKm: Math.round(distanceKm * 100) / 100,
      estimatedDurationMinutes
    };
  }

  calculateFinalFare(
    distanceKm: number,
    durationMinutes: number,
    tier: RideTier,
    surgeMultiplier: number = 1.0
  ): number {
    const baseFare = this.BASE_FARES[tier];
    const distanceFare = distanceKm * this.PER_KM_RATES[tier];
    const timeFare = durationMinutes * this.PER_MINUTE_RATES[tier];

    const totalFare = (baseFare + distanceFare + timeFare) * surgeMultiplier;

    return Math.round(totalFare * 100) / 100;
  }
}
