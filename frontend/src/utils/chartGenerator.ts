import { Chart, ChartType, ChartOptions, registerables } from "chart.js";

Chart.register(...registerables);

const CHART_COLORS = ["#0D5A96", "#F59E0B", "#10B981", "#8B5CF6", "#EF4444", "#EC4899", "#6366F1", "#14B8A6"];

export interface ChartImage {
  title: string;
  imageData: string;
  width: number;
  height: number;
}

export const generateChartImage = async (
  labels: string[],
  data: number[],
  title: string,
  type: ChartType = "bar"
): Promise<ChartImage> => {
  const canvas = document.createElement("canvas");
  canvas.width = 600;
  canvas.height = 320;
  canvas.style.position = "absolute";
  canvas.style.left = "-9999px";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d")!;

  const backgroundColors = type === "pie"
    ? CHART_COLORS.slice(0, labels.length)
    : labels.map((_, i) => CHART_COLORS[i % CHART_COLORS.length]);

  const options: ChartOptions = {
    responsive: false,
    animation: false as any,
    plugins: {
      legend: { display: type === "pie", position: "bottom" },
      title: { display: true, text: title, font: { size: 16, weight: "bold" } },
    },
    scales: type === "pie" ? {} : {
      y: { beginAtZero: true, ticks: { stepSize: 1 } },
      x: { ticks: { maxRotation: 45, minRotation: 0 } },
    },
  };

  const chart = new Chart(ctx, {
    type,
    data: {
      labels,
      datasets: [{
        label: title,
        data,
        backgroundColor: backgroundColors,
        borderColor: backgroundColors.map((c) => c),
        borderWidth: type === "pie" ? 2 : 1,
      }],
    },
    options,
  });

  await new Promise((r) => setTimeout(r, 200));
  const imageData = canvas.toDataURL("image/png");
  chart.destroy();
  document.body.removeChild(canvas);

  return { title, imageData, width: 600, height: 320 };
};

export interface CallLogForChart {
  status?: string;
  shift?: string;
  responseTimeSeconds?: number | null;
  timestamp?: string;
  room?: { roomType?: any; roomNumber?: string };
  station?: { name?: string };
}

export const aggregateCallLogs = (calls: CallLogForChart[]) => {
  const statusCounts: Record<string, number> = {};
  const shiftCounts: Record<string, number> = {};
  const responseBuckets: Record<string, number> = { "<3min": 0, "3-5min": 0, "5-10min": 0, ">10min": 0 };
  const callsByDate: Record<string, number> = {};
  const roomTypeCounts: Record<string, number> = {};
  const stationCounts: Record<string, number> = {};

  calls.forEach((call) => {
    const statusLabel = call.status === "PENDING" || call.status === "IN_PROGRESS" ? "In Progress" : "Resolved";
    statusCounts[statusLabel] = (statusCounts[statusLabel] || 0) + 1;

    if (call.shift) {
      const shiftLabel = call.shift.charAt(0) + call.shift.slice(1).toLowerCase();
      shiftCounts[shiftLabel] = (shiftCounts[shiftLabel] || 0) + 1;
    }

    if (call.responseTimeSeconds != null) {
      const sec = call.responseTimeSeconds;
      if (sec < 180) responseBuckets["<3min"]++;
      else if (sec < 300) responseBuckets["3-5min"]++;
      else if (sec < 600) responseBuckets["5-10min"]++;
      else responseBuckets[">10min"]++;
    }

    if (call.timestamp) {
      const dateKey = new Date(call.timestamp).toISOString().split("T")[0];
      callsByDate[dateKey] = (callsByDate[dateKey] || 0) + 1;
    }

    if (call.room?.roomType) {
      const rt = typeof call.room.roomType === "object" ? call.room.roomType.name || "Unknown" : call.room.roomType;
      roomTypeCounts[rt] = (roomTypeCounts[rt] || 0) + 1;
    }

    if (call.station?.name) {
      stationCounts[call.station.name] = (stationCounts[call.station.name] || 0) + 1;
    }
  });

  return { statusCounts, shiftCounts, responseBuckets, callsByDate, roomTypeCounts, stationCounts };
};

export const generateAllCharts = async (calls: CallLogForChart[]): Promise<ChartImage[]> => {
  const agg = aggregateCallLogs(calls);
  const charts: ChartImage[] = [];

  try {
    if (Object.keys(agg.statusCounts).length > 0) {
      charts.push(await generateChartImage(Object.keys(agg.statusCounts), Object.values(agg.statusCounts), "Calls by Status", "pie"));
    }
    if (Object.keys(agg.shiftCounts).length > 0) {
      charts.push(await generateChartImage(Object.keys(agg.shiftCounts), Object.values(agg.shiftCounts), "Calls by Shift", "bar"));
    }
    if (Object.values(agg.responseBuckets).some((v) => v > 0)) {
      charts.push(await generateChartImage(Object.keys(agg.responseBuckets), Object.values(agg.responseBuckets), "Response Time Distribution", "bar"));
    }
    if (Object.keys(agg.callsByDate).length > 1) {
      const sortedDates = Object.keys(agg.callsByDate).sort();
      charts.push(await generateChartImage(sortedDates, sortedDates.map((d) => agg.callsByDate[d]), "Daily Call Trend", "line"));
    }
    if (Object.keys(agg.roomTypeCounts).length > 0) {
      charts.push(await generateChartImage(Object.keys(agg.roomTypeCounts), Object.values(agg.roomTypeCounts), "Calls by Room Type", "bar"));
    }
    if (Object.keys(agg.stationCounts).length > 1) {
      charts.push(await generateChartImage(Object.keys(agg.stationCounts), Object.values(agg.stationCounts), "Calls by Ward/Station", "bar"));
    }
  } catch (err) {
    console.error("Error generating charts:", err);
  }

  return charts;
};
