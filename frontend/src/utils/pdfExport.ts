import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import html2canvas from "html2canvas";
import type { CallEvent } from "../types";
import type { ChartImage } from "./chartGenerator";

const BUTTON_COLOR = "#4F90C0"; // rgb(79, 144, 192)

/**
 * Export Overview Dashboard data to PDF
 */
export const exportOverviewToPDF = (
  stats: {
    activeCalls: number;
    totalCalls: number;
    avgResponseTime: number;
    completionRate: number;
  },
  calls: CallEvent[],
  filterLabel: string,
  currentShift: string,
  currentDate: string
): void => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(79, 144, 192);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text("Overview Dashboard Report", pageWidth / 2, 25, { align: "center" });

  // Reset text color
  doc.setTextColor(0, 0, 0);

  // Report Info
  doc.setFontSize(10);
  doc.text(`Generated: ${currentDate}`, 20, 50);
  doc.text(`Current Shift: ${currentShift}`, 20, 58);
  doc.text(`Filter: ${filterLabel}`, 20, 66);

  // Stats Section
  doc.setFontSize(16);
  doc.text("Summary Statistics", 20, 85);

  const statsData = [
    ["Metric", "Value"],
    ["Active Calls", stats.activeCalls.toString()],
    ["Total Calls", stats.totalCalls.toString()],
    ["Avg Response Time", `${stats.avgResponseTime.toFixed(1)} min`],
    ["Completion Rate", `${stats.completionRate.toFixed(1)}%`],
  ];

  autoTable(doc, {
    head: [statsData[0]],
    body: statsData.slice(1),
    startY: 90,
    theme: "striped",
    headStyles: { fillColor: [79, 144, 192], textColor: 255 },
    styles: { fontSize: 10 },
    columnStyles: {
      0: { cellWidth: 100 },
      1: { cellWidth: 80 },
    },
  });

  let finalY = (doc as any).lastAutoTable.finalY || 130;

  // Calls Table
  if (calls.length > 0) {
    if (finalY > 250) {
      doc.addPage();
      finalY = 20;
    }

    doc.setFontSize(16);
    doc.text(`${filterLabel} Calls (${calls.length})`, 20, finalY + 10);

    // Prepare table data
    const tableData: string[][] = [];

    calls.slice(0, 100).forEach((call) => {
      const location = call.station?.name || call.room?.displayName || "N/A";
      const room = call.room?.displayName || call.room?.roomNumber || "N/A";
      const priority = call.priority || "NORMAL";
      const status = call.status === "PENDING" ? "In Progress" : call.status;
      const timestamp = new Date(call.timestamp).toLocaleString("en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
      const responseTime = call.responseTimeSeconds
        ? `${Math.floor(call.responseTimeSeconds / 60)}m ${
            call.responseTimeSeconds % 60
          }s`
        : "-";
      const remarks = call.remarks || "N/A";

      tableData.push([
        location,
        room,
        priority,
        status,
        timestamp,
        responseTime,
        remarks,
      ]);
    });

    autoTable(doc, {
      head: [
        [
          "Room",
          "Priority",
          "Status",
          "Time Logged",
          "Response Time",
          "Remarks",
        ],
      ],
      body: tableData,
      startY: finalY + 20,
      theme: "striped",
      headStyles: { fillColor: [79, 144, 192], textColor: 255 },
      styles: { fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 35 },
        1: { cellWidth: 25 },
        2: { cellWidth: 30 },
        3: { cellWidth: 40 },
        4: { cellWidth: 25 },
        5: { cellWidth: 35 },
      },
    });
  } else {
    doc.setFontSize(12);
    doc.text("No calls found for this filter", 20, finalY + 10);
  }

  // Save PDF
  const safeFilter = filterLabel.replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  const safeShift = currentShift.replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  doc.save(`Overview_${safeFilter}_${safeShift}_${new Date().toISOString().split("T")[0]}.pdf`);
};

/**
 * Export Response Time Dashboard data to PDF
 */
export const exportResponseTimeToPDF = async (
  data: {
    avgResponseTime: number;
    responseTimeByShift: Record<string, number>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }>;
    min: number;
    max: number;
    avg: number;
  },
  currentDate: string,
  chartElementId?: string
): Promise<void> => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(79, 144, 192);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text("Response Time Analysis Report", pageWidth / 2, 25, {
    align: "center",
  });

  doc.setTextColor(0, 0, 0);

  // Report Info
  doc.setFontSize(10);
  doc.text(`Generated: ${currentDate}`, 20, 50);

  // Summary
  doc.setFontSize(16);
  doc.text("Average Response Times", 20, 70);

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  const summaryData = [
    ["Shift", "Average Response Time"],
    ["All Shifts", formatTime(data.avgResponseTime)],
    ["Morning", formatTime(data.responseTimeByShift.MORNING || 0)],
    ["Evening", formatTime(data.responseTimeByShift.EVENING || 0)],
    ["Night", formatTime(data.responseTimeByShift.NIGHT || 0)],
  ];

  autoTable(doc, {
    head: [summaryData[0]],
    body: summaryData.slice(1),
    startY: 75,
    theme: "striped",
    headStyles: { fillColor: [79, 144, 192], textColor: 255 },
  });

  let finalY = (doc as any).lastAutoTable.finalY || 130;

  // Trends
  if (data.trends.length > 0) {
    doc.setFontSize(16);
    doc.text("Daily Trends", 20, finalY + 10);

    const trendsData: string[][] = [];

    data.trends.forEach((trend) => {
      trendsData.push([
        trend.date,
        formatTime(trend.morning),
        formatTime(trend.evening),
        formatTime(trend.night),
        formatTime(trend.total),
      ]);
    });

    autoTable(doc, {
      head: [["Date", "Morning", "Evening", "Night", "Total"]],
      body: trendsData,
      startY: finalY + 20,
      theme: "striped",
      headStyles: { fillColor: [79, 144, 192], textColor: 255 },
      styles: { fontSize: 9 },
    });
  }

  // Add chart if chart element ID is provided
  if (chartElementId) {
    try {
      const chartElement = document.getElementById(chartElementId);
      if (chartElement) {
        const canvas = await html2canvas(chartElement, {
          backgroundColor: "#ffffff",
          scale: 2,
          logging: false,
        });
        const imgData = canvas.toDataURL("image/png");

        if (finalY > 200) {
          doc.addPage();
          finalY = 20;
        }

        doc.setFontSize(16);
        doc.text("Response Time Chart", 20, finalY + 10);

        const imgWidth = 170;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        doc.addImage(imgData, "PNG", 20, finalY + 20, imgWidth, imgHeight);
        finalY = finalY + 20 + imgHeight + 10;
      }
    } catch (error) {
      console.error("Error capturing response time chart:", error);
    }
  }

  doc.save(
    `Response_Time_Analysis_${new Date().toISOString().split("T")[0]}.pdf`
  );
};

/**
 * Export Calls Frequency Dashboard data to PDF
 */
export const exportCallsFrequencyToPDF = async (
  data: {
    totalCalls: number;
    callsByShift: Record<string, number>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
    }>;
  },
  currentDate: string,
  chartElementId?: string
): Promise<void> => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(79, 144, 192);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text("Calls Frequency Analysis Report", pageWidth / 2, 25, {
    align: "center",
  });

  doc.setTextColor(0, 0, 0);

  // Report Info
  doc.setFontSize(10);
  doc.text(`Generated: ${currentDate}`, 20, 50);

  // Summary
  doc.setFontSize(16);
  doc.text("Call Statistics", 20, 70);

  const summaryData = [
    ["Shift", "Total Calls"],
    ["All Shifts", data.totalCalls.toString()],
    ["Morning", (data.callsByShift.MORNING || 0).toString()],
    ["Evening", (data.callsByShift.EVENING || 0).toString()],
    ["Night", (data.callsByShift.NIGHT || 0).toString()],
  ];

  autoTable(doc, {
    head: [summaryData[0]],
    body: summaryData.slice(1),
    startY: 75,
    theme: "striped",
    headStyles: { fillColor: [79, 144, 192], textColor: 255 },
  });

  let finalY = (doc as any).lastAutoTable.finalY || 130;

  // Add chart if chart element ID is provided
  if (chartElementId) {
    try {
      const chartElement = document.getElementById(chartElementId);
      if (chartElement) {
        const canvas = await html2canvas(chartElement, {
          backgroundColor: "#ffffff",
          scale: 2,
          logging: false,
        });
        const imgData = canvas.toDataURL("image/png");
        
        // Add new page if needed
        if (finalY > 200) {
          doc.addPage();
          finalY = 20;
        }
        
        doc.setFontSize(16);
        doc.text("Call Frequency Chart", 20, finalY + 10);
        
        const imgWidth = 170;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        doc.addImage(imgData, "PNG", 20, finalY + 20, imgWidth, imgHeight);
        finalY = finalY + 20 + imgHeight + 10;
      }
    } catch (error) {
      console.error("Error capturing chart:", error);
    }
  }

  // Trends
  if (data.trends.length > 0) {
    if (finalY > 250) {
      doc.addPage();
      finalY = 20;
    }
    doc.setFontSize(16);
    doc.text("Daily Trends", 20, finalY + 10);

    const trendsData: string[][] = [];

    data.trends.forEach((trend) => {
      const total = trend.morning + trend.evening + trend.night;
      const morningPercent = total > 0 ? Math.round((trend.morning / total) * 100) : 0;
      const eveningPercent = total > 0 ? Math.round((trend.evening / total) * 100) : 0;
      const nightPercent = total > 0 ? Math.round((trend.night / total) * 100) : 0;
      trendsData.push([
        trend.date,
        trend.morning.toString(),
        trend.evening.toString(),
        trend.night.toString(),
        total.toString(),
        `${morningPercent}%`,
        `${eveningPercent}%`,
        `${nightPercent}%`,
      ]);
    });

    autoTable(doc, {
      head: [["Date", "Morning", "Evening", "Night", "Total", "Morning %", "Evening %", "Night %"]],
      body: trendsData,
      startY: finalY + 20,
      theme: "striped",
      headStyles: { fillColor: [79, 144, 192], textColor: 255 },
      styles: { fontSize: 9 },
    });
  }

  doc.save(
    `Calls_Frequency_Analysis_${new Date().toISOString().split("T")[0]}.pdf`
  );
};

/**
 * Export LED Dashboard data to PDF
 */
export const exportLEDToPDF = (
  activeCalls: CallEvent[],
  stationName: string,
  currentDate: string
): void => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(79, 144, 192);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text("LED Dashboard Report", pageWidth / 2, 25, { align: "center" });

  doc.setTextColor(0, 0, 0);

  // Report Info
  doc.setFontSize(10);
  doc.text(`Generated: ${currentDate}`, 20, 50);
  doc.text(`Station: ${stationName}`, 20, 58);
  doc.text(`Active Calls: ${activeCalls.length}`, 20, 66);

  // Active Calls Table
  if (activeCalls.length > 0) {
    doc.setFontSize(16);
    doc.text("Active Calls", 20, 85);

    const tableData: string[][] = [];

    activeCalls.forEach((call) => {
      const location = call.station?.name || call.room?.displayName || "N/A";
      const room = call.room?.displayName || call.room?.roomNumber || "N/A";
      const priority = call.priority || "NORMAL";
      const status = call.status === "PENDING" ? "In Progress" : call.status;
      const timestamp = new Date(call.timestamp).toLocaleString("en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
      const remarks = call.remarks || "N/A";

      tableData.push([room, priority, status, timestamp, remarks]);
    });

    autoTable(doc, {
      head: [["Room", "Priority", "Status", "Time Logged", "Remarks"]],
      body: tableData,
      startY: 90,
      theme: "striped",
      headStyles: { fillColor: [79, 144, 192], textColor: 255 },
      styles: { fontSize: 8 },
      columnStyles: {
        0: { cellWidth: 40 },
        1: { cellWidth: 30 },
        2: { cellWidth: 35 },
        3: { cellWidth: 45 },
        4: { cellWidth: 40 },
      },
    });
  } else {
    doc.setFontSize(12);
    doc.text("No active calls", 20, 85);
  }

  doc.save(
    `LED_Dashboard_${stationName.replace(/\s+/g, "_")}_${
      new Date().toISOString().split("T")[0]
    }.pdf`
  );
};

/**
 * Generic table export to PDF
 * Exports only the specified columns (matching what's displayed in the UI)
 */
export const exportTableToPDF = async (
  title: string,
  subtitle: string,
  headers: string[],
  data: string[][],
  fileName: string,
  chartImages?: ChartImage[]
): Promise<void> => {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header
  doc.setFillColor(79, 144, 192);
  doc.rect(0, 0, pageWidth, 40, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(24);
  doc.text(title, pageWidth / 2, 25, { align: "center" });

  doc.setTextColor(0, 0, 0);

  // Report Info
  doc.setFontSize(10);
  doc.text(
    `Generated: ${new Date().toLocaleString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })}`,
    20,
    50
  );
  doc.text(subtitle, 20, 58);
  doc.text(`Total Records: ${data.length}`, 20, 66);

  let finalY = 72;

  // Embed chart images before the table
  if (chartImages && chartImages.length > 0) {
    for (const chart of chartImages) {
      if (finalY > 200) {
        doc.addPage();
        finalY = 20;
      }

      const imgWidth = 170;
      const imgHeight = (chart.height * imgWidth) / chart.width;

      if (finalY + imgHeight + 10 > 270) {
        doc.addPage();
        finalY = 20;
      }

      doc.setFontSize(12);
      doc.text(chart.title, 20, finalY + 8);
      doc.addImage(chart.imageData, "PNG", 20, finalY + 12, imgWidth, imgHeight);
      finalY += 12 + imgHeight + 8;
    }
  }

  finalY += 8;

  // Table
  if (data.length > 0) {
    if (finalY > 260) {
      doc.addPage();
      finalY = 20;
    }
    autoTable(doc, {
      head: [headers],
      body: data,
      startY: finalY,
      theme: "striped",
      headStyles: { fillColor: [79, 144, 192], textColor: 255 },
      styles: { fontSize: 9 },
    });
  } else {
    doc.setFontSize(12);
    doc.text("No data available", 20, finalY);
  }

  doc.save(`${fileName}_${new Date().toISOString().split("T")[0]}.pdf`);
};

// Export button color constant
export { BUTTON_COLOR };
