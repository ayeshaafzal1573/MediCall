import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';

export class LEDIndicatorController {
  /**
   * Get all LED indicator configurations
   */
  static async getAll(request: FastifyRequest, reply: FastifyReply) {
    try {
      const configs = await prisma.lEDIndicatorConfig.findMany({
        orderBy: [
          { isActive: 'desc' },
          { createdAt: 'desc' },
        ],
      });

      return { configs };
    } catch (error) {
      console.error('Error fetching LED indicator configs:', error);
      reply.code(500).send({ error: 'Failed to fetch LED indicator configurations' });
    }
  }

  /**
   * Get active LED indicator configuration
   */
  static async getActive(request: FastifyRequest, reply: FastifyReply) {
    try {
      const config = await prisma.lEDIndicatorConfig.findFirst({
        where: { isActive: true },
      });

      if (!config) {
        // Return default if none is active
        return {
          config: {
            id: null,
            name: 'Default',
            greenThreshold: 5,
            orangeThreshold: 10,
            description: 'Default configuration',
            isActive: true,
          },
        };
      }

      return { config };
    } catch (error) {
      console.error('Error fetching active LED indicator config:', error);
      reply.code(500).send({ error: 'Failed to fetch active LED indicator configuration' });
    }
  }

  /**
   * Get LED indicator configuration by ID
   */
  static async getById(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };
      const config = await prisma.lEDIndicatorConfig.findUnique({
        where: { id },
      });

      if (!config) {
        reply.code(404).send({ error: 'LED indicator configuration not found' });
        return;
      }

      return { config };
    } catch (error) {
      console.error('Error fetching LED indicator config:', error);
      reply.code(500).send({ error: 'Failed to fetch LED indicator configuration' });
    }
  }

  /**
   * Create new LED indicator configuration
   */
  static async create(request: FastifyRequest, reply: FastifyReply) {
    try {
      const user = (request as any).user;
      const body = request.body as {
        name: string;
        greenThreshold: number;
        orangeThreshold: number;
        description?: string;
        isActive?: boolean;
      };

      // Validate thresholds
      if (body.greenThreshold < 0 || body.orangeThreshold <= body.greenThreshold) {
        reply.code(400).send({
          error: 'Invalid thresholds: greenThreshold must be >= 0 and orangeThreshold must be > greenThreshold',
        });
        return;
      }

      // If setting as active, deactivate all others
      if (body.isActive) {
        await prisma.lEDIndicatorConfig.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });
      }

      const config = await prisma.lEDIndicatorConfig.create({
        data: {
          name: body.name,
          greenThreshold: body.greenThreshold,
          orangeThreshold: body.orangeThreshold,
          description: body.description || null,
          isActive: body.isActive ?? false,
          updatedBy: user?.id || null,
        },
      });

      return { config };
    } catch (error: any) {
      console.error('Error creating LED indicator config:', error);
      if (error.code === 'P2002') {
        reply.code(409).send({ error: 'Configuration name already exists' });
        return;
      }
      reply.code(500).send({ error: 'Failed to create LED indicator configuration' });
    }
  }

  /**
   * Update LED indicator configuration
   */
  static async update(request: FastifyRequest, reply: FastifyReply) {
    try {
      const user = (request as any).user;
      const { id } = request.params as { id: string };
      const body = request.body as {
        name?: string;
        greenThreshold?: number;
        orangeThreshold?: number;
        description?: string;
        isActive?: boolean;
      };

      const existing = await prisma.lEDIndicatorConfig.findUnique({
        where: { id },
      });

      if (!existing) {
        reply.code(404).send({ error: 'LED indicator configuration not found' });
        return;
      }

      // Validate thresholds if provided
      const greenThreshold = body.greenThreshold ?? existing.greenThreshold;
      const orangeThreshold = body.orangeThreshold ?? existing.orangeThreshold;
      if (greenThreshold < 0 || orangeThreshold <= greenThreshold) {
        reply.code(400).send({
          error: 'Invalid thresholds: greenThreshold must be >= 0 and orangeThreshold must be > greenThreshold',
        });
        return;
      }

      // If setting as active, deactivate all others
      if (body.isActive && !existing.isActive) {
        await prisma.lEDIndicatorConfig.updateMany({
          where: { isActive: true },
          data: { isActive: false },
        });
      }

      const config = await prisma.lEDIndicatorConfig.update({
        where: { id },
        data: {
          ...(body.name && { name: body.name }),
          ...(body.greenThreshold !== undefined && { greenThreshold: body.greenThreshold }),
          ...(body.orangeThreshold !== undefined && { orangeThreshold: body.orangeThreshold }),
          ...(body.description !== undefined && { description: body.description }),
          ...(body.isActive !== undefined && { isActive: body.isActive }),
          updatedBy: user?.id || existing.updatedBy,
        },
      });

      return { config };
    } catch (error: any) {
      console.error('Error updating LED indicator config:', error);
      if (error.code === 'P2002') {
        reply.code(409).send({ error: 'Configuration name already exists' });
        return;
      }
      reply.code(500).send({ error: 'Failed to update LED indicator configuration' });
    }
  }

  /**
   * Delete LED indicator configuration
   */
  static async delete(request: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = request.params as { id: string };

      const existing = await prisma.lEDIndicatorConfig.findUnique({
        where: { id },
      });

      if (!existing) {
        reply.code(404).send({ error: 'LED indicator configuration not found' });
        return;
      }

      // Prevent deleting the only active config
      if (existing.isActive) {
        const activeCount = await prisma.lEDIndicatorConfig.count({
          where: { isActive: true },
        });
        if (activeCount === 1) {
          reply.code(400).send({ error: 'Cannot delete the only active configuration' });
          return;
        }
      }

      await prisma.lEDIndicatorConfig.delete({
        where: { id },
      });

      return { message: 'LED indicator configuration deleted successfully' };
    } catch (error) {
      console.error('Error deleting LED indicator config:', error);
      reply.code(500).send({ error: 'Failed to delete LED indicator configuration' });
    }
  }
}
