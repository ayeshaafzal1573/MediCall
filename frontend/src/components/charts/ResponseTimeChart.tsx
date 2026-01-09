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
  // Format data based on selected shift
  const chartData = data.map((item) => {
    const formattedDate = new Date(item.date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });

    // Convert seconds to minutes for display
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

  // Get data keys based on selection
  const getDataKeys = (): string[] => {
    if (isShiftIncharge) {
      return [currentShift];
    }
    if (selectedShift === "all") {
      return ["Morning", "Evening", "Night"];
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
          <YAxis
            {...commonAxisProps}
            label={{
              value: "Response Time (minutes)",
              angle: -90,
              position: "insideLeft",
              style: { fontSize: "12px", fill: "#6B7280" },
            }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #E5E7EB",
              borderRadius: "8px",
              boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: any) => [`${value} min`, ""]}
          />
          <Legend wrapperStyle={{ paddingTop: "20px" }} iconType="circle" />
          {dataKeys.map((key) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={colors[key as keyof typeof colors]}
              strokeWidth={2}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
          ))}
        </LineChart>
      ) : (
        <BarChart {...chartProps}>
          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
          <XAxis dataKey="date" {...commonAxisProps} />
          <YAxis
            {...commonAxisProps}
            label={{
              value: "Response Time (minutes)",
              angle: -90,
              position: "insideLeft",
              style: { fontSize: "12px", fill: "#6B7280" },
            }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #E5E7EB",
              borderRadius: "8px",
              boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
            }}
            formatter={(value: any) => [`${value} min`, ""]}
          />
          <Legend wrapperStyle={{ paddingTop: "20px" }} iconType="circle" />
          {dataKeys.map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={colors[key as keyof typeof colors]}
              radius={[8, 8, 0, 0]}
            />
          ))}
        </BarChart>
      )}
    </ResponsiveContainer>
  );
};

export default ResponseTimeChart;
