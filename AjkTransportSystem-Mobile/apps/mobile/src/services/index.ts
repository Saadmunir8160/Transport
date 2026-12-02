import { realAuth, realRides } from './real';
import type { AuthService, RideService } from './types';

/** The app always talks to the real AZAD MOVE server (no offline sample mode). */
export const authService: AuthService = realAuth;
export const rideService: RideService = realRides;

export * from './types';
