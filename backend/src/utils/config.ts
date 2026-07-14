import { prisma } from "../server";

const CACHE_KEY = "RESPONSE_TIME_OUTLIER_THRESHOLD";
const DEFAULT_THRESHOLD = 600;

let cachedThreshold: number | null = null;
let lastFetch = 0;
const CACHE_TTL_MS = 60_000;

export async function getOutlierThreshold(): Promise<number> {
  const now = Date.now();
  if (cachedThreshold !== null && now - lastFetch < CACHE_TTL_MS) {
    return cachedThreshold;
  }

  try {
    const config = await prisma.systemConfig.findUnique({
      where: { key: CACHE_KEY },
    });

    const value = config ? parseInt(config.value, 10) : DEFAULT_THRESHOLD;
    cachedThreshold = isNaN(value) ? DEFAULT_THRESHOLD : value;
    lastFetch = now;
    return cachedThreshold;
  } catch {
    return DEFAULT_THRESHOLD;
  }
}

export function invalidateThresholdCache(): void {
  cachedThreshold = null;
  lastFetch = 0;
}

// Response Time Threshold (used for avg response time exclusion - default 300s = 5min)
const RT_CACHE_KEY = "RESPONSE_TIME_THRESHOLD";
const RT_DEFAULT = 300;
let cachedRTThreshold: number | null = null;
let lastRTFetch = 0;

export async function getResponseTimeThreshold(): Promise<number> {
  const now = Date.now();
  if (cachedRTThreshold !== null && now - lastRTFetch < CACHE_TTL_MS) {
    return cachedRTThreshold;
  }

  try {
    const config = await prisma.systemConfig.findUnique({
      where: { key: RT_CACHE_KEY },
    });

    const value = config ? parseInt(config.value, 10) : RT_DEFAULT;
    cachedRTThreshold = isNaN(value) ? RT_DEFAULT : value;
    lastRTFetch = now;
    return cachedRTThreshold;
  } catch {
    return RT_DEFAULT;
  }
}
