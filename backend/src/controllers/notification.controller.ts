import { FastifyRequest, FastifyReply } from 'fastify';
import { prisma } from '../server';
import { pipeline } from 'stream';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';

const pump = promisify(pipeline);

export class NotificationController {
  /**
   * Get notification configuration
   */
  static async getConfig(request: FastifyRequest, reply: FastifyReply) {
    try {
      let config = await prisma.notificationConfig.findFirst({
        where: { isActive: true },
        orderBy: { updatedAt: 'desc' }
      });

      if (!config) {
        // Create default config if not exists
        config = await prisma.notificationConfig.create({
          data: {
            name: 'Default',
            defaultTunePath: '/audio/doorbell.mp3',
            customTunePath: '',
            useCustomTune: false,
            playDuration: 10,
            playMode: 'LOOP',
            isActive: true
          }
        });
      }

      return config;
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to fetch notification config' });
    }
  }

  /**
   * Update notification configuration
   */
  static async updateConfig(request: FastifyRequest, reply: FastifyReply) {
    try {
      const data = request.body as any;
      const { id } = request.params as { id: string };

      const updatedConfig = await prisma.notificationConfig.update({
        where: { id },
        data: {
          useCustomTune: data.useCustomTune,
          customTunePath: data.customTunePath,
          playDuration: Math.max(5, data.playDuration || 10), // Minimum 5 seconds
          playMode: data.playMode || 'LOOP',
          updatedAt: new Date()
        }
      });

      return {
        success: true,
        message: 'Notification settings updated successfully',
        config: updatedConfig
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to update notification config' });
    }
  }

  /**
   * Upload audio file
   */
  static async uploadAudio(request: FastifyRequest, reply: FastifyReply) {
    try {
      const data = await (request as any).file();
      if (!data) {
        return reply.code(400).send({ error: 'No file uploaded' });
      }

      const uploadDir = path.join(__dirname, '../../public/uploads/audio');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }

      // Generate safe filename
      const timestamp = Date.now();
      const ext = path.extname(data.filename) || '.mp3';
      const filename = `tune_${timestamp}${ext}`;
      const savePath = path.join(uploadDir, filename);

      await pump(data.file, fs.createWriteStream(savePath));

      return {
        success: true,
        path: `/public/uploads/audio/${filename}`
      };
    } catch (error: any) {
      return reply.code(500).send({ error: error.message || 'Failed to upload audio' });
    }
  }
}
