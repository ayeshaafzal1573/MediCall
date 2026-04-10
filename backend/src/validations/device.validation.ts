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

export const deviceUpdateSchema = z.object({
  params: z.object({
    deviceId: z.string().min(1, 'Device ID is required'),
  }),
  body: z.object({
    roomId: z.string().uuid().nullable().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED']).optional(),
    displayName: z.string().optional(),
    connectionStatus: z.enum(['ONLINE', 'OFFLINE', 'AP_MODE', 'CONNECTING']).optional(),
  }),
});

export const deviceControlSchema = z.object({
  params: z.object({
    deviceId: z.string().min(1, 'Device ID is required'),
  }),
  body: z.object({
    // Location Type: Set bed/toilet types for units
    lt: z.record(z.string(), z.enum(['b', 't'])).optional(),
    // Remote Reset Bed: Reset specific unit (1-6)
    rb: z.number().int().min(1).max(6).optional(),
    // Test Mode: Enable (1) or disable (0) test mode
    tst: z.number().int().min(0).max(1).optional(),
    // Restart: Restart device (1)
    rst: z.number().int().min(0).max(1).optional(),
    // Update Local IP: New local broker IP address
    ip: z.string().ip().optional(),
  }),
});

