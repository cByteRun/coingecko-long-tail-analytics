import { address } from '@solana/kit';
import { z } from 'zod';
export const publicKey = z.string().refine((value) => {
  try { address(value); return true; } catch { return false; }
}, 'Expected a Solana public key.');
export const scanMode = z.enum(['scanner', 'trending', 'new']);
export const interval = z.enum(['15m', '1h', '4h', '1d']);
export const reportId = z.uuid();
export const reportInput = z.object({
  sector: z.string().max(80).nullable().optional(),
  asOf: z.iso.datetime().optional(),
});
