import { z } from 'zod';

export const deviceListSchema = z.object({
  query: z.object({
    stationId: z.string().uuid().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED']).optional(),
    connectionStatus: z.enum(['ONLINE', 'OFFLINE', 'AP_MODE', 'CONNECTING']).optional(),
  }),
});

export const deviceGetSchema = z.object({
  params: z.object({
    deviceId: z.string().min(1, 'Device ID is required'),
  }),
});

export const deviceControlSchema = z.object({
  params: z.object({
    deviceId: z.string().min(1, 'Device ID is required'),
  }),
  body: z.object({
    lt: z.record(z.string(), z.enum(['b', 't'])).optional(),
  }),
});

