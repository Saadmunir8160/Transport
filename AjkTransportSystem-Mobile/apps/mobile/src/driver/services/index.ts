import { realDriverService } from './real';
import type { DriverService } from './types';

/** The app always talks to the real AZAD MOVE server (no offline sample mode). */
export const driverService: DriverService = realDriverService;

export * from './types';
