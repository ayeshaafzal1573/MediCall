import { z } from 'zod';

export const brokerStatusSchema = z.object({
  query: z.object({}),
});

export const brokerSwitchSchema = z.object({
  params: z.object({
    brokerType: z.enum(['local', 'cloud'], {
      errorMap: () => ({ message: 'Broker type must be local or cloud' }),
    }),
  }),
});

