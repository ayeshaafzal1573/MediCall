import { useState, useEffect, useCallback } from "react";
import { apiService } from "../services/api";
import { Shift } from "../types";

interface ShiftTimings {
  morningStart: string;
  morningEnd: string;
  eveningStart: string;
  eveningEnd: string;
  nightStart: string;
  nightEnd: string;
}

const DEFAULT_TIMINGS: ShiftTimings = {
  morningStart: "08:30",
  morningEnd: "14:30",
  eveningStart: "14:30",
  eveningEnd: "20:30",
  nightStart: "20:30",
  nightEnd: "08:30",
};

export const useShiftTimings = () => {
  const [timings, setTimings] = useState<ShiftTimings>(DEFAULT_TIMINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchTimings = async () => {
      try {
        const response = await apiService.getShiftTimings();
        if (response.timings) {
          setTimings(response.timings);
        }
      } catch (error) {
        console.error("Failed to fetch shift timings:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchTimings();
  }, []);

  const parseTimeToMinutes = (timeStr: string): number => {
    if (!timeStr) return 0;
    const [hours, minutes] = timeStr.split(":").map(Number);
    return hours * 60 + minutes;
  };

  const isTimeInShift = useCallback(
    (currentMinutes: number, startStr: string, endStr: string): boolean => {
      const start = parseTimeToMinutes(startStr);
      const end = parseTimeToMinutes(endStr);

      if (start < end) {
        // Standard shift (e.g. 08:30 - 14:30)
        return currentMinutes >= start && currentMinutes < end;
      } else {
        // Overnight shift (e.g. 20:30 - 08:30)
        // Including start minute, excluding end minute (standard for intervals)
        // But for overnight, it's >= start OR < end
        return currentMinutes >= start || currentMinutes < end;
      }
    },
    [],
  );

  const getCurrentShift = useCallback((): Shift => {
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();

    // Check Morning
    if (
      isTimeInShift(currentMinutes, timings.morningStart, timings.morningEnd)
    ) {
      return Shift.MORNING;
    }
    // Check Evening
    if (
      isTimeInShift(currentMinutes, timings.eveningStart, timings.eveningEnd)
    ) {
      return Shift.EVENING;
    }
    // Check Night
    if (isTimeInShift(currentMinutes, timings.nightStart, timings.nightEnd)) {
      return Shift.NIGHT;
    }

    // Default fallback (e.g. if gaps exist, or exact match on end time edge case)
    // For safety, defaulting to MORNING or whatever makes sense.
    // Given usage, we usually fall into one.
    return Shift.MORNING;
  }, [timings, isTimeInShift]);

  const formatTime = (time24: string): string => {
    if (!time24) return "";
    const [hours, minutes] = time24.split(":").map(Number);
    const suffix = hours >= 12 ? "PM" : "AM";
    const hours12 = hours % 12 || 12;
    return `${String(hours12).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
  };

  const getShiftTimingDisplay = useCallback(
    (shift: Shift | string): string => {
      // Handle string inputs just in case
      const s = shift as Shift;

      switch (s) {
        case Shift.MORNING:
        case "MORNING" as any:
          return `${formatTime(timings.morningStart)} - ${formatTime(timings.morningEnd)}`;
        case Shift.EVENING:
        case "EVENING" as any:
          return `${formatTime(timings.eveningStart)} - ${formatTime(timings.eveningEnd)}`;
        case Shift.NIGHT:
        case "NIGHT" as any:
          return `${formatTime(timings.nightStart)} - ${formatTime(timings.nightEnd)}`;
        default:
          return "";
      }
    },
    [timings],
  );

  return {
    timings,
    loading,
    getCurrentShift,
    getShiftTimingDisplay,
  };
};
