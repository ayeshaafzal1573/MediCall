
import { z } from 'zod';

export const eventListSchema = z.object({
  query: z.object({
    status: z.string().optional(),
    stationId: z.string().optional(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    roomId: z.string().optional(),
    portId: z.string().optional(),
    shift: z.string().optional(),
    loggedByUserId: z.string().optional(),
    responseTimeFilter: z.string().optional(),
  }),
});

export const eventAssignSchema = z.object({
  params: z.object({
    eventId: z.string().uuid('Invalid event ID'),
  }),
  body: z.object({
    nurseName: z.string().min(1, 'Nurse name is required'),
  }),
});

export const eventResetSchema = z.object({
  params: z.object({
    eventId: z.string().uuid('Invalid event ID'),
  }),
  body: z.object({
    nurseName: z.string().min(1, 'Nurse name is required'),
  }),
});

export const eventLogSchema = z.object({
  params: z.object({
    eventId: z.string().uuid('Invalid event ID'),
  }),
  body: z.object({
    loggedBy: z.string().min(1, 'Logged by name is required'),
  }),
});

export const eventUpdateRemarksSchema = z.object({
  params: z.object({
    eventId: z.string().uuid('Invalid event ID'),
  }),
  body: z.object({
    remarks: z.string().min(1, 'Remarks cannot be empty'),
  }),
});