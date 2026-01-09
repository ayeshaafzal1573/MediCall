/**
 * Get current shift based on system time
 * Shift timings:
 * - MORNING: 08:30 - 14:30
 * - EVENING: 14:30 - 20:30
 * - NIGHT: 20:30 - 08:30
 */
export function getCurrentShift(): "MORNING" | "EVENING" | "NIGHT" {
  const now = new Date();
  const hour = now.getHours();
  const minute = now.getMinutes();
  const currentMinutes = hour * 60 + minute;

  const morningStart = 8 * 60 + 30; // 08:30
  const eveningStart = 14 * 60 + 30; // 14:30
  const nightStart = 20 * 60 + 30; // 20:30

  if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
    return "MORNING";
  } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
    return "EVENING";
  } else {
    return "NIGHT";
  }
}
