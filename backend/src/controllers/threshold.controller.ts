import { FastifyRequest, FastifyReply } from "fastify";
import { prisma } from "../server";
import { invalidateThresholdCache } from "../utils/config";

const CONFIG_KEY = "RESPONSE_TIME_OUTLIER_THRESHOLD";

export class ThresholdController {
  static async get(request: FastifyRequest, reply: FastifyReply) {
    const config = await prisma.systemConfig.findUnique({
      where: { key: CONFIG_KEY },
    });

    return {
      key: CONFIG_KEY,
      value: config?.value || "600",
      category: config?.category || "GENERAL",
      description: config?.description || "Response time outlier threshold in seconds",
    };
  }

  static async update(request: FastifyRequest, reply: FastifyReply) {
    const { value } = request.body as { value: string };

    const parsed = parseInt(value, 10);
    if (isNaN(parsed) || parsed < 0) {
      return reply.code(400).send({ error: "Value must be a non-negative number" });
    }

    const config = await prisma.systemConfig.upsert({
      where: { key: CONFIG_KEY },
      update: { value: parsed.toString() },
      create: {
        key: CONFIG_KEY,
        value: parsed.toString(),
        category: "GENERAL",
        description: "Response time outlier threshold in seconds. Calls exceeding this value are excluded from aggregate stats.",
      },
    });

    invalidateThresholdCache();

    return config;
  }
}
