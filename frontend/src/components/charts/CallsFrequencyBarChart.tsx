import React from "react";
import {
  BarChart,
  Bar,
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
  isShiftIncharge: boolean;
  currentShift: "MORNING" | "EVENING" | "NIGHT";
}

const CallsFrequencyBarChart: React.FC<CallsFrequencyBarChartProps> = ({
  data,
  selectedShift,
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
      // For SHIFT_INCHARGE, show only their current shift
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
      return {
        date: formattedDate,
        Total: item.morning + item.evening + item.night,
      };
    }

    // For MANAGER/ADMIN showing specific shift
    return {
      date: formattedDate,
      Morning: item.morning,
      Evening: item.evening,
      Night: item.night,
    };
  });

  // Define colors for shifts
  const colors = {
    Total: "#3B82F6", // Blue
    Morning: "#10B981", // Green
    MORNING: "#10B981",
    Evening: "#F59E0B", // Orange
    EVENING: "#F59E0B",
    Night: "#8B5CF6", // Purple
    NIGHT: "#8B5CF6",
  };

  // Get bars to display based on selection
  const getBars = () => {
    if (isShiftIncharge) {
      return [
        <Bar
          key={currentShift}
          dataKey={currentShift}
          fill={colors[currentShift]}
          radius={[8, 8, 0, 0]}
        />,
      ];
    }

    if (selectedShift === "total") {
      return [
        <Bar
          key="Total"
          dataKey="Total"
          fill={colors.Total}
          radius={[8, 8, 0, 0]}
        />,
      ];
    }

    // Show all shifts for comparison
    return [
      <Bar
        key="Morning"
        dataKey="Morning"
        fill={colors.Morning}
        radius={[8, 8, 0, 0]}
      />,
      <Bar
        key="Evening"
        dataKey="Evening"
        fill={colors.Evening}
        radius={[8, 8, 0, 0]}
      />,
      <Bar
        key="Night"
        dataKey="Night"
        fill={colors.Night}
        radius={[8, 8, 0, 0]}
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
        <Tooltip
          contentStyle={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #E5E7EB",
            borderRadius: "8px",
            boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
          }}
          cursor={{ fill: "rgba(0, 0, 0, 0.05)" }}
        />
        <Legend wrapperStyle={{ paddingTop: "20px" }} iconType="circle" />
        {getBars()}
      </BarChart>
    </ResponsiveContainer>
  );
};

export default CallsFrequencyBarChart;
