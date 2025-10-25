import React, { useState, useEffect, useMemo } from "react";
import { hospitalData } from "./HospitalData";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { Download, Filter, User, Building, Calendar } from "lucide-react";
import { useAuth } from "./AuthContext";

const CallsFrequencyDashboard = ({ realTimeData = [] }) => {
  const { user } = useAuth();
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);

  const [dateRange, setDateRange] = useState({
    startDate: sevenDaysAgo.toISOString().slice(0, 16),
    endDate: today.toISOString().slice(0, 16),
  });

  const [filter, setFilter] = useState("Total");
  const [chartData, setChartData] = useState([]);
  const [totals, setTotals] = useState({ total: 0, shiftA: 0, shiftB: 0 });
  const [presetRange, setPresetRange] = useState("last7d");
  const [roomFilter, setRoomFilter] = useState("all");
  const [inchargeFilter, setInchargeFilter] = useState("all");
  const [stationFilter, setStationFilter] = useState("all");
  const [isExporting, setIsExporting] = useState(false);

  const presetRanges = [
    { label: "Last 7 Days", value: "last7d", days: 7 },
    { label: "Last 30 Days", value: "last30d", days: 30 },
    { label: "Last 24 Hours", value: "last24h", hours: 24 },
    { label: "Custom Range", value: "custom" },
  ];

  // Enhanced data processing with role-based filtering
  const processedData = useMemo(() => {
    const allData = [...realTimeData, ...hospitalData];

    // Add logged_by field for incharge users
    const enhancedData = allData.map((item) => ({
      ...item,
      logged_by: user?.role === "incharge" ? user.name : item.assigned_nurse,
    }));

    return enhancedData;
  }, [realTimeData, user]);

  // Get unique values for filters
  const { uniqueRooms, uniqueIncharges, uniqueStations } = useMemo(() => {
    const rooms = [
      ...new Set(processedData.map((item) => item.room_id)),
    ].sort();
    const incharges = [
      ...new Set(
        processedData.map((item) => item.logged_by || item.assigned_nurse)
      ),
    ].sort();
    const stations = [
      ...new Set(processedData.map((item) => item.station)),
    ].sort();

    return {
      uniqueRooms: ["all", ...rooms],
      uniqueIncharges: ["all", ...incharges],
      uniqueStations: ["all", ...stations],
    };
  }, [processedData]);

  useEffect(() => {
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);

    const diffHours = (end - start) / 36e5;
    const bucket = diffHours <= 24 ? "hourly" : "daily";

    // Apply filters
    let filtered = processedData.filter((item) => {
      const t = new Date(item.timestamp);
      const dateInRange = t >= start && t <= end;

      if (!dateInRange) return false;

      // Room filter
      if (roomFilter !== "all" && item.room_id !== roomFilter) {
        return false;
      }

      // Incharge filter (for managers and admin)
      if (
        (user?.role === "manager" || user?.role === "admin") &&
        inchargeFilter !== "all" &&
        item.logged_by !== inchargeFilter
      ) {
        return false;
      }

      // Station filter (for managers and admin)
      if (
        (user?.role === "manager" || user?.role === "admin") &&
        stationFilter !== "all" &&
        item.station !== stationFilter
      ) {
        return false;
      }

      return true;
    });

    const aggregated = {};
    let totalA = 0;
    let totalB = 0;

    filtered.forEach((item) => {
      const t = new Date(item.timestamp);
      let key;
      if (bucket === "hourly") {
        key = t.toISOString().slice(0, 13) + ":00";
      } else {
        key = t.toISOString().slice(0, 10);
      }
      if (!aggregated[key]) {
        aggregated[key] = { time: key, shiftA: 0, shiftB: 0 };
      }
      if (item.shift === "A") {
        aggregated[key].shiftA += 1;
        totalA += 1;
      } else if (item.shift === "B") {
        aggregated[key].shiftB += 1;
        totalB += 1;
      }
    });

    const dataArr = Object.values(aggregated).map((d) => ({
      ...d,
      total: d.shiftA + d.shiftB,
    }));

    dataArr.sort((a, b) => new Date(a.time) - new Date(b.time));

    setChartData(dataArr);
    setTotals({ total: totalA + totalB, shiftA: totalA, shiftB: totalB });
  }, [
    dateRange,
    roomFilter,
    inchargeFilter,
    stationFilter,
    user,
    processedData,
  ]);

  const handlePresetChange = (presetValue) => {
    setPresetRange(presetValue);

    if (presetValue === "custom") return;

    const newEnd = new Date();
    const newStart = new Date();

    if (presetValue === "last7d") {
      newStart.setDate(newEnd.getDate() - 7);
    } else if (presetValue === "last30d") {
      newStart.setDate(newEnd.getDate() - 30);
    } else if (presetValue === "last24h") {
      newStart.setHours(newEnd.getHours() - 24);
    }

    setDateRange({
      startDate: newStart.toISOString().slice(0, 16),
      endDate: newEnd.toISOString().slice(0, 16),
    });
  };

  const handleDateChange = (field, value) => {
    const newDateRange = { ...dateRange, [field]: value };
    setDateRange(newDateRange);
    setPresetRange("custom");
  };

  // Calculate statistics for legend
  const statistics = useMemo(() => {
    if (chartData.length === 0) {
      return { min: 0, max: 0, avg: 0 };
    }

    const allValues = chartData.map((d) => d.total);
    const min = Math.min(...allValues);
    const max = Math.max(...allValues);
    const avg = allValues.reduce((sum, val) => sum + val, 0) / allValues.length;

    return { min, max, avg: Number(avg.toFixed(1)) };
  }, [chartData]);

  const formatXAxis = (tickItem) => {
    const date = new Date(tickItem);
    const diffHours =
      (new Date(dateRange.endDate) - new Date(dateRange.startDate)) / 36e5;

    if (diffHours <= 24) {
      return date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }
  };

  const formatTooltipLabel = (label) => {
    const date = new Date(label);
    const diffHours =
      (new Date(dateRange.endDate) - new Date(dateRange.startDate)) / 36e5;

    if (diffHours <= 24) {
      return date.toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      });
    } else {
      return date.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
  };

  const customTooltipFormatter = (value, name) => {
    if (name === "shiftA") return [value, "Shift A"];
    if (name === "shiftB") return [value, "Shift B"];
    return [value, name];
  };

  // Export functions
  const exportToPDF = async () => {
    setIsExporting(true);
    try {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Nurse Calls Frequency Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin: 20px 0; }
            .stat-card { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; }
            .filters { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 20px 0; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Nurse Calls Frequency Report</h1>
            <p>Generated by: ${user?.name} (${user?.role})</p>
            <p>Date: ${new Date().toLocaleString()}</p>
          </div>
          
          <div class="filters">
            <h3>Filters Applied</h3>
            <p><strong>Date Range:</strong> ${new Date(
              dateRange.startDate
            ).toLocaleDateString()} - ${new Date(
        dateRange.endDate
      ).toLocaleDateString()}</p>
            ${
              roomFilter !== "all"
                ? `<p><strong>Room:</strong> ${roomFilter}</p>`
                : ""
            }
            ${
              inchargeFilter !== "all"
                ? `<p><strong>Incharge:</strong> ${inchargeFilter}</p>`
                : ""
            }
            ${
              stationFilter !== "all"
                ? `<p><strong>Station:</strong> ${stationFilter}</p>`
                : ""
            }
          </div>

          <div class="stats">
            <div class="stat-card">
              <h3>Total Calls</h3>
              <p style="font-size: 24px; font-weight: bold; color: #3b82f6;">${
                totals.total
              }</p>
            </div>
            <div class="stat-card">
              <h3>Shift A</h3>
              <p style="font-size: 24px; font-weight: bold; color: #10b981;">${
                totals.shiftA
              }</p>
            </div>
            <div class="stat-card">
              <h3>Shift B</h3>
              <p style="font-size: 24px; font-weight: bold; color: #4388BC;">${
                totals.shiftB
              }</p>
            </div>
          </div>

          <div class="stats">
            <div class="stat-card">
              <h3>Minimum</h3>
              <p style="font-size: 20px; font-weight: bold; color: #ef4444;">${
                statistics.min
              }</p>
            </div>
            <div class="stat-card">
              <h3>Maximum</h3>
              <p style="font-size: 20px; font-weight: bold; color: #f59e0b;">${
                statistics.max
              }</p>
            </div>
            <div class="stat-card">
              <h3>Average</h3>
              <p style="font-size: 20px; font-weight: bold; color: #8b5cf6;">${
                statistics.avg
              }</p>
            </div>
          </div>

          <h3>Detailed Data</h3>
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>Total Calls</th>
                <th>Shift A</th>
                <th>Shift B</th>
              </tr>
            </thead>
            <tbody>
              ${chartData
                .map((item) => {
                  const period = formatTooltipLabel(item.time);
                  return `
                  <tr>
                    <td>${period}</td>
                    <td>${item.total}</td>
                    <td>${item.shiftA}</td>
                    <td>${item.shiftB}</td>
                  </tr>
                `;
                })
                .join("")}
            </tbody>
          </table>
        </body>
        </html>
      `;

      const blob = new Blob([htmlContent], { type: "text/html" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `calls-frequency-report-${dateRange.startDate}-to-${dateRange.endDate}.html`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Export failed:", error);
      alert("Export failed. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  const exportToExcel = async () => {
    if (user?.role !== "admin") return;

    setIsExporting(true);
    try {
      const headers = ["Period", "Total Calls", "Shift A", "Shift B"].join(",");

      const csvData = chartData
        .map((item) => {
          const period = formatTooltipLabel(item.time);
          return [period, item.total, item.shiftA, item.shiftB]
            .map((field) => `"${field}"`)
            .join(",");
        })
        .join("\n");

      const csvContent = headers + "\n" + csvData;
      const blob = new Blob([csvContent], { type: "text/csv" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `calls-frequency-data-${dateRange.startDate}-to-${dateRange.endDate}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Excel export failed:", error);
      alert("Excel export failed. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="w-full h-full bg-white p-6 rounded-xl shadow-lg">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 mb-1">
            Nurse Calls Frequency
          </h2>
          <p className="text-gray-600">
            Monitor call patterns and shift performance
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 mt-4 lg:mt-0">
          <div className="bg-blue-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Total Calls</div>
            <div className="text-xl font-bold text-blue-700">
              {totals.total}
            </div>
          </div>
          <div className="bg-green-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Shift A</div>
            <div className="text-xl font-bold text-green-600">
              {totals.shiftA}
            </div>
          </div>
          <div className="bg-sky-50 p-3 rounded-lg text-center min-w-[100px]">
            <div className="text-sm text-gray-600 font-medium">Shift B</div>
            <div className="text-xl font-bold text-sky-600">
              {totals.shiftB}
            </div>
          </div>
        </div>
      </div>

      {/* Enhanced Filters Section */}
      <div className="bg-gray-50 p-4 rounded-lg mb-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Date Range
            </label>
            <div className="flex flex-col gap-2">
              <select
                value={presetRange}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
              >
                {presetRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>

              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  value={dateRange.startDate}
                  onChange={(e) =>
                    handleDateChange("startDate", e.target.value)
                  }
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <input
                  type="datetime-local"
                  value={dateRange.endDate}
                  onChange={(e) => handleDateChange("endDate", e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Room Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Room
            </label>
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              {uniqueRooms.map((room) => (
                <option key={room} value={room}>
                  {room === "all" ? "All Rooms" : `Room ${room}`}
                </option>
              ))}
            </select>
          </div>

          {/* Incharge Filter (Manager & Admin only) */}
          {(user?.role === "manager" || user?.role === "admin") && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <User className="w-4 h-4 inline mr-1" />
                Shift Incharge
              </label>
              <select
                value={inchargeFilter}
                onChange={(e) => setInchargeFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {uniqueIncharges.map((incharge) => (
                  <option key={incharge} value={incharge}>
                    {incharge === "all" ? "All Incharges" : incharge}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Station Filter (Manager & Admin only) */}
          {(user?.role === "manager" || user?.role === "admin") && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Building className="w-4 h-4 inline mr-1" />
                Nursing Station
              </label>
              <select
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {uniqueStations.map((station) => (
                  <option key={station} value={station}>
                    {station === "all" ? "All Stations" : station}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* View Mode and Export Buttons */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              View Mode
            </label>
            <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
              {["Total", "Shift A", "Shift B"].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                    filter === f
                      ? "bg-white text-blue-600 shadow-sm"
                      : "text-gray-600 hover:text-gray-800"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={exportToPDF}
              disabled={isExporting || chartData.length === 0}
              className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {isExporting ? "Exporting..." : "PDF"}
            </button>

            {user?.role === "admin" && (
              <button
                onClick={exportToExcel}
                disabled={isExporting || chartData.length === 0}
                className="flex items-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
              >
                <Download className="w-4 h-4" />
                {isExporting ? "Exporting..." : "Excel"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Statistics Legend */}
      <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-3">Statistics</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
            <span className="text-red-700 font-medium">Minimum</span>
            <span className="text-red-900 font-bold text-lg">
              {statistics.min}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 bg-yellow-50 rounded-lg">
            <span className="text-yellow-700 font-medium">Maximum</span>
            <span className="text-yellow-900 font-bold text-lg">
              {statistics.max}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
            <span className="text-purple-700 font-medium">Average</span>
            <span className="text-purple-900 font-bold text-lg">
              {statistics.avg}
            </span>
          </div>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-gray-50 p-4 rounded-lg">
        <ResponsiveContainer width="100%" height={400}>
          <BarChart
            data={chartData}
            margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
            <XAxis
              dataKey="time"
              tickFormatter={formatXAxis}
              tick={{ fill: "#6b7280" }}
            />
            <YAxis tick={{ fill: "#6b7280" }} />
            <Tooltip
              formatter={customTooltipFormatter}
              labelFormatter={formatTooltipLabel}
              contentStyle={{
                borderRadius: "8px",
                border: "none",
                boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
              }}
            />
            <Legend
              verticalAlign="top"
              height={36}
              iconType="circle"
              iconSize={8}
            />

            {filter === "Total" ? (
              <>
                <Bar
                  dataKey="shiftA"
                  stackId="a"
                  fill="#10b981"
                  name="Shift A"
                  radius={[2, 2, 0, 0]}
                />
                <Bar
                  dataKey="shiftB"
                  stackId="a"
                  fill="#4388BC"
                  name="Shift B"
                  radius={[2, 2, 0, 0]}
                />
              </>
            ) : filter === "Shift A" ? (
              <Bar
                dataKey="shiftA"
                fill="#10b981"
                name="Shift A"
                radius={[2, 2, 0, 0]}
              />
            ) : (
              <Bar
                dataKey="shiftB"
                fill="#4388BC"
                name="Shift B"
                radius={[2, 2, 0, 0]}
              />
            )}

            <ReferenceLine
              y={statistics.avg}
              stroke="#ef4444"
              strokeDasharray="3 3"
              strokeWidth={1.5}
              label={{
                value: `Avg: ${statistics.avg}`,
                position: "right",
                fill: "#ef4444",
                fontSize: 12,
              }}
            />
          </BarChart>
        </ResponsiveContainer>

        <div className="mt-4 text-center text-sm text-gray-500">
          Average:{" "}
          <span className="text-red-500 font-medium">{statistics.avg}</span>{" "}
          total calls per period
          {roomFilter !== "all" && ` • Filtered by Room: ${roomFilter}`}
          {inchargeFilter !== "all" && ` • Incharge: ${inchargeFilter}`}
          {stationFilter !== "all" && ` • Station: ${stationFilter}`}
        </div>
      </div>
    </div>
  );
};

export default CallsFrequencyDashboard;
