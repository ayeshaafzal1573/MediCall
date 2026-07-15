import { z } from 'zod';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format');

const arrayOrString = z.union([z.string(), z.array(z.string())]);

export const overviewSchema = z.object({
  query: z.object({
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    roomId: arrayOrString.optional(),
    stationId: arrayOrString.optional(),
    responseTimeFilter: z.enum(['all', 'less3', '3to5', '5to10', 'more10']).optional(),
  }),
});

export const callFrequencySchema = z.object({
  query: z.object({
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    roomId: arrayOrString.optional(),
    stationId: arrayOrString.optional(),
    shiftInchargeId: z.string().optional(),
    loggedByUserId: z.string().optional(),
  }),
});

export const responseTimeSchema = z.object({
  query: z.object({
    startDate: dateSchema.optional(),
    endDate: dateSchema.optional(),
    roomId: arrayOrString.optional(),
    stationId: arrayOrString.optional(),
    responseTimeFilter: z.enum(['all', 'less3', '3to5', '5to10', 'more10']).optional(),
    shiftInchargeId: z.string().optional(),
    loggedByUserId: z.string().optional(),
  }),
});


