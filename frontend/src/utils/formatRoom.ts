// Utility to format room names consistently across the app
// Desired format: B-{roomNumber}-{bedNumber}
// Example: "B-252-1"

/**
 * Formats a raw room identifier into the standardized format.
 *
 * The function expects the raw identifier to contain a room number and optionally a bed number.
 * It will prepend "B-" and join the parts with hyphens.
 * If the input already matches the desired pattern, it is returned unchanged.
 *
 * @param raw - The raw room string (e.g., "252-1", "252", "B-252-1").
 * @returns Formatted room string.
 */
export function formatRoom(raw: string): string {
  // Trim whitespace and ensure we are working with a string
  const trimmed = raw.trim();

  // If already formatted (starts with 'B-') return as is
  if (/^B-\d+-\d+$/.test(trimmed) || /^B-\d+$/.test(trimmed)) {
    return trimmed;
  }

  // Split on hyphen or space to separate room and bed parts
  const parts = trimmed.split(/[\-\s]+/);
  if (parts.length === 0) return trimmed;

  // The first part is the room number, remaining parts are considered bed identifiers
  const roomNumber = parts[0];
  const bedPart = parts.slice(1).join('-');

  // Construct formatted string
  const formatted = bedPart ? `B-${roomNumber}-${bedPart}` : `B-${roomNumber}`;
  return formatted;
}
