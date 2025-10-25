import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  Calendar,
  Clock,
  TrendingUp,
  Activity,
  BarChart3,
  Download,
  Filter,
  User,
  Building,
} from "lucide-react";
import { hospitalData } from "./HospitalData";
import { useAuth } from "./AuthContext";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ReferenceLine,
  BarChart,
  Bar,
} from "recharts";

const ResponseTimeDashboard = ({ realTimeData = [] }) => {
  const { user } = useAuth();
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);

  const [dateRange, setDateRange] = useState({
    startDate: sevenDaysAgo.toISOString().slice(0, 16),
    endDate: today.toISOString().slice(0, 16),
  });

  const [presetRange, setPresetRange] = useState("last7d");
  const [responseTimeFilter, setResponseTimeFilter] = useState("all");
  const [roomFilter, setRoomFilter] = useState("all");
  const [inchargeFilter, setInchargeFilter] = useState("all");
  const [stationFilter, setStationFilter] = useState("all");
  const [chartType, setChartType] = useState("line");
  const [isExporting, setIsExporting] = useState(false);

  const presetRanges = [
    { label: "Last 7 Days", value: "last7d", days: 7 },
    { label: "Last 30 Days", value: "last30d", days: 30 },
    { label: "Last 24 Hours", value: "last24h", hours: 24 },
    { label: "Custom Range", value: "custom" },
  ];

  // Persistent data from localStorage with hospitalData as fallback
  const [persistentData, setPersistentData] = useState(() => {
    try {
      const saved = localStorage.getItem("hospitalCallData");
      return saved ? JSON.parse(saved) : hospitalData;
    } catch {
      return hospitalData;
    }
  });

  const realTimeDataRef = useRef([]);

  const responseTimeFilters = [
    { label: "All Responses", value: "all" },
    { label: "< 3 mins", value: "less3" },
    { label: "3-5 mins", value: "3to5" },
    { label: "5-10 mins", value: "5to10" },
    { label: "> 10 mins", value: "more10" },
  ];

  // Update localStorage when persistentData changes
  useEffect(() => {
    try {
      localStorage.setItem("hospitalCallData", JSON.stringify(persistentData));
    } catch (error) {
      console.warn("Could not save to localStorage:", error);
    }
  }, [persistentData]);

  // Process real-time data - FIXED: Added proper dependencies
  useEffect(() => {
    if (realTimeData && realTimeData.length > 0) {
      const newData = realTimeData
        .filter((item) => {
          return !realTimeDataRef.current.some(
            (existing) =>
              existing.device_id === item.device_id &&
              existing.timestamp === item.timestamp &&
              existing.event === item.event
          );
        })
        .map((item, index) => ({
          ...item,
          id: `rt_${Date.now()}_${index}`,
          timestamp: item.timestamp || new Date().toISOString(),
          logged_by:
            user?.role === "incharge" ? user.name : item.assigned_nurse,
        }));

      if (newData.length > 0) {
        realTimeDataRef.current = [...newData, ...realTimeDataRef.current];
        if (realTimeDataRef.current.length > 1000) {
          realTimeDataRef.current = realTimeDataRef.current.slice(0, 1000);
        }
      }
    }
  }, [realTimeData, user?.role, user?.name]); // FIXED: Added proper dependencies

  // Enhanced persistent data with logged_by
  const enhancedPersistentData = useMemo(() => {
    return persistentData.map((item) => ({
      ...item,
      logged_by: user?.role === "incharge" ? user.name : item.assigned_nurse,
    }));
  }, [persistentData, user]);

  const allData = [...realTimeDataRef.current, ...enhancedPersistentData];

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

  // Handle preset date range changes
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

  // Process data and generate chart data for response times - FIXED: Added proper data filtering
  const { chartData, statistics } = useMemo(() => {
    if (!dateRange.startDate || !dateRange.endDate) {
      return {
        chartData: [],
        statistics: {
          avgResponseTime: 0,
          avgShiftA: 0,
          avgShiftB: 0,
          totalResponses: 0,
          minResponse: 0,
          maxResponse: 0,
        },
      };
    }

    const startDate = new Date(dateRange.startDate);
    const endDate = new Date(dateRange.endDate);
    endDate.setHours(23, 59, 59, 999); // Include entire end date

    // Filter data within date range with all filters applied
    let filteredData = allData.filter((item) => {
      const itemDate = new Date(item.timestamp);
      const dateInRange = itemDate >= startDate && itemDate <= endDate;

      if (!dateInRange) return false;

      // Only include reset events with response times
      if (item.event !== "reset" || !item.response_time_seconds) return false;

      // Room filter
      if (roomFilter !== "all" && item.room_id !== roomFilter) {
        return false;
      }

      // Response time filter
      const responseMinutes = item.response_time_seconds / 60;
      switch (responseTimeFilter) {
        case "less3":
          if (responseMinutes >= 3) return false;
          break;
        case "3to5":
          if (responseMinutes < 3 || responseMinutes > 5) return false;
          break;
        case "5to10":
          if (responseMinutes <= 5 || responseMinutes > 10) return false;
          break;
        case "more10":
          if (responseMinutes <= 10) return false;
          break;
        default:
          break;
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

    console.log("Filtered data for response times:", filteredData.length); // Debug log

    // Calculate overall statistics
    const totalResponses = filteredData.length;
    const avgResponseTime =
      totalResponses > 0
        ? Number(
            (
              filteredData.reduce(
                (sum, item) => sum + item.response_time_seconds,
                0
              ) /
              totalResponses /
              60
            ).toFixed(1)
          )
        : 0;

    // Calculate shift-wise averages
    const shiftAData = filteredData.filter((item) => item.shift === "A");
    const shiftBData = filteredData.filter((item) => item.shift === "B");

    const avgShiftA =
      shiftAData.length > 0
        ? Number(
            (
              shiftAData.reduce(
                (sum, item) => sum + item.response_time_seconds,
                0
              ) /
              shiftAData.length /
              60
            ).toFixed(1)
          )
        : 0;

    const avgShiftB =
      shiftBData.length > 0
        ? Number(
            (
              shiftBData.reduce(
                (sum, item) => sum + item.response_time_seconds,
                0
              ) /
              shiftBData.length /
              60
            ).toFixed(1)
          )
        : 0;

    // Calculate min and max
    const responseTimes = filteredData.map(
      (item) => item.response_time_seconds / 60
    );
    const minResponse =
      responseTimes.length > 0
        ? Number(Math.min(...responseTimes).toFixed(1))
        : 0;
    const maxResponse =
      responseTimes.length > 0
        ? Number(Math.max(...responseTimes).toFixed(1))
        : 0;

    // Generate daily chart data
    const generateDailyData = () => {
      const dailyData = [];
      const current = new Date(startDate);
      current.setHours(0, 0, 0, 0);

      while (current <= endDate) {
        const dayStart = new Date(current);
        const dayEnd = new Date(current);
        dayEnd.setDate(dayEnd.getDate() + 1);

        const dayResponses = filteredData.filter((item) => {
          const itemDate = new Date(item.timestamp);
          return itemDate >= dayStart && itemDate < dayEnd;
        });

        // Calculate averages for the day
        const dayAvg =
          dayResponses.length > 0
            ? Number(
                (
                  dayResponses.reduce(
                    (sum, item) => sum + item.response_time_seconds,
                    0
                  ) /
                  dayResponses.length /
                  60
                ).toFixed(1)
              )
            : 0;

        const dayShiftA = dayResponses.filter((item) => item.shift === "A");
        const dayShiftB = dayResponses.filter((item) => item.shift === "B");

        const dayAvgA =
          dayShiftA.length > 0
            ? Number(
                (
                  dayShiftA.reduce(
                    (sum, item) => sum + item.response_time_seconds,
                    0
                  ) /
                  dayShiftA.length /
                  60
                ).toFixed(1)
              )
            : 0;

        const dayAvgB =
          dayShiftB.length > 0
            ? Number(
                (
                  dayShiftB.reduce(
                    (sum, item) => sum + item.response_time_seconds,
                    0
                  ) /
                  dayShiftB.length /
                  60
                ).toFixed(1)
              )
            : 0;

        dailyData.push({
          label: current.toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric",
          }),
          date: current.toISOString().split("T")[0],
          timestamp: current.getTime(),
          avgResponse: dayAvg,
          avgShiftA: dayAvgA,
          avgShiftB: dayAvgB,
          responseCount: dayResponses.length,
          shiftAResponses: dayShiftA.length,
          shiftBResponses: dayShiftB.length,
        });

        current.setDate(current.getDate() + 1);
      }

      return dailyData;
    };

    const chartData = generateDailyData();

    return {
      chartData,
      statistics: {
        avgResponseTime,
        avgShiftA,
        avgShiftB,
        totalResponses,
        minResponse,
        maxResponse,
      },
    };
  }, [
    allData,
    dateRange,
    responseTimeFilter,
    roomFilter,
    inchargeFilter,
    stationFilter,
    user?.role,
  ]); // FIXED: Added proper dependencies

  // Export functions
  const exportToPDF = async () => {
    setIsExporting(true);
    try {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Response Time Analysis Report</title>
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
            <h1>Response Time Analysis Report</h1>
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
            <p><strong>Response Time:</strong> ${
              responseTimeFilters.find((f) => f.value === responseTimeFilter)
                ?.label
            }</p>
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
              <h3>Avg Response Time</h3>
              <p style="font-size: 24px; font-weight: bold; color: #3b82f6;">${
                statistics.avgResponseTime
              }m</p>
            </div>
            <div class="stat-card">
              <h3>Shift A Avg</h3>
              <p style="font-size: 24px; font-weight: bold; color: #10b981;">${
                statistics.avgShiftA
              }m</p>
            </div>
            <div class="stat-card">
              <h3>Shift B Avg</h3>
              <p style="font-size: 24px; font-weight: bold; color: #4388BC;">${
                statistics.avgShiftB
              }m</p>
            </div>
          </div>

          <div class="stats">
            <div class="stat-card">
              <h3>Total Responses</h3>
              <p style="font-size: 24px; font-weight: bold; color: #8b5cf6;">${
                statistics.totalResponses
              }</p>
            </div>
            <div class="stat-card">
              <h3>Minimum</h3>
              <p style="font-size: 24px; font-weight: bold; color: #ef4444;">${
                statistics.minResponse
              }m</p>
            </div>
            <div class="stat-card">
              <h3>Maximum</h3>
              <p style="font-size: 24px; font-weight: bold; color: #f59e0b;">${
                statistics.maxResponse
              }m</p>
            </div>
          </div>

          <h3>Daily Response Time Data</h3>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Avg Response (m)</th>
                <th>Shift A Avg (m)</th>
                <th>Shift B Avg (m)</th>
                <th>Total Responses</th>
              </tr>
            </thead>
            <tbody>
              ${chartData
                .map(
                  (item) => `
                <tr>
                  <td>${item.label}</td>
                  <td>${item.avgResponse}</td>
                  <td>${item.avgShiftA}</td>
                  <td>${item.avgShiftB}</td>
                  <td>${item.responseCount}</td>
                </tr>
              `
                )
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
      link.download = `response-time-report-${dateRange.startDate}-to-${dateRange.endDate}.html`;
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
      const headers = [
        "Date",
        "Avg Response (m)",
        "Shift A Avg (m)",
        "Shift B Avg (m)",
        "Total Responses",
        "Shift A Count",
        "Shift B Count",
      ].join(",");

      const csvData = chartData
        .map((item) => {
          return [
            item.label,
            item.avgResponse,
            item.avgShiftA,
            item.avgShiftB,
            item.responseCount,
            item.shiftAResponses,
            item.shiftBResponses,
          ]
            .map((field) => `"${field}"`)
            .join(",");
        })
        .join("\n");

      const csvContent = headers + "\n" + csvData;
      const blob = new Blob([csvContent], { type: "text/csv" });
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = `response-time-data-${dateRange.startDate}-to-${dateRange.endDate}.csv`;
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

  const formatTooltip = (value, name) => {
    return [`${value}m`, name];
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm">Avg Response Time</p>
              <p className="text-3xl font-bold">{statistics.avgResponseTime}</p>
              <p className="text-blue-200 text-xs mt-1">minutes</p>
            </div>
            <Clock className="w-8 h-8 text-blue-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-green-500 to-emerald-500 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm">Shift A Avg Time</p>
              <p className="text-3xl font-bold">{statistics.avgShiftA}</p>
              <p className="text-green-200 text-xs mt-1">minutes</p>
            </div>
            <TrendingUp className="w-8 h-8 text-green-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm">Shift B Avg Time</p>
              <p className="text-3xl font-bold">{statistics.avgShiftB}</p>
              <p className="text-purple-200 text-xs mt-1">minutes</p>
            </div>
            <TrendingUp className="w-8 h-8 text-purple-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm">Total Responses</p>
              <p className="text-3xl font-bold">{statistics.totalResponses}</p>
              <p className="text-orange-200 text-xs mt-1">recorded</p>
            </div>
            <Activity className="w-8 h-8 text-orange-200" />
          </div>
        </div>
      </div>

      {/* Enhanced Filters Section with Date Range like Overview */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-semibold text-gray-800">
              Response Time Trends
            </h3>
            <p className="text-gray-600">
              Analyze response time patterns and performance
            </p>
          </div>
        </div>

        {/* Enhanced Date Range Selector like Overview */}
        <div className="bg-gray-50 p-4 rounded-lg mb-6">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            {/* Date Range */}
            <div className="lg:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date Range
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <select
                  value={presetRange}
                  onChange={(e) => handlePresetChange(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
                    onChange={(e) =>
                      handleDateChange("endDate", e.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Response Time Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Response Time
              </label>
              <select
                value={responseTimeFilter}
                onChange={(e) => setResponseTimeFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {responseTimeFilters.map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Room Filter */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Room
              </label>
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {uniqueRooms.map((room) => (
                  <option key={room} value={room}>
                    {room === "all" ? "All Rooms" : `Room ${room}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Chart Type */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Chart Type
              </label>
              <select
                value={chartType}
                onChange={(e) => setChartType(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="line">Line Chart</option>
                <option value="bar">Bar Chart</option>
              </select>
            </div>
          </div>

          {/* Manager & Admin Filters */}
          {(user?.role === "manager" || user?.role === "admin") && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
              {/* Incharge Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <User className="w-4 h-4 inline mr-1" />
                  Shift Incharge
                </label>
                <select
                  value={inchargeFilter}
                  onChange={(e) => setInchargeFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  {uniqueIncharges.map((incharge) => (
                    <option key={incharge} value={incharge}>
                      {incharge === "all" ? "All Incharges" : incharge}
                    </option>
                  ))}
                </select>
              </div>

              {/* Station Filter */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Building className="w-4 h-4 inline mr-1" />
                  Nursing Station
                </label>
                <select
                  value={stationFilter}
                  onChange={(e) => setStationFilter(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  {uniqueStations.map((station) => (
                    <option key={station} value={station}>
                      {station === "all" ? "All Stations" : station}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Export Buttons */}
          <div className="flex justify-end gap-2 mt-4">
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

        {/* Statistics Legend */}
        <div className="bg-gray-50 rounded-lg p-4 mb-6">
          <h4 className="text-lg font-semibold text-gray-800 mb-3">
            Response Time Statistics
          </h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">
                {statistics.avgResponseTime}m
              </div>
              <div className="text-sm text-gray-600">Overall Average</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-600">
                {statistics.minResponse}m
              </div>
              <div className="text-sm text-gray-600">Minimum</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-600">
                {statistics.maxResponse}m
              </div>
              <div className="text-sm text-gray-600">Maximum</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-600">
                {statistics.totalResponses}
              </div>
              <div className="text-sm text-gray-600">Total Responses</div>
            </div>
          </div>
        </div>

        {/* Chart */}
        <div className="mt-8">
          {chartData.length > 0 ? (
            <div className="space-y-4">
              <ResponsiveContainer width="100%" height={400}>
                {chartType === "line" ? (
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="label" tick={{ fill: "#6b7280" }} />
                    <YAxis
                      tick={{ fill: "#6b7280" }}
                      label={{
                        value: "Response Time (minutes)",
                        angle: -90,
                        position: "insideLeft",
                      }}
                    />
                    <Tooltip formatter={formatTooltip} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="avgResponse"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      name="Overall Average"
                      dot={{ fill: "#3b82f6", strokeWidth: 2 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgShiftA"
                      stroke="#10b981"
                      strokeWidth={2}
                      name="Shift A"
                      dot={{ fill: "#10b981", strokeWidth: 2 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="avgShiftB"
                      stroke="#4388BC"
                      strokeWidth={2}
                      name="Shift B"
                      dot={{ fill: "#4388BC", strokeWidth: 2 }}
                    />
                    <ReferenceLine
                      y={statistics.avgResponseTime}
                      stroke="#3b82f6"
                      strokeDasharray="3 3"
                      label="Overall Avg"
                    />
                  </LineChart>
                ) : (
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="label" tick={{ fill: "#6b7280" }} />
                    <YAxis
                      tick={{ fill: "#6b7280" }}
                      label={{
                        value: "Response Time (minutes)",
                        angle: -90,
                        position: "insideLeft",
                      }}
                    />
                    <Tooltip formatter={formatTooltip} />
                    <Legend />
                    <Bar
                      dataKey="avgResponse"
                      fill="#3b82f6"
                      name="Overall Average"
                    />
                    <Bar dataKey="avgShiftA" fill="#10b981" name="Shift A" />
                    <Bar dataKey="avgShiftB" fill="#4388BC" name="Shift B" />
                  </BarChart>
                )}
              </ResponsiveContainer>

              <div className="text-center text-sm text-gray-500">
                Showing {statistics.totalResponses} response
                {statistics.totalResponses !== 1 ? "s" : ""} across{" "}
                {chartData.length} day{chartData.length !== 1 ? "s" : ""}
                {roomFilter !== "all" && ` • Room: ${roomFilter}`}
                {responseTimeFilter !== "all" &&
                  ` • ${
                    responseTimeFilters.find(
                      (f) => f.value === responseTimeFilter
                    )?.label
                  }`}
                {inchargeFilter !== "all" && ` • Incharge: ${inchargeFilter}`}
                {stationFilter !== "all" && ` • Station: ${stationFilter}`}
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <BarChart3 className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <div className="text-gray-500 text-lg mb-2">
                No response time data available
              </div>
              <div className="text-gray-400 text-sm">
                {statistics.totalResponses === 0
                  ? "No reset events with response times found for the selected filters. Try adjusting your date range or filters."
                  : "Select a different date range or check your data source"}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResponseTimeDashboard;
