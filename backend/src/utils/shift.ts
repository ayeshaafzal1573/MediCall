import { prisma } from "../server";

/**
 * Default shift timings (fallback if database config is not available)
 */
const DEFAULT_SHIFT_TIMINGS = {
  morningStart: "08:30",
  morningEnd: "14:30",
  eveningStart: "14:30",
  eveningEnd: "20:30",
  nightStart: "20:30",
  nightEnd: "08:30",
};

/**
 * Convert time string (HH:mm) to minutes since midnight
 */
function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

/**
 * Get shift timings from database (with fallback to defaults)
 */
export async function getShiftTimingsFromDB(): Promise<{
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  nightStart: string;
  nightEnd: string;
}> {
  try {
    const shiftConfigs = await prisma.systemConfig.findMany({
      where: {
        category: "SHIFT",
      },
    });

    const timings: Record<string, string> = {};
    shiftConfigs.forEach((config) => {
      timings[config.key] = config.value;
    });

    return {
      morningStart:
        timings["SHIFT_MORNING_START"] || DEFAULT_SHIFT_TIMINGS.morningStart,
      morningEnd:
        timings["SHIFT_MORNING_END"] || DEFAULT_SHIFT_TIMINGS.morningEnd,
      eveningStart:
        timings["SHIFT_EVENING_START"] || DEFAULT_SHIFT_TIMINGS.eveningStart,
      eveningEnd:
        timings["SHIFT_EVENING_END"] || DEFAULT_SHIFT_TIMINGS.eveningEnd,
      nightStart:
        timings["SHIFT_NIGHT_START"] || DEFAULT_SHIFT_TIMINGS.nightStart,
      nightEnd: timings["SHIFT_NIGHT_END"] || DEFAULT_SHIFT_TIMINGS.nightEnd,
    };
  } catch (error) {
    console.error(
      "Error fetching shift timings from database, using defaults:",
      error,
    );
    return DEFAULT_SHIFT_TIMINGS;
  }
}

/**
 * Get current shift based on system time and database configuration
 * Async version - reads shift timings from database
 */
export async function getCurrentShiftAsync(): Promise<
  "MORNING" | "EVENING" | "NIGHT"
> {
  const timings = await getShiftTimingsFromDB();

  const now = new Date();
  const hour = now.getHours();
  const minute = now.getMinutes();
  const currentMinutes = hour * 60 + minute;

  const morningStart = timeToMinutes(timings.morningStart);
  const eveningStart = timeToMinutes(timings.eveningStart);
  const nightStart = timeToMinutes(timings.nightStart);

  if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
    return "MORNING";
  } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
    return "EVENING";
  } else {
    return "NIGHT";
  }
}

/**
 * Get current shift based on system time (uses default/hardcoded values)
 * Sync version - for backwards compatibility when database access is not needed
 * Shift timings (default):
 * - MORNING: 08:30 - 14:30
 * - EVENING: 14:30 - 20:30
 * - NIGHT: 20:30 - 08:30
 */
export function getCurrentShift(): "MORNING" | "EVENING" | "NIGHT" {
  const now = new Date();
  const hour = now.getHours();
  const minute = now.getMinutes();
  const currentMinutes = hour * 60 + minute;

  const morningStart = timeToMinutes(DEFAULT_SHIFT_TIMINGS.morningStart);
  const eveningStart = timeToMinutes(DEFAULT_SHIFT_TIMINGS.eveningStart);
  const nightStart = timeToMinutes(DEFAULT_SHIFT_TIMINGS.nightStart);

  if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
    return "MORNING";
  } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
    return "EVENING";
  } else {
    return "NIGHT";
  }
}

/**
 * Get shift for a given timestamp based on database configuration
 * Useful for determining shift of historical events
 */
export async function getShiftForTimestamp(
  timestamp: Date,
): Promise<"MORNING" | "EVENING" | "NIGHT"> {
  const timings = await getShiftTimingsFromDB();

  const hour = timestamp.getHours();
  const minute = timestamp.getMinutes();
  const currentMinutes = hour * 60 + minute;

  const morningStart = timeToMinutes(timings.morningStart);
  const eveningStart = timeToMinutes(timings.eveningStart);
  const nightStart = timeToMinutes(timings.nightStart);

  if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
    return "MORNING";
  } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
    return "EVENING";
  } else {
    return "NIGHT";
  }
}

/**
 * Get shift boundaries for a given date
 * Returns { start: Date, end: Date } for the specified shift on the given date
 */
export async function getShiftBoundaries(
  date: Date,
  shift: "MORNING" | "EVENING" | "NIGHT",
): Promise<{ start: Date; end: Date }> {
  const timings = await getShiftTimingsFromDB();

  const dateStr = date.toISOString().split("T")[0]; // YYYY-MM-DD

  let startTime: string;
  let endTime: string;
  let endDateOffset = 0;

  switch (shift) {
    case "MORNING":
      startTime = timings.morningStart;
      endTime = timings.morningEnd;
      break;
    case "EVENING":
      startTime = timings.eveningStart;
      endTime = timings.eveningEnd;
      break;
    case "NIGHT":
      startTime = timings.nightStart;
      endTime = timings.nightEnd;
      // Night shift crosses midnight
      endDateOffset = 1;
      break;
  }

  const start = new Date(`${dateStr}T${startTime}:00`);

  const endDateStr = new Date(date);
  endDateStr.setDate(endDateStr.getDate() + endDateOffset);
  const end = new Date(
    `${endDateStr.toISOString().split("T")[0]}T${endTime}:00`,
  );

  return { start, end };
}
/**
 * Get the "shift date" for a timestamp — i.e. the calendar date the shift STARTED.
 * For night-shift events that fall after midnight (e.g. 1 AM) but belong to the
 * previous day's night shift, we return the previous day's date.
 *
 * Logic:
 *   - If the event is a NIGHT shift event AND its time is before nightEnd (i.e. it is
 *     the "early morning" portion crossing midnight), subtract one day.
 *   - Otherwise return the event's calendar date as-is.
 */
export async function getShiftDate(timestamp: Date): Promise<string> {
  const timings = await getShiftTimingsFromDB();
  const nightEnd = timeToMinutes(timings.nightEnd);
  const nightStart = timeToMinutes(timings.nightStart);

  const hour = timestamp.getHours();
  const minute = timestamp.getMinutes();
  const currentMinutes = hour * 60 + minute;

  // Night shift crosses midnight: nightStart > nightEnd (e.g. 20:30 start, 08:30 end)
  const nightCrossesMidnight = nightStart > nightEnd;

  // If night crosses midnight and we're in the early-morning portion (0:00 to nightEnd)
  // then this event belongs to the PREVIOUS day's night shift
  if (nightCrossesMidnight && currentMinutes < nightEnd) {
    const prevDay = new Date(timestamp);
    prevDay.setDate(prevDay.getDate() - 1);
    return prevDay.toISOString().split("T")[0];
  }

  return timestamp.toISOString().split("T")[0];
}

/**
 * Get the applicable shifts for an SNI user based on their login time.
 * If a user logged in during morning shift and is still working in evening,
 * they should see records from both morning AND evening shifts.
 *
 * Returns an array of shifts the user should see (e.g., ["MORNING", "EVENING"]).
 */
export async function getApplicableShiftsForUser(userId: string): Promise<string[]> {
  const timings = await getShiftTimingsFromDB();
  const currentShift = await getCurrentShiftAsync();

  // Find the user's most recent login log
  const lastLogin = await prisma.userLoginLog.findFirst({
    where: { userId },
    orderBy: { loginAt: "desc" },
  });

  // If no login log, fall back to current shift only
  if (!lastLogin) {
    return [currentShift];
  }

  const loginTime = lastLogin.loginAt;
  const loginMinutes = loginTime.getHours() * 60 + loginTime.getMinutes();

  const morningStart = timeToMinutes(timings.morningStart);
  const eveningStart = timeToMinutes(timings.eveningStart);
  const nightStart = timeToMinutes(timings.nightStart);

  // Determine which shift the user logged in during
  let loginShift: "MORNING" | "EVENING" | "NIGHT";
  if (loginMinutes >= morningStart && loginMinutes < eveningStart) {
    loginShift = "MORNING";
  } else if (loginMinutes >= eveningStart && loginMinutes < nightStart) {
    loginShift = "EVENING";
  } else {
    loginShift = "NIGHT";
  }

  // Build the list of applicable shifts from login shift to current shift
  const shiftOrder: ("MORNING" | "EVENING" | "NIGHT")[] = ["MORNING", "EVENING", "NIGHT"];
  const loginIndex = shiftOrder.indexOf(loginShift);
  const currentIndex = shiftOrder.indexOf(currentShift);

  // If login shift == current shift, just return current
  if (loginIndex === currentIndex) {
    return [currentShift];
  }

  // Build range from login to current (handles wrap-around for night shift)
  const applicableShifts: string[] = [];
  if (loginIndex <= currentIndex) {
    // Same day progression (e.g., MORNING → EVENING)
    for (let i = loginIndex; i <= currentIndex; i++) {
      applicableShifts.push(shiftOrder[i]);
    }
  } else {
    // Cross-day (e.g., logged in NIGHT, now MORNING next day)
    for (let i = loginIndex; i < shiftOrder.length; i++) {
      applicableShifts.push(shiftOrder[i]);
    }
    for (let i = 0; i <= currentIndex; i++) {
      applicableShifts.push(shiftOrder[i]);
    }
  }

  return applicableShifts;
}
