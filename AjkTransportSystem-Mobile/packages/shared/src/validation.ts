import { z } from 'zod';

/**
 * Pakistani mobile numbers. Accepts 03XXXXXXXXX, +923XXXXXXXXX or 923XXXXXXXXX
 * and normalises everything to +923XXXXXXXXX so the same person can't
 * register twice with different formats.
 */
export const pkMobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  // the apps show "+92" in front of the field, so "3XX XXXXXXX" alone is valid too
  .refine((v) => /^(\+92|92|0)?3\d{9}$/.test(v), 'Enter a valid mobile number, e.g. 03XX XXXXXXX')
  .transform((v) => `+92${v.slice(v.length - 10)}`);

export const latLng = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/** CNIC: 13 digits, with or without dashes; normalised to 12345-1234567-1. */
export const cnic = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ''))
  .refine((v) => /^\d{13}$/.test(v), 'Enter the 13-digit CNIC number')
  .transform((v) => `${v.slice(0, 5)}-${v.slice(5, 12)}-${v.slice(12)}`);

/**
 * Vehicle registration as written on the plate, e.g. "MRP 1234", "AJK-123",
 * "LEA 12 3456". Letters and digits only after normalising; must contain
 * at least one letter and one digit.
 */
export const plateNumber = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim())
  .refine((v) => /[A-Z]/.test(v) && /\d/.test(v) && v.replace(/ /g, '').length >= 4 && v.length <= 14, 'Invalid registration number');

export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters'); // bcrypt only reads the first 72 bytes
