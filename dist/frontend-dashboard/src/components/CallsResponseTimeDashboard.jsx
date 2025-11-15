import React, { useState, useEffect, useMemo } from "react";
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
import {
  Download,
  User,
  Building,
  Clock,
  TrendingUp,
  Activity,
} from "lucide-react";
import { useAuth } from "./AuthContext";
import { hospitalData } from "./HospitalData";
import html2canvas from "html2canvas";

const ResponseTimeDashboard = ({ realTimeData = [] }) => {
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
    avgTotal: 0,
    avgMorning: 0,
    avgEvening: 0,
    avgNight: 0,
  });
  const [roomFilter, setRoomFilter] = useState("all");
  const [inchargeFilter, setInchargeFilter] = useState("all");
  const [stationFilter, setStationFilter] = useState("all");
  const [responseTimeFilter, setResponseTimeFilter] = useState("all");
  const [chartType, setChartType] = useState("line");

  const [isExporting, setIsExporting] = useState(false);

  // Combine hospital data and real-time data
  const allData = useMemo(() => {
    const combined = [...hospitalData, ...realTimeData];
    return combined.map((item) => ({
      ...item,
      logged_by: user?.role === "incharge" ? user.name : item.assigned_nurse,
    }));
  }, [realTimeData, user]);

  const responseTimeFilters = [
    { label: "All Responses", value: "all" },
    { label: "< 3 mins", value: "less3" },
    { label: "3-5 mins", value: "3to5" },
    { label: "5-10 mins", value: "5to10" },
    { label: "> 10 mins", value: "more10" },
  ];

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

    // Filter only RESET events with response times
    let filtered = allData.filter((item) => {
      const t = new Date(item.timestamp);
      const dateInRange = t >= start && t <= end;

      if (!dateInRange) return false;

      // Only count reset events with response times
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

    const aggregated = {};
    let totalMorning = 0;
    let totalEvening = 0;
    let totalNight = 0;
    let sumMorning = 0;
    let sumEvening = 0;
    let sumNight = 0;

    filtered.forEach((item) => {
      const t = new Date(item.timestamp);
      let key;
      if (bucket === "hourly") {
        key = t.toISOString().slice(0, 13) + ":00";
      } else {
        key = t.toISOString().slice(0, 10);
      }

      if (!aggregated[key]) {
        aggregated[key] = {
          time: key,
          morning: 0,
          evening: 0,
          night: 0,
          sumMorning: 0,
          sumEvening: 0,
          sumNight: 0,
          countMorning: 0,
          countEvening: 0,
          countNight: 0,
        };
      }

      const responseMinutes = item.response_time_seconds / 60;

      if (item.shift === "Morning") {
        aggregated[key].morning += responseMinutes;
        aggregated[key].sumMorning += responseMinutes;
        aggregated[key].countMorning += 1;
        totalMorning += responseMinutes;
        sumMorning += responseMinutes;
      } else if (item.shift === "Evening") {
        aggregated[key].evening += responseMinutes;
        aggregated[key].sumEvening += responseMinutes;
        aggregated[key].countEvening += 1;
        totalEvening += responseMinutes;
        sumEvening += responseMinutes;
      } else if (item.shift === "Night") {
        aggregated[key].night += responseMinutes;
        aggregated[key].sumNight += responseMinutes;
        aggregated[key].countNight += 1;
        totalNight += responseMinutes;
        sumNight += responseMinutes;
      }
    });

    // Calculate averages for each period
    const dataArr = Object.values(aggregated).map((d) => {
      const avgMorning =
        d.countMorning > 0
          ? Number((d.sumMorning / d.countMorning).toFixed(1))
          : 0;
      const avgEvening =
        d.countEvening > 0
          ? Number((d.sumEvening / d.countEvening).toFixed(1))
          : 0;
      const avgNight =
        d.countNight > 0 ? Number((d.sumNight / d.countNight).toFixed(1)) : 0;
      const totalAvg =
        (avgMorning + avgEvening + avgNight) /
        ([avgMorning, avgEvening, avgNight].filter((avg) => avg > 0).length ||
          1);

      return {
        ...d,
        avgMorning,
        avgEvening,
        avgNight,
        avgTotal: Number(totalAvg.toFixed(1)),
        totalResponses: d.countMorning + d.countEvening + d.countNight,
      };
    });

    dataArr.sort((a, b) => new Date(a.time) - new Date(b.time));

    // Calculate overall averages
    const countMorning = filtered.filter(
      (item) => item.shift === "Morning"
    ).length;
    const countEvening = filtered.filter(
      (item) => item.shift === "Evening"
    ).length;
    const countNight = filtered.filter((item) => item.shift === "Night").length;

    const avgMorning =
      countMorning > 0 ? Number((totalMorning / countMorning).toFixed(1)) : 0;
    const avgEvening =
      countEvening > 0 ? Number((totalEvening / countEvening).toFixed(1)) : 0;
    const avgNight =
      countNight > 0 ? Number((totalNight / countNight).toFixed(1)) : 0;
    const avgTotal =
      filtered.length > 0
        ? Number(
            (
              (totalMorning + totalEvening + totalNight) /
              filtered.length
            ).toFixed(1)
          )
        : 0;

    setChartData(dataArr);
    setTotals({
      total: filtered.length,
      morning: countMorning,
      evening: countEvening,
      night: countNight,
      avgTotal,
      avgMorning,
      avgEvening,
      avgNight,
    });
  }, [
    dateRange,
    roomFilter,
    inchargeFilter,
    stationFilter,
    responseTimeFilter,
    user,
    allData,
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

    const allValues = chartData.map((d) => d.avgTotal);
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

  const formatTooltipValue = (value, name) => {
    return [`${value}m`, name];
  };

  const customTooltipFormatter = (value, name) => {
    if (name === "avgMorning") return [value, "Morning Shift"];
    if (name === "avgEvening") return [value, "Evening Shift"];
    if (name === "avgNight") return [value, "Night Shift"];
    if (name === "avgTotal") return [value, "Total Average"];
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
        <title>Response Time Analysis Report</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
          .stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin: 20px 0; }
          .stat-card { background: #f8f9fa; padding: 15px; border-radius: 8px; text-align: center; border-left: 4px solid #3b82f6; }
          .avg-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin: 20px 0; }
          .avg-card { background: #f0f9ff; padding: 15px; border-radius: 8px; text-align: center; border-left: 4px solid #0ea5e9; }
          .filters { background: #e9ecef; padding: 15px; border-radius: 8px; margin: 20px 0; }
          .chart-container { margin: 30px 0; text-align: center; background: #f9fafb; padding: 20px; border-radius: 8px; }
          .chart-container img { max-width: 100%; height: auto; border: 1px solid #ddd; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
          th { background-color: #3b82f6; color: white; }
          tr:nth-child(even) { background-color: #f8f9fa; }
          @media print {
            .chart-container { page-break-inside: avoid; }
            table { page-break-inside: auto; }
            tr { page-break-inside: avoid; page-break-after: auto; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1 style="color: #3b82f6; margin: 0;">Response Time Analysis Report</h1>
          <p style="color: #666;">Generated by: ${user?.name} (${
        user?.role
      })</p>
          <p style="color: #666;">Date: ${new Date().toLocaleString()}</p>
        </div>
        
        <div class="filters">
          <h3 style="color: #333; margin-top: 0;">Filters Applied</h3>
          <p><strong>Date Range:</strong> ${new Date(
            dateRange.startDate
          ).toLocaleString()} - ${new Date(
        dateRange.endDate
      ).toLocaleString()}</p>
          <p><strong>View Mode:</strong> ${filter}</p>
          <p><strong>Chart Type:</strong> ${
            chartType === "line" ? "Line Chart" : "Bar Chart"
          }</p>
          ${
            responseTimeFilter !== "all"
              ? `<p><strong>Response Time Filter:</strong> ${
                  responseTimeFilters.find(
                    (f) => f.value === responseTimeFilter
                  )?.label || responseTimeFilter
                }</p>`
              : ""
          }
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
            <h3 style="margin: 0 0 10px 0; color: #333;">Total Responses</h3>
            <p style="font-size: 28px; font-weight: bold; color: #3b82f6; margin: 0;">${
              totals.total
            }</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">All shifts combined</p>
          </div>
          <div class="stat-card" style="border-left-color: #10b981;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Morning Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #10b981; margin: 0;">${
              totals.morning
            }</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">08:30 AM - 02:30 PM</p>
          </div>
          <div class="stat-card" style="border-left-color: #EB9605;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Evening Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #EB9605; margin: 0;">${
              totals.evening
            }</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">02:30 PM - 08:30 PM</p>
          </div>
          <div class="stat-card" style="border-left-color: #8b5cf6;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Night Shift</h3>
            <p style="font-size: 28px; font-weight: bold; color: #8b5cf6; margin: 0;">${
              totals.night
            }</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">08:30 PM - 08:30 AM</p>
          </div>
        </div>

        <div class="avg-stats">
          <div class="avg-card">
            <h3 style="margin: 0 0 10px 0; color: #333;">Avg Response Time</h3>
            <p style="font-size: 28px; font-weight: bold; color: #3b82f6; margin: 0;">${
              totals.avgTotal
            }m</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">Overall average</p>
          </div>
          <div class="avg-card" style="border-left-color: #10b981;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Morning Avg</h3>
            <p style="font-size: 28px; font-weight: bold; color: #10b981; margin: 0;">${
              totals.avgMorning
            }m</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">Morning shift average</p>
          </div>
          <div class="avg-card" style="border-left-color: #EB9605;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Evening Avg</h3>
            <p style="font-size: 28px; font-weight: bold; color: #EB9605; margin: 0;">${
              totals.avgEvening
            }m</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">Evening shift average</p>
          </div>
          <div class="avg-card" style="border-left-color: #8b5cf6;">
            <h3 style="margin: 0 0 10px 0; color: #333;">Night Avg</h3>
            <p style="font-size: 28px; font-weight: bold; color: #8b5cf6; margin: 0;">${
              totals.avgNight
            }m</p>
            <p style="font-size: 12px; color: #666; margin-top: 5px;">Night shift average</p>
          </div>
        </div>

        ${
          chartImageUrl
            ? `
        <div class="chart-container">
          <h3 style="color: #333; margin-top: 0;">Response Time Analysis Chart</h3>
          <img src="${chartImageUrl}" alt="Response Time Analysis Chart" />
          <p style="color: #666; margin-top: 10px; font-size: 14px;">
            Average: <span style="color: #ef4444; font-weight: bold;">${
              statistics.avg
            }m</span> response time per period
            ${roomFilter !== "all" ? ` • Filtered by Room: ${roomFilter}` : ""}
            ${inchargeFilter !== "all" ? ` • Incharge: ${inchargeFilter}` : ""}
            ${stationFilter !== "all" ? ` • Ward: ${stationFilter}` : ""}
          </p>
        </div>
        `
            : ""
        }

        <h3>Detailed Response Time Data</h3>
        <table>
          <thead>
            <tr>
              <th>Period</th>
              <th>Avg Response (m)</th>
              <th>Morning Avg (m)</th>
              <th>Evening Avg (m)</th>
              <th>Night Avg (m)</th>
              <th>Total Responses</th>
            </tr>
          </thead>
          <tbody>
            ${chartData
              .map((item) => {
                const period = formatTooltipLabel(item.time);
                return `
              <tr>
                <td>${period}</td>
                <td><strong>${item.avgTotal}</strong></td>
                <td>${item.avgMorning || "-"}</td>
                <td>${item.avgEvening || "-"}</td>
                <td>${item.avgNight || "-"}</td>
                <td>${item.totalResponses}</td>
              </tr>
            `;
              })
              .join("")}
          </tbody>
        </table>

        <div style="margin-top: 30px; padding: 15px; background: #fff3cd; border-left: 4px solid #ffc107; border-radius: 4px;">
          <h4 style="margin: 0 0 10px 0; color: #856404;">Performance Summary</h4>
          <ul style="margin: 0; padding-left: 20px; color: #856404;">
            <li>Total responses analyzed: <strong>${totals.total}</strong></li>
            <li>Overall average response time: <strong>${
              totals.avgTotal
            } minutes</strong></li>
            <li>Best performing shift: <strong>${
              totals.avgMorning <= totals.avgEvening &&
              totals.avgMorning <= totals.avgNight &&
              totals.morning > 0
                ? "Morning"
                : totals.avgEvening <= totals.avgNight && totals.evening > 0
                ? "Evening"
                : totals.night > 0
                ? "Night"
                : "N/A"
            }</strong></li>
            <li>Chart type: <strong>${
              chartType === "line" ? "Line Chart" : "Bar Chart"
            }</strong></li>
          </ul>
        </div>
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

  const renderCustomBar = (props) => {
    const { x, y, width, height, value } = props;
    return (
      <g>
        <rect x={x} y={y} width={width} height={height} fill={props.fill} />
        {height > 20 && (
          <text
            x={x + width / 2}
            y={y + height / 2}
            textAnchor="middle"
            fill="#fff"
            fontSize={12}
            fontWeight="bold"
            dy={4}
          >
            {value}m
          </text>
        )}
      </g>
    );
  };

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">
                Avg Response Time
              </p>
              <p className="text-2xl font-bold mt-1">{totals.avgTotal}m</p>
              <p className="text-blue-200 text-xs mt-2">All shifts combined</p>
            </div>
            <Clock className="w-8 h-8 text-blue-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-green-500 to-emerald-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">
                Morning Shift Avg
              </p>
              <p className="text-2xl font-bold mt-1">{totals.avgMorning}m</p>
              <p className="text-green-200 text-xs mt-2">08:30 AM - 02:30 PM</p>
            </div>
            <TrendingUp className="w-8 h-8 text-green-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm font-medium">
                Evening Shift Avg
              </p>
              <p className="text-2xl font-bold mt-1">{totals.avgEvening}m</p>
              <p className="text-orange-200 text-xs mt-2">
                02:30 PM - 08:30 PM
              </p>
            </div>
            <TrendingUp className="w-8 h-8 text-orange-200" />
          </div>
        </div>

        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm font-medium">
                Night Shift Avg
              </p>
              <p className="text-2xl font-bold mt-1">{totals.avgNight}m</p>
              <p className="text-purple-200 text-xs mt-2">
                08:30 PM - 08:30 AM
              </p>
            </div>
            <TrendingUp className="w-8 h-8 text-purple-200" />
          </div>
        </div>
      </div>

      {/* Filters Section */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-1">
              Response Time Analysis
            </h3>
            <p className="text-gray-600">
              Monitor response time performance across different shifts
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

          {/* Response Time Filter */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Response Time
            </label>
            <select
              value={responseTimeFilter}
              onChange={(e) => setResponseTimeFilter(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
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
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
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
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
            >
              <option value="line">Line Chart</option>
              <option value="bar">Bar Chart</option>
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
        </div>

        {/* Ward Filter (Manager & Admin only) */}
        {(user?.role === "manager" || user?.role === "admin") && (
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Building className="w-4 h-4 inline mr-1" />
              Ward
            </label>
            <select
              value={stationFilter}
              onChange={(e) => setStationFilter(e.target.value)}
              className="w-67 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
            >
              {uniqueStations.map((station) => (
                <option key={station} value={station}>
                  {station === "all" ? "All Wards" : station}
                </option>
              ))}
            </select>
          </div>
        )}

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
                    ? "bg-white text-[#3b82f6] shadow-sm"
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
          {chartData.length > 0 ? (
            <>
              <ResponsiveContainer width="100%" height={400}>
                {chartType === "line" ? (
                  <LineChart
                    data={chartData}
                    margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis
                      dataKey="time"
                      tickFormatter={formatXAxis}
                      tick={{ fill: "#6b7280" }}
                    />
                    <YAxis
                      tick={{ fill: "#6b7280" }}
                      label={{
                        value: "Response Time (minutes)",
                        angle: -90,
                        position: "insideLeft",
                      }}
                    />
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

                    {filter === "Total" && (
                      <Line
                        type="monotone"
                        dataKey="avgTotal"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        name="Total Average"
                        dot={{ fill: "#3b82f6", strokeWidth: 2 }}
                      />
                    )}
                    {filter === "Total" || filter === "Morning" ? (
                      <Line
                        type="monotone"
                        dataKey="avgMorning"
                        stroke="#10b981"
                        strokeWidth={2}
                        name="Morning Shift"
                        dot={{ fill: "#10b981", strokeWidth: 2 }}
                      />
                    ) : null}
                    {filter === "Total" || filter === "Evening" ? (
                      <Line
                        type="monotone"
                        dataKey="avgEvening"
                        stroke="#EB9605"
                        strokeWidth={2}
                        name="Evening Shift"
                        dot={{ fill: "#EB9605", strokeWidth: 2 }}
                      />
                    ) : null}
                    {filter === "Total" || filter === "Night" ? (
                      <Line
                        type="monotone"
                        dataKey="avgNight"
                        stroke="#8b5cf6"
                        strokeWidth={2}
                        name="Night Shift"
                        dot={{ fill: "#8b5cf6", strokeWidth: 2 }}
                      />
                    ) : null}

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
                  </LineChart>
                ) : (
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
                    <YAxis
                      tick={{ fill: "#6b7280" }}
                      label={{
                        value: "Response Time (minutes)",
                        angle: -90,
                        position: "insideLeft",
                      }}
                    />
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
                          dataKey="avgMorning"
                          fill="#10b981"
                          name="Morning Shift"
                          radius={[2, 2, 0, 0]}
                          shape={renderCustomBar}
                        />
                        <Bar
                          dataKey="avgEvening"
                          fill="#EB9605"
                          name="Evening Shift"
                          radius={[2, 2, 0, 0]}
                          shape={renderCustomBar}
                        />
                        <Bar
                          dataKey="avgNight"
                          fill="#8b5cf6"
                          name="Night Shift"
                          radius={[2, 2, 0, 0]}
                          shape={renderCustomBar}
                        />
                      </>
                    ) : filter === "Morning" ? (
                      <Bar
                        dataKey="avgMorning"
                        fill="#10b981"
                        name="Morning Shift"
                        radius={[2, 2, 0, 0]}
                        shape={renderCustomBar}
                      />
                    ) : filter === "Evening" ? (
                      <Bar
                        dataKey="avgEvening"
                        fill="#EB9605"
                        name="Evening Shift"
                        radius={[2, 2, 0, 0]}
                        shape={renderCustomBar}
                      />
                    ) : (
                      <Bar
                        dataKey="avgNight"
                        fill="#8b5cf6"
                        name="Night Shift"
                        radius={[2, 2, 0, 0]}
                        shape={renderCustomBar}
                      />
                    )}

                    <ReferenceLine
                      y={statistics.avg}
                      stroke="#ef4444"
                      strokeDasharray="3 3"
                      strokeWidth={1.5}
                      label={{
                        value: `Avg`,
                        position: "right",
                        fill: "#ef4444",
                        fontSize: 12,
                      }}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>

              <div className="mt-4 text-center text-sm text-gray-500">
                Average:{" "}
                <span className="text-red-500 font-medium">
                  {statistics.avg}m
                </span>{" "}
                response time per period
                {roomFilter !== "all" && ` • Filtered by Room: ${roomFilter}`}
                {inchargeFilter !== "all" && ` • Incharge: ${inchargeFilter}`}
                {stationFilter !== "all" && ` • Ward: ${stationFilter}`}
              </div>
            </>
          ) : (
            <div className="text-center py-12">
              <Activity className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <div className="text-gray-500 text-lg mb-2">
                No response time data available
              </div>
              <div className="text-gray-400 text-sm">
                No reset events with response times found for the selected
                filters.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ResponseTimeDashboard;
