import { createHash } from "crypto";

export function generateEventHash(
  portId: string,
  timestamp: Date,
  eventType: string
): string {
  return createHash("sha256")
    .update(`${portId}:${timestamp.getTime()}:${eventType}`)
    .digest("hex");
}
