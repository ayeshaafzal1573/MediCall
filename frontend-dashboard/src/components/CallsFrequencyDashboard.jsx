import React, { useState, useEffect, useMemo } from "react";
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
import { Download, User, Building } from "lucide-react";
import { useAuth } from "./AuthContext";
import { hospitalData } from "./HospitalData";
import html2canvas from "html2canvas";

const CallsFrequencyDashboard = ({ realTimeData = [] }) => {
  const { user } = useAuth();
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);

  const [presetRange, setPresetRange] = useState("last7d");
  const presetRanges = [
    { label: "Last 7 Days", value: "last7d", days: 7 },
    { label: "Last 30 Days", value: "last30d", days: 30 },
    { label: "Last 90 Days", value: "last90d", days: 90 },
    { label: "Custom Range", value: "custom" },
  ];
  const [dateRange, setDateRange] = useState({
    startDate: sevenDaysAgo.toISOString().slice(0, 16),
    endDate: today.toISOString().slice(0, 16),
  });

  const [filter, setFilter] = useState("Total");
  const [chartData, setChartData] = useState([]);
  const [totals, setTotals] = useState({
    total: 0,
    morning: 0,
    evening: 0,
    night: 0,
  });
  const [roomFilter, setRoomFilter] = useState("all");
  const [inchargeFilter, setInchargeFilter] = useState("all");
  const [stationFilter, setStationFilter] = useState("all");
  const [isExporting, setIsExporting] = useState(false);

  // Combine hospital data and real-time data
  const allData = useMemo(() => {
    const combined = [...hospitalData, ...realTimeData];
    return combined.map((item) => ({
      ...item,
      logged_by: user?.role === "incharge" ? user.name : item.assigned_nurse,
    }));
  }, [realTimeData, user]);

  // Get unique values for filters
  const { uniqueRooms, uniqueIncharges, uniqueStations } = useMemo(() => {
    const rooms = [...new Set(allData.map((item) => item.room_id))].sort();
    const incharges = [
      ...new Set(allData.map((item) => item.logged_by || item.assigned_nurse)),
    ].sort();
    const stations = [...new Set(allData.map((item) => item.station))].sort();

    return {
      uniqueRooms: ["all", ...rooms],
      uniqueIncharges: ["all", ...incharges],
      uniqueStations: ["all", ...stations],
    };
  }, [allData]);

  useEffect(() => {
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);

    const diffHours = (end - start) / 36e5;
    const bucket = diffHours <= 24 ? "hourly" : "daily";

    // Filter only CALL events (not reset)
    let filtered = allData.filter((item) => {
      const t = new Date(item.timestamp);
      const dateInRange = t >= start && t <= end;

      if (!dateInRange) return false;

      // Only count call events for frequency
      if (item.event !== "call") return false;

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
    let totalMorning = 0;
    let totalEvening = 0;
    let totalNight = 0;

    filtered.forEach((item) => {
      const t = new Date(item.timestamp);
      let key;

      // Create proper time buckets
      if (bucket === "hourly") {
        // For hourly, group by hour
        const hourDate = new Date(t);
        hourDate.setMinutes(0, 0, 0);
        key = hourDate.toISOString();
      } else {
        // For daily, group by date (start of day)
        const dayDate = new Date(t);
        dayDate.setHours(0, 0, 0, 0);
        key = dayDate.toISOString();
      }

      if (!aggregated[key]) {
        aggregated[key] = {
          time: key,
          morning: 0,
          evening: 0,
          night: 0,
          total: 0,
        };
      }

      // Count by shift
      if (item.shift === "Morning") {
        aggregated[key].morning += 1;
        totalMorning += 1;
      } else if (item.shift === "Evening") {
        aggregated[key].evening += 1;
        totalEvening += 1;
      } else if (item.shift === "Night") {
        aggregated[key].night += 1;
        totalNight += 1;
      }

      aggregated[key].total =
        aggregated[key].morning +
        aggregated[key].evening +
        aggregated[key].night;
    });

    // Convert to array and sort by time
    const dataArr = Object.values(aggregated);
    dataArr.sort((a, b) => new Date(a.time) - new Date(b.time));

    // Format the time labels for display
    const formattedData = dataArr.map((item) => {
      const date = new Date(item.time);
      let label;

      if (bucket === "hourly") {
        label = date.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        });
      } else {
        label = date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        });
      }

      return {
        ...item,
        label: label,
        displayTime: item.time,
      };
    });

    setChartData(formattedData);
    setTotals({
      total: totalMorning + totalEvening + totalNight,
      morning: totalMorning,
      evening: totalEvening,
      night: totalNight,
    });
  }, [dateRange, roomFilter, inchargeFilter, stationFilter, user, allData]);

  const handlePresetChange = (presetValue) => {
    setPresetRange(presetValue);

    if (presetValue === "custom") return;

    const newEnd = new Date();
    const newStart = new Date();

    if (presetValue === "last7d") {
      newStart.setDate(newEnd.getDate() - 7);
    } else if (presetValue === "last30d") {
      newStart.setDate(newEnd.getDate() - 30);
    } else if (presetValue === "last90d") {
      newStart.setDate(newEnd.getDate() - 90);
    }

    setDateRange({
      startDate: newStart.toISOString().slice(0, 16),
      endDate: newEnd.toISOString().slice(0, 16),
    });
  };

  const handleDateChange = (field, value) => {
    const newDateRange = { ...dateRange, [field]: value };
    setDateRange(newDateRange);
    setPresetRange("custom"); // Add this line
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
    // tickItem is now the label we formatted
    return tickItem;
  };

  const formatTooltipLabel = (label) => {
    // Find the original data item to get the full date
    const dataItem = chartData.find((item) => item.label === label);
    if (!dataItem) return label;

    const date = new Date(dataItem.displayTime);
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
    if (name === "morning") return [value, "Morning Shift"];
    if (name === "evening") return [value, "Evening Shift"];
    if (name === "night") return [value, "Night Shift"];
    return [value, name];
  };

  const exportToPDF = async () => {
    setIsExporting(true);
    try {
      // Capture the chart as an image
      const chartElement = document.querySelector(".recharts-wrapper");
      let chartImageUrl = "";

      if (chartElement) {
        const canvas = await html2canvas(chartElement, {
          scale: 2,
          backgroundColor: "#f9fafb",
          logging: false,
        });
        chartImageUrl = canvas.toDataURL("image/png");
      }

      const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Nurse Calls Frequency Report</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
          .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin: 20px 0; }
          .stat-card { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; border-left: 4px solid #0D5A96; }
          .filters { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 20px 0; }
          .chart-container { margin: 30px 0; text-align: center; }
          .chart-container img { max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 8px; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
          th { background-color: #0D5A96; color: white; }
          @media print {
            .chart-container { page-break-inside: avoid; }
            table { page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1 style="color: #0D5A96; margin: 0;">Nurse Calls Frequency Report</h1>
          <p style="color: #666;">Generated by: ${user?.name} (${
        user?.role
      })</p>
          <p style="color: #666;">Date: ${new Date().toLocaleString()}</p>
        </div>
        
        <div class="filters">
          <h3 style="color: #333; margin-top: 0;">Filters Applied</h3>
          <p><strong>Date Range:</strong> ${new Date(
            dateRange.startDate
          ).toLocaleDateString()} - ${new Date(
        dateRange.endDate
      ).toLocaleDateString()}</p>
          <p><strong>View Mode:</strong> ${filter}</p>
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
              ? `<p><strong>Ward:</strong> ${stationFilter}</p>`
              : ""
          }
        </div>

        <div class="stats">
          <div class="stat-card">
            <h3 style="margin: 0 0 10px 0; color: #333;">Total Calls</h3>
            <p style="font-size: 28px; font-weight: bold; color: #0D5A96; margin: 0;">${
              totals.total
            }</p>
          </div>
          <div class="stat-card">
            <h3 style="margin: 0 0 10px 0; color: #333;">Morning Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #10b981; margin: 0;">${
              totals.morning
            }</p>
          </div>
          <div class="stat-card">
            <h3 style="margin: 0 0 10px 0; color: #333;">Evening Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #EB9605; margin: 0;">${
              totals.evening
            }</p>
          </div>
          <div class="stat-card">
            <h3 style="margin: 0 0 10px 0; color: #333;">Night Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #8b5cf6; margin: 0;">${
              totals.night
            }</p>
          </div>
        </div>

        ${
          chartImageUrl
            ? `
        <div class="chart-container">
          <h3 style="color: #333;">Calls Frequency Chart</h3>
          <img src="${chartImageUrl}" alt="Calls Frequency Chart" />
          <p style="color: #666; margin-top: 10px; font-size: 14px;">
            Average: <span style="color: #ef4444; font-weight: bold;">${
              statistics.avg
            }</span> total calls per period
            ${roomFilter !== "all" ? ` • Filtered by Room: ${roomFilter}` : ""}
            ${inchargeFilter !== "all" ? ` • Incharge: ${inchargeFilter}` : ""}
            ${stationFilter !== "all" ? ` • Ward: ${stationFilter}` : ""}
          </p>
        </div>
        `
            : ""
        }

        <h3>Detailed Data</h3>
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Total Calls</th>
              <th>Morning Shift</th>
              <th>Evening Shift</th>
              <th>Night Shift</th>
            </tr>
          </thead>
          <tbody>
            ${chartData
              .map((item) => {
                const period = formatTooltipLabel(item.label);
                return `
              <tr>
                <td>${period}</td>
                <td>${item.total}</td>
                <td>${item.morning}</td>
                <td>${item.evening}</td>
                <td>${item.night}</td>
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

  const renderCustomBar = (props) => {
    const { x, y, width, height, value, dataKey, index } = props;

    // Get the total value for this data point
    const dataItem = chartData[index];
    const totalValue = dataItem?.total || 0;

    // Only show text for the top bar in the stack (Night shift) with TOTAL value, or when viewing individual shifts
    const shouldShowLabel =
      (filter === "Total" && dataKey === "night" && totalValue > 0) ||
      (filter !== "Total" && value > 0 && height > 15);

    // Use total value for stacked view, individual value for single shift view
    const displayValue = filter === "Total" ? totalValue : value;

    if (shouldShowLabel) {
      return (
        <g>
          <rect x={x} y={y} width={width} height={height} fill={props.fill} />
          <text
            x={x + width / 2}
            y={y - 8} // Position above the bar
            textAnchor="middle"
            fill="#0D5A96" // Dark color
            fontSize={14}
            fontWeight="bold"
            style={{ pointerEvents: "none" }}
          >
            {displayValue}
          </text>
        </g>
      );
    }

    return <rect x={x} y={y} width={width} height={height} fill={props.fill} />;
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">Total Calls</p>
              <p className="text-2xl font-bold mt-1">{totals.total}</p>
              <p className="text-blue-200 text-xs mt-2">All shifts combined</p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-green-500 to-emerald-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">
                Morning Shift
              </p>
              <p className="text-2xl font-bold mt-1">{totals.morning}</p>
              <p className="text-green-200 text-xs mt-2">08:30 AM - 02:30 PM</p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm font-medium">
                Evening Shift
              </p>
              <p className="text-2xl font-bold mt-1">{totals.evening}</p>
              <p className="text-orange-200 text-xs mt-2">
                02:30 PM - 08:30 PM
              </p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm font-medium">Night Shift</p>
              <p className="text-2xl font-bold mt-1">{totals.night}</p>
              <p className="text-purple-200 text-xs mt-2">
                08:30 PM - 08:30 AM
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-1">
              Calls Frequency Analysis
            </h3>
            <p className="text-gray-600">
              Monitor call patterns across different shifts
            </p>
          </div>

          <div className="flex items-end gap-2">
            <button
              onClick={exportToPDF}
              disabled={isExporting || chartData.length === 0}
              className="flex items-center gap-2 bg-[#0D5A96] hover:bg-[#0a4a7a] disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              <Download className="w-4 h-4" />
              {isExporting ? "Exporting..." : "Export PDF"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 mb-6">
          {/* Date Range */}
          <div className="lg:col-span-3">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Date Range
            </label>
            <div className="flex flex-col xl:flex-row gap-2">
              <select
                value={presetRange}
                onChange={(e) => handlePresetChange(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
              >
                {presetRanges.map((range) => (
                  <option key={range.value} value={range.value}>
                    {range.label}
                  </option>
                ))}
              </select>

              <div className="flex flex-col sm:flex-row gap-2 flex-1">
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
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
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
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
              >
                {uniqueIncharges.map((incharge) => (
                  <option key={incharge} value={incharge}>
                    {incharge === "all" ? "All Incharges" : incharge}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Ward Filter (Manager & Admin only) */}
          {(user?.role === "manager" || user?.role === "admin") && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                <Building className="w-4 h-4 inline mr-1" />
                Ward
              </label>
              <select
                value={stationFilter}
                onChange={(e) => setStationFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
              >
                {uniqueStations.map((station) => (
                  <option key={station} value={station}>
                    {station === "all" ? "All Wards" : station}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* View Mode */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            View Mode
          </label>
          <div className="flex gap-1 bg-gray-100 p-1 rounded-lg">
            {["Total", "Morning", "Evening", "Night"].map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-all duration-200 cursor-pointer ${
                  filter === f
                    ? "bg-white text-[#0D5A96] shadow-sm"
                    : "text-gray-600 hover:text-gray-800"
                }`}
              >
                {f}
              </button>
            ))}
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
              <XAxis dataKey="label" tick={{ fill: "#6b7280" }} />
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
                    dataKey="morning"
                    stackId="a"
                    fill="#10b981"
                    name="Morning Shift"
                    radius={[2, 2, 0, 0]}
                    shape={renderCustomBar}
                  />
                  <Bar
                    dataKey="evening"
                    stackId="a"
                    fill="#EB9605"
                    name="Evening Shift"
                    radius={[2, 2, 0, 0]}
                    shape={renderCustomBar}
                  />
                  <Bar
                    dataKey="night"
                    stackId="a"
                    fill="#8b5cf6"
                    name="Night Shift"
                    radius={[2, 2, 0, 0]}
                    shape={renderCustomBar}
                  />
                </>
              ) : filter === "Morning" ? (
                <Bar
                  dataKey="morning"
                  fill="#10b981"
                  name="Morning Shift"
                  radius={[2, 2, 0, 0]}
                  shape={renderCustomBar}
                />
              ) : filter === "Evening" ? (
                <Bar
                  dataKey="evening"
                  fill="#EB9605"
                  name="Evening Shift"
                  radius={[2, 2, 0, 0]}
                  shape={renderCustomBar}
                />
              ) : (
                <Bar
                  dataKey="night"
                  fill="#8b5cf6"
                  name="Night Shift"
                  radius={[2, 2, 0, 0]}
                  shape={renderCustomBar}
                />
              )}

              <ReferenceLine
                y={statistics.avg}
                stroke="#ef4444"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `Avg`,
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
            {stationFilter !== "all" && ` • Ward: ${stationFilter}`}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CallsFrequencyDashboard;
