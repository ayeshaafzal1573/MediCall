import React from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface CallsFrequencyBarChartProps {
  data: Array<{
    date: string;
    morning: number;
    evening: number;
    night: number;
  }>;
  selectedShift: "total" | "morning" | "evening" | "night";
  chartType: "line" | "bar";
  isShiftIncharge: boolean;
  currentShift: "MORNING" | "EVENING" | "NIGHT";
}

const CallsFrequencyBarChart: React.FC<CallsFrequencyBarChartProps> = ({
  data,
  selectedShift,
  chartType,
  isShiftIncharge,
  currentShift,
}) => {
  // Format data based on selected shift
  const chartData = data.map((item) => {
    const formattedDate = new Date(item.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });

    if (isShiftIncharge) {
      // For SNI, show only their current shift
      const shiftKey = currentShift.toLowerCase() as
        | "morning"
        | "evening"
        | "night";
      return {
        date: formattedDate,
        [currentShift]: item[shiftKey],
      };
    }

    if (selectedShift === "total") {
      // Show all shifts when "All Shifts" is selected - ensure order: Morning, Evening, Night
      return {
        date: formattedDate,
        Morning: item.morning,
        Evening: item.evening,
        Night: item.night,
      };
    }

    // For MANAGER/ADMIN showing specific shift
    const shiftKey = selectedShift as "morning" | "evening" | "night";
    return {
      date: formattedDate,
      [selectedShift.charAt(0).toUpperCase() + selectedShift.slice(1)]: item[shiftKey],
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
                {shiftName} : {entry.value}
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

  // Get bars to display based on selection - always in Morning, Evening, Night order
  const getBars = () => {
    if (isShiftIncharge) {
      const shiftNameMap = {
        MORNING: "Morning Shift",
        EVENING: "Evening Shift",
        NIGHT: "Night Shift",
      };
      return [
        <Bar
          key={currentShift}
          dataKey={currentShift}
          name={shiftNameMap[currentShift]}
          fill={colors[currentShift]}
          radius={[8, 8, 0, 0]}
        />,
      ];
    }

    if (selectedShift === "total") {
      // Show all shifts when "All Shifts" is selected - always in Morning, Evening, Night order
      return [
        <Bar
          key="Morning"
          dataKey="Morning"
          fill={colors.Morning}
          name="Morning Shift"
          radius={[8, 8, 0, 0]}
        />,
        <Bar
          key="Evening"
          dataKey="Evening"
          fill={colors.Evening}
          name="Evening Shift"
          radius={[8, 8, 0, 0]}
        />,
        <Bar
          key="Night"
          dataKey="Night"
          fill={colors.Night}
          name="Night Shift"
          radius={[8, 8, 0, 0]}
        />,
      ];
    }

    // Show specific shift
    const shiftKey = selectedShift.charAt(0).toUpperCase() + selectedShift.slice(1);
    const shiftName = `${shiftKey} Shift`;
    return [
      <Bar
        key={shiftKey}
        dataKey={shiftKey}
        name={shiftName}
        fill={colors[shiftKey as keyof typeof colors]}
        radius={[8, 8, 0, 0]}
      />,
    ];
  };

  // Get lines to display based on selection - always in Morning, Evening, Night order
  const getLines = () => {
    if (isShiftIncharge) {
      const shiftNameMap = {
        MORNING: "Morning Shift",
        EVENING: "Evening Shift",
        NIGHT: "Night Shift",
      };
      return [
        <Line
          key={currentShift}
          type="monotone"
          dataKey={currentShift}
          name={shiftNameMap[currentShift]}
          stroke={colors[currentShift]}
          strokeWidth={2}
          dot={{ fill: colors[currentShift], r: 4 }}
          activeDot={{ r: 6 }}
        />,
      ];
    }

    if (selectedShift === "total") {
      return [
        <Line
          key="Morning"
          type="monotone"
          dataKey="Morning"
          name="Morning Shift"
          stroke={colors.Morning}
          strokeWidth={2}
          dot={{ fill: colors.Morning, r: 4 }}
          activeDot={{ r: 6 }}
        />,
        <Line
          key="Evening"
          type="monotone"
          dataKey="Evening"
          name="Evening Shift"
          stroke={colors.Evening}
          strokeWidth={2}
          dot={{ fill: colors.Evening, r: 4 }}
          activeDot={{ r: 6 }}
        />,
        <Line
          key="Night"
          type="monotone"
          dataKey="Night"
          name="Night Shift"
          stroke={colors.Night}
          strokeWidth={2}
          dot={{ fill: colors.Night, r: 4 }}
          activeDot={{ r: 6 }}
        />,
      ];
    }

    const shiftKey = selectedShift.charAt(0).toUpperCase() + selectedShift.slice(1);
    const shiftName = `${shiftKey} Shift`;
    return [
      <Line
        key={shiftKey}
        type="monotone"
        dataKey={shiftKey}
        name={shiftName}
        stroke={colors[shiftKey as keyof typeof colors]}
        strokeWidth={2}
        dot={{ fill: colors[shiftKey as keyof typeof colors], r: 4 }}
        activeDot={{ r: 6 }}
      />,
    ];
  };

  console.log("CallsFrequencyBarChart - Input data:", data);
  console.log(
    "CallsFrequencyBarChart - Chart data after transform:",
    chartData
  );
  console.log(
    "CallsFrequencyBarChart - isShiftIncharge:",
    isShiftIncharge,
    "currentShift:",
    currentShift
  );

  if (!data || data.length === 0) {
    console.log("CallsFrequencyBarChart - No data, returning empty state");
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

  return (
    <ResponsiveContainer width="100%" height={300}>
      {chartType === "line" ? (
        <LineChart
          data={chartData}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="date"
            stroke="#6B7280"
            style={{ fontSize: "12px" }}
            tick={{ fill: "#6B7280" }}
          />
          <YAxis
            stroke="#6B7280"
            style={{ fontSize: "12px" }}
            tick={{ fill: "#6B7280" }}
          />
          <Tooltip content={<CustomTooltip />} />
          <Legend content={<CustomLegend />} />
          {getLines()}
        </LineChart>
      ) : (
        <BarChart
          data={chartData}
          margin={{ top: 10, right: 30, left: 0, bottom: 0 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis
            dataKey="date"
            stroke="#6B7280"
            style={{ fontSize: "12px" }}
            tick={{ fill: "#6B7280" }}
          />
          <YAxis
            stroke="#6B7280"
            style={{ fontSize: "12px" }}
            tick={{ fill: "#6B7280" }}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(0, 0, 0, 0.05)" }} />
          <Legend content={<CustomLegend />} />
          {getBars()}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
};

export default CallsFrequencyBarChart;
