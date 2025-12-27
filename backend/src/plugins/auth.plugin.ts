import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';

export async function authPlugin(fastify: FastifyInstance) {
  // Add authenticate decorator
  fastify.decorate('authenticate', async function (request: FastifyRequest, reply: FastifyReply) {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.code(401).send({ error: 'Unauthorized' });
    }
  });

  // Add user to request after JWT verification
  fastify.addHook('onRequest', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const decoded = await request.jwtVerify();
      (request as any).user = decoded;
    } catch (err) {
      // JWT verification failed, but continue (for public routes)
    }
  });
}

