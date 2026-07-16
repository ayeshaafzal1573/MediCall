/**
 * Single source of truth for normalizing a firmware-supplied deviceId
 * string before it's used in ANY Device lookup or create.
 *
 * Why this exists: firmware/admin-entered deviceId strings can differ in
 * case or trailing whitespace ("6I1Q7BYK" vs "6i1q7byk "). Without a
 * shared normalization rule, different code paths (MQTT ingestion, HTTP
 * fallback sync, admin panel CRUD) end up creating separate Device rows
 * for what is physically the same device — which then causes duplicate
 * CallEvent rows once each Device's ports start receiving CALL/RESET
 * events independently.
 *
 * Every place in the codebase that does `where: { deviceId }` or
 * `prisma.device.create({ data: { deviceId } })` must run the raw
 * value through this function first.
 */
export function normalizeDeviceId(rawDeviceId: string): string {
    return rawDeviceId.trim().toUpperCase();
}