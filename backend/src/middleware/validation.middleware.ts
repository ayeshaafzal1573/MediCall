import { FastifyRequest, FastifyReply } from 'fastify';
import { ZodSchema, ZodError } from 'zod';

/**
 * Validation middleware using Zod
 * Validates request and attaches validated data to request object
 */
export function validate(schema: ZodSchema) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const validated = await schema.parseAsync({
        body: request.body,
        query: request.query,
        params: request.params,
        headers: request.headers,
      });

      // Attach validated data to request
      (request as any).validated = validated;
      
      // Overwrite original data with validated data
      if (validated.body) {
        request.body = validated.body;
      }
      if (validated.query) {
        request.query = validated.query;
      }
      if (validated.params) {
        request.params = validated.params;
      }
    } catch (error) {
      if (error instanceof ZodError) {
        return reply.code(400).send({
          error: 'Validation error',
          details: error.errors.map((err) => ({
            path: err.path.join('.'),
            message: err.message,
          })),
        });
      }
      return reply.code(500).send({ error: 'Internal server error' });
    }
  };
}

