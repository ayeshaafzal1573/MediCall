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

export const brokerConfigSchema = z.object({
  body: z.object({
    nodeEnv: z.string().optional().nullable(),
    host: z.string().optional().nullable(),
    port: z.number().int().optional().nullable(),
    logLevel: z.string().optional().nullable(),
    databaseUrl: z.string().optional().nullable(),
    jwtSecret: z.string().optional().nullable(),
    localBrokerUrl: z.string().optional(),
    localBrokerPort: z.number().int().optional(),
    cloudBrokerUrl: z.string().optional().nullable(),
    cloudBrokerPort: z.number().int().optional().nullable(),
    mqttTopicPrefix: z.string().optional().nullable(),
    frontendApiUrl: z.string().url().optional().nullable().or(z.string().length(0)),
    frontendWsUrl: z.string().optional().nullable().or(z.string().length(0)),
  }),
});
