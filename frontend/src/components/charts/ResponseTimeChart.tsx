import React from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface ResponseTimeChartProps {
  data: Array<{
    date: string;
    morning: number;
    evening: number;
    night: number;
    total: number;
  }>;
  selectedShift: "all" | "morning" | "evening" | "night";
  chartType: "line" | "bar";
  isShiftIncharge: boolean;
  currentShift: "MORNING" | "EVENING" | "NIGHT";
}

const ResponseTimeChart: React.FC<ResponseTimeChartProps> = ({
  data,
  selectedShift,
  chartType,
  isShiftIncharge,
  currentShift,
}) => {
  // Format data based on selected shift - data already contains average response times
  const chartData = data.map((item) => {
    const formattedDate = new Date(item.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });

    // Convert seconds to minutes for display - item values are already averages
    const toMinutes = (seconds: number) => (seconds / 60).toFixed(2);

    if (isShiftIncharge) {
      // For SHIFT_INCHARGE, show only their current shift
      const shiftKey = currentShift.toLowerCase() as
        | "morning"
        | "evening"
        | "night";
      return {
        date: formattedDate,
        [currentShift]: parseFloat(toMinutes(item[shiftKey])),
      };
    }

    if (selectedShift === "all") {
      // Ensure order: Morning, Evening, Night
      return {
        date: formattedDate,
        Morning: parseFloat(toMinutes(item.morning)),
        Evening: parseFloat(toMinutes(item.evening)),
        Night: parseFloat(toMinutes(item.night)),
      };
    }

    // For specific shift selection
    const shiftKey = selectedShift as "morning" | "evening" | "night";
    return {
      date: formattedDate,
      [selectedShift.charAt(0).toUpperCase() + selectedShift.slice(1)]:
        parseFloat(toMinutes(item[shiftKey])),
    };
  });

  // Define colors for shifts
  const colors = {
    Morning: "#10B981", // Green
    MORNING: "#10B981",
    Evening: "#F59E0B", // Orange
    EVENING: "#F59E0B",
    Night: "#8B5CF6", // Purple
    NIGHT: "#8B5CF6",
  };

  // Custom tooltip to ensure order: Morning, Evening, Night
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      // Sort payload to ensure Morning, Evening, Night order
      const orderedPayload = [...payload].sort((a, b) => {
        const order = ["Morning", "MORNING", "Evening", "EVENING", "Night", "NIGHT"];
        const aIndex = order.indexOf(a.dataKey);
        const bIndex = order.indexOf(b.dataKey);
        return aIndex - bIndex;
      });

      return (
        <div
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #E5E7EB",
            borderRadius: "8px",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
            padding: "12px",
          }}
        >
          <p style={{ marginBottom: "8px", fontWeight: 600, color: "#111827" }}>
            {label}
          </p>
          {orderedPayload.map((entry: any, index: number) => {
            const shiftName =
              entry.dataKey === "MORNING"
                ? "Morning Shift"
                : entry.dataKey === "EVENING"
                ? "Evening Shift"
                : entry.dataKey === "NIGHT"
                ? "Night Shift"
                : entry.name || entry.dataKey;
            return (
              <p
                key={index}
                style={{
                  margin: "4px 0",
                  color: entry.color,
                  fontSize: "14px",
                }}
              >
                {shiftName} : {entry.value} min
              </p>
            );
          })}
        </div>
      );
    }
    return null;
  };

  // Custom Legend to ensure order: Morning, Evening, Night
  const CustomLegend = ({ payload }: any) => {
    if (!payload || !payload.length) return null;

    // Sort payload to ensure Morning, Evening, Night order
    const orderedPayload = [...payload].sort((a: any, b: any) => {
      const order = ["Morning", "MORNING", "Evening", "EVENING", "Night", "NIGHT"];
      const aIndex = order.indexOf(a.dataKey);
      const bIndex = order.indexOf(b.dataKey);
      // If not found in order, keep original position
      if (aIndex === -1 && bIndex === -1) return 0;
      if (aIndex === -1) return 1;
      if (bIndex === -1) return -1;
      return aIndex - bIndex;
    });

    return (
      <div style={{ display: "flex", justifyContent: "center", paddingTop: "20px", gap: "24px" }}>
        {orderedPayload.map((entry: any, index: number) => (
          <div key={index} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span
              style={{
                display: "inline-block",
                width: "12px",
                height: "12px",
                borderRadius: "50%",
                backgroundColor: entry.color,
              }}
            />
            <span style={{ fontSize: "14px", color: "#6B7280" }}>
              {entry.value || entry.name}
            </span>
          </div>
        ))}
      </div>
    );
  };

  // Get data keys based on selection - always in Morning, Evening, Night order
  const getDataKeys = (): string[] => {
    if (isShiftIncharge) {
      return [currentShift];
    }
    if (selectedShift === "all") {
      return ["Morning", "Evening", "Night"]; // Always in this order
    }
    return [selectedShift.charAt(0).toUpperCase() + selectedShift.slice(1)];
  };

  const dataKeys = getDataKeys();

  if (!data || data.length === 0) {
    return (
      <div className="h-64 flex items-center justify-center bg-gray-50 rounded-lg">
        <div className="text-center">
          <p className="text-gray-500">
            No data available for the selected period
          </p>
          <p className="text-sm text-gray-400 mt-1">
            Try adjusting your date range or filters
          </p>
        </div>
      </div>
    );
  }

  const chartProps = {
    data: chartData,
    margin: { top: 10, right: 30, left: 0, bottom: 0 },
  };

  const commonAxisProps = {
    stroke: "#6B7280",
    style: { fontSize: "12px" },
    tick: { fill: "#6B7280" },
  };

  return (
    <ResponsiveContainer width="100%" height={300}>
      {chartType === "line" ? (
        <LineChart {...chartProps}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="date" {...commonAxisProps} />
          <Tooltip content={<CustomTooltip />} />
          <Legend content={<CustomLegend />} />
          {dataKeys.map((key) => {
            const shiftName =
              key === "MORNING"
                ? "Morning Shift"
                : key === "EVENING"
                ? "Evening Shift"
                : key === "NIGHT"
                ? "Night Shift"
                : key === "Morning"
                ? "Morning Shift"
                : key === "Evening"
                ? "Evening Shift"
                : key === "Night"
                ? "Night Shift"
                : key;
            return (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                name={shiftName}
                stroke={colors[key as keyof typeof colors]}
                strokeWidth={2}
                dot={{ r: 4 }}
                activeDot={{ r: 6 }}
              />
            );
          })}
        </LineChart>
      ) : (
        <BarChart {...chartProps}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="date" {...commonAxisProps} />
          <Tooltip content={<CustomTooltip />} />
          <Legend content={<CustomLegend />} />
          {dataKeys.map((key) => {
            const shiftName =
              key === "MORNING"
                ? "Morning Shift"
                : key === "EVENING"
                ? "Evening Shift"
                : key === "NIGHT"
                ? "Night Shift"
                : key === "Morning"
                ? "Morning Shift"
                : key === "Evening"
                ? "Evening Shift"
                : key === "Night"
                ? "Night Shift"
                : key;
            return (
              <Bar
                key={key}
                dataKey={key}
                name={shiftName}
                fill={colors[key as keyof typeof colors]}
                radius={[8, 8, 0, 0]}
              />
            );
          })}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
};

export default ResponseTimeChart;
