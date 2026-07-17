
import { z } from 'zod';

export const eventListSchema = z.object({
  query: z.object({
    eventType: z.string().optional(),
    status: z.string().optional(),
    stationId: z.string().optional(),
    startDate: z.string().optional(),
    endDate: z.string().optional(),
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

export const eventBulkUpdateRemarksSchema = z.object({
  body: z.object({
    items: z
      .array(
        z.object({
          eventId: z.string().uuid('Invalid event ID'),
          remark: z.string().min(1, 'Remark cannot be empty'),
        }),
      )
      .min(1, 'At least one item is required')
      .max(100, 'Cannot update more than 100 events at once'),
  }),
});