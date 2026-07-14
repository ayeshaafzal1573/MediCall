import * as XLSX from "xlsx";
import type { CallEvent } from "../types";

/**
 * Export Overview Dashboard calls to Excel
 * Only exports what is displayed in the UI - no UUIDs or hidden data
 * Includes all columns: Location, Room, Type, Station, Shift Incharge, Time Logged, Status, Response Time
 */
export const exportOverviewToExcel = (
  calls: CallEvent[],
  filterLabel: string
): void => {
  const dataToExport = calls.map((call) => {
    // Format room type properly (handle both object and string)
    const roomType =
      typeof (call.room?.roomType as any) === "object"
        ? (call.room?.roomType as any)?.name ||
          (call.room?.roomType as any)?.code ||
          ""
        : call.room?.roomType || "";

    // Get shift incharge name
    const shiftInchargeName =
      (call as any).loggedByUser?.name || (call as any).assignedNurseName || "";

    return {
      Location: call.port?.portId || call.portId || "",
      Room: call.room?.roomNumber || "",
      Type: roomType,
      Station: call.station?.name || "",
      "Shift Incharge": shiftInchargeName,
      "Time Logged": new Date(call.timestamp).toLocaleString("en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      Status:
        call.status === "PENDING"
          ? "In Progress"
          : call.status === "IN_PROGRESS"
          ? "In Progress"
          : "Resolved",
      "Response Time":
        call.responseTimeSeconds !== null &&
        call.responseTimeSeconds !== undefined
          ? `${Math.floor(call.responseTimeSeconds / 60)}m ${
              call.responseTimeSeconds % 60
            }s`
          : "-",
    };
  });

  const worksheet = XLSX.utils.json_to_sheet(dataToExport);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Calls");
  XLSX.writeFile(
    workbook,
    `Overview_${filterLabel.replace(/\s+/g, "_")}_${
      new Date().toISOString().split("T")[0]
    }.xlsx`
  );
};

/**
 * Export Response Time Dashboard data to Excel
 * Only exports what is displayed in the UI
 */
export const exportResponseTimeToExcel = (data: {
  avgResponseTime: number;
  responseTimeByShift: Record<string, number>;
  trends: Array<{
    date: string;
    morning: number;
    evening: number;
    night: number;
    total: number;
  }>;
}): void => {
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  // Summary sheet
  const summaryData = [
    {
      Shift: "All Shifts",
      "Average Response Time": formatTime(data.avgResponseTime),
    },
    {
      Shift: "Morning",
      "Average Response Time": formatTime(
        data.responseTimeByShift.MORNING || 0
      ),
    },
    {
      Shift: "Evening",
      "Average Response Time": formatTime(
        data.responseTimeByShift.EVENING || 0
      ),
    },
    {
      Shift: "Night",
      "Average Response Time": formatTime(data.responseTimeByShift.NIGHT || 0),
    },
  ];

  // Trends sheet
  const trendsData = data.trends.map((trend) => ({
    Date: trend.date,
    Morning: formatTime(trend.morning),
    Evening: formatTime(trend.evening),
    Night: formatTime(trend.night),
    Total: formatTime(trend.total),
  }));

  const workbook = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

  if (trendsData.length > 0) {
    const trendsSheet = XLSX.utils.json_to_sheet(trendsData);
    XLSX.utils.book_append_sheet(workbook, trendsSheet, "Daily Trends");
  }

  XLSX.writeFile(
    workbook,
    `Response_Time_Analysis_${new Date().toISOString().split("T")[0]}.xlsx`
  );
};

/**
 * Export Calls Frequency Dashboard data to Excel
 * Only exports what is displayed in the UI
 */
export const exportCallsFrequencyToExcel = (data: {
  totalCalls: number;
  callsByShift: Record<string, number>;
  trends: Array<{
    date: string;
    morning: number;
    evening: number;
    night: number;
  }>;
}): void => {
  // Summary sheet
  const summaryData = [
    { Shift: "All Shifts", "Total Calls": data.totalCalls },
    { Shift: "Morning", "Total Calls": data.callsByShift.MORNING || 0 },
    { Shift: "Evening", "Total Calls": data.callsByShift.EVENING || 0 },
    { Shift: "Night", "Total Calls": data.callsByShift.NIGHT || 0 },
  ];

  // Trends sheet
  const trendsData = data.trends.map((trend) => {
    const total = trend.morning + trend.evening + trend.night;
    return {
      Date: trend.date,
      Morning: trend.morning,
      Evening: trend.evening,
      Night: trend.night,
      Total: total,
      "Morning %": total > 0 ? Math.round((trend.morning / total) * 100) : 0,
      "Evening %": total > 0 ? Math.round((trend.evening / total) * 100) : 0,
      "Night %": total > 0 ? Math.round((trend.night / total) * 100) : 0,
    };
  });

  const workbook = XLSX.utils.book_new();

  const summarySheet = XLSX.utils.json_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, "Summary");

  if (trendsData.length > 0) {
    const trendsSheet = XLSX.utils.json_to_sheet(trendsData);
    XLSX.utils.book_append_sheet(workbook, trendsSheet, "Daily Trends");
  }

  XLSX.writeFile(
    workbook,
    `Calls_Frequency_Analysis_${new Date().toISOString().split("T")[0]}.xlsx`
  );
};

/**
 * Generic export function for admin dashboards
 * Exports only the displayed columns based on provided headers and data
 */
export const exportToExcel = (
  data: any[],
  headers: { key: string; label: string }[],
  fileName: string,
  sheetName: string = "Data"
): void => {
  const dataToExport = data.map((item) => {
    const row: Record<string, any> = {};
    headers.forEach(({ key, label }) => {
      // Handle nested properties (e.g., "station.name")
      const value = key.split(".").reduce((obj, prop) => obj?.[prop], item);
      row[label] = value ?? "";
    });
    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(dataToExport);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(
    workbook,
    `${fileName}_${new Date().toISOString().split("T")[0]}.xlsx`
  );
};