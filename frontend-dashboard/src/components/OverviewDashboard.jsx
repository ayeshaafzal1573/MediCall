import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
} from "react";
import {
  Bell,
  Clock,
  Download,
  Calendar,
  Filter,
  ChevronDown,
  TrendingUp,
  Activity,
  User,
  AlertCircle,
} from "lucide-react";
import { hospitalData } from "./HospitalData";
import { useAuth } from "./AuthContext";

const OverviewDashboard = ({ realTimeData = [] }) => {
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

  const [presetRange, setPresetRange] = useState("last7d");
  const [sortOrder, setSortOrder] = useState("latest");
  const [filteredData, setFilteredData] = useState([]);
  const [showSortDropdown, setShowSortDropdown] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [responseTimeFilter, setResponseTimeFilter] = useState("all");
  const [roomFilter, setRoomFilter] = useState("all");

  const [persistentData, setPersistentData] = useState(() => {
    try {
      const saved = localStorage.getItem("hospitalCallData");
      return saved ? JSON.parse(saved) : hospitalData;
    } catch {
      return hospitalData;
    }
  });

  const realTimeDataRef = useRef([]);

  const presetRanges = [
    { label: "Last 7 Days", value: "last7d", days: 7 },
    { label: "Last 30 Days", value: "last30d", days: 30 },
    { label: "Last 24 Hours", value: "last24h", hours: 24 },
    { label: "Custom Range", value: "custom" },
  ];

  const responseTimeFilters = [
    { label: "All Responses", value: "all" },
    { label: "< 3 mins", value: "less3" },
    { label: "3-5 mins", value: "3to5" },
    { label: "5-10 mins", value: "5to10" },
    { label: "> 10 mins", value: "more10" },
  ];

  // Get unique rooms for filter
  const uniqueRooms = useMemo(() => {
    const rooms = [
      ...new Set(persistentData.map((item) => item.room_id)),
    ].sort();
    return ["all", ...rooms];
  }, [persistentData]);

  // Get current shift (A: 8 AM - 7:59 PM, B: 8 PM - 7:59 AM)
  const getCurrentShift = useCallback(() => {
    const currentHour = new Date().getHours();
    return currentHour >= 8 && currentHour < 20 ? "A" : "B";
  }, []);

  // Get shift start time
  const getShiftStartTime = useCallback(() => {
    const now = new Date();
    const currentHour = now.getHours();
    const shiftStart = new Date(now);

    if (currentHour >= 8 && currentHour < 20) {
      // Shift A: 8:00 AM to 7:59 PM
      shiftStart.setHours(8, 0, 0, 0);
    } else {
      // Shift B: 8:00 PM to 7:59 AM
      if (currentHour >= 20) {
        // After 8 PM today
        shiftStart.setHours(20, 0, 0, 0);
      } else {
        // Before 8 AM (midnight to 7:59 AM) - shift started yesterday at 8 PM
        shiftStart.setDate(shiftStart.getDate() - 1);
        shiftStart.setHours(20, 0, 0, 0);
      }
    }
    return shiftStart;
  }, []);

  // Update localStorage when persistentData changes
  useEffect(() => {
    try {
      localStorage.setItem("hospitalCallData", JSON.stringify(persistentData));
    } catch (error) {
      console.warn("Could not save to localStorage:", error);
    }
  }, [persistentData]);

  // Process real-time data - FIXED: Stable dependencies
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
  }, [realTimeData, user?.role, user?.name]); // FIXED: Stable dependencies

  // Add logged_by to persistent data for incharge users
  const enhancedPersistentData = useMemo(() => {
    return persistentData.map((item) => ({
      ...item,
      logged_by: user?.role === "incharge" ? user.name : item.assigned_nurse,
    }));
  }, [persistentData, user?.role, user?.name]); // FIXED: Stable dependencies

  const allData = [...realTimeDataRef.current, ...enhancedPersistentData];

  // Filter and sort data based on filters - FIXED: Added proper dependencies
  useEffect(() => {
    const start = new Date(dateRange.startDate);
    const end = new Date(dateRange.endDate);
    end.setHours(23, 59, 59, 999);

    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    if (start < oneYearAgo) {
      setFilteredData([]);
      return;
    }

    let filtered = allData.filter((item) => {
      const itemDate = new Date(item.timestamp);
      const dateInRange = itemDate >= start && itemDate <= end;

      if (!dateInRange) return false;

      // Room filter
      if (roomFilter !== "all" && item.room_id !== roomFilter) {
        return false;
      }

      // Response time filter (only for reset events)
      if (item.event === "reset" && item.response_time_seconds) {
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
      }

      return true;
    });

    // Sort data
    if (sortOrder === "response_time") {
      filtered = filtered.sort((a, b) => {
        const aTime = a.response_time_seconds || Infinity;
        const bTime = b.response_time_seconds || Infinity;
        return aTime - bTime;
      });
    } else {
      filtered = filtered.sort((a, b) =>
        sortOrder === "latest"
          ? new Date(b.timestamp) - new Date(a.timestamp)
          : new Date(a.timestamp) - new Date(b.timestamp)
      );
    }

    setFilteredData(filtered);
  }, [
    allData,
    sortOrder,
    dateRange.startDate,
    dateRange.endDate,
    responseTimeFilter,
    roomFilter,
  ]); // FIXED: Proper dependencies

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

  // FIXED: Total Calls calculation - now shows all calls in current shift
  const calculateStats = useCallback(() => {
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();

    // Filter data for current shift only
    const currentShiftData = allData.filter((item) => {
      const itemTime = new Date(item.timestamp);
      return itemTime >= shiftStartTime && item.shift === currentShift;
    });

    // FIXED: Total Calls includes ALL calls in current shift (both call and reset events)
    const callEvents = currentShiftData.filter(
      (item) => item.event === "call"
    ).length;
    const resetEventsTotal = currentShiftData.filter(
      (item) => item.event === "reset"
    ).length;
    const totalCalls = callEvents + resetEventsTotal;

    // Average Response Time for current shift (in seconds for consistent format)
    const resetEvents = currentShiftData.filter(
      (item) => item.event === "reset" && item.response_time_seconds
    );
    const avgResponseTime =
      resetEvents.length > 0
        ? Math.round(
            resetEvents.reduce(
              (sum, item) => sum + item.response_time_seconds,
              0
            ) / resetEvents.length
          )
        : 0;

    // Active Calls for current shift (only calls that haven't been reset)
    const activeCalls = currentShiftData.filter(
      (item) => item.event === "call"
    ).length;

    // Completion Rate for current shift
    const resolvedCalls = currentShiftData.filter(
      (item) => item.event === "reset"
    ).length;

    const totalCallsThisShift = activeCalls + resolvedCalls;
    const completionRate =
      totalCallsThisShift > 0
        ? Math.round((resolvedCalls / totalCallsThisShift) * 100)
        : 0;

    return {
      totalCalls,
      avgResponseTime,
      activeCalls,
      resolvedCalls,
      completionRate,
      currentShift,
    };
  }, [allData, getCurrentShift, getShiftStartTime]); // FIXED: Added dependencies

  const stats = calculateStats();

  const formatDeviceId = (deviceType, deviceNumber) => {
    return `${deviceType === "bed" ? "B" : "T"}${deviceNumber
      .toString()
      .padStart(2, "0")}`;
  };

  const formatDateTime = (timestamp) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString("en-US"),
      time: date.toLocaleTimeString("en-US", { hour12: false }),
    };
  };

  // Format time for display (mm:ss) - same as ResponseTimeDashboard
  const formatTime = (seconds) => {
    if (!seconds) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Format time in minutes for ResponseTimeDashboard consistency
  const formatTimeInMinutes = (seconds) => {
    if (!seconds) return "0.0";
    return (seconds / 60).toFixed(1);
  };

  // Calculate countdown for active calls
  const getCallDuration = (timestamp) => {
    const now = new Date();
    const callTime = new Date(timestamp);
    const duration = Math.floor((now - callTime) / 1000);
    return duration;
  };

  // Export function
  const exportToPDF = async () => {
    setIsExporting(true);

    try {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Call History Report</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .date-range { text-align: center; margin-bottom: 20px; color: #666; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
            th { background-color: #f2f2f2; font-weight: bold; }
            .status-active { background-color: #fef3c7; color: #92400e; }
            .status-resolved { background-color: #d1fae5; color: #065f46; }
            .shift-a { background-color: #dbeafe; color: #1d4ed8; }
            .shift-b { background-color: #dcfce7; color: #166534; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Call History Report</h1>
            <p>Generated by: ${user?.name} (${user?.role})</p>
            <p>Generated on: ${new Date().toLocaleString()}</p>
          </div>
          
          <div class="date-range">
            <strong>Date Range: ${new Date(
              dateRange.startDate
            ).toLocaleDateString()} - ${new Date(
        dateRange.endDate
      ).toLocaleDateString()}</strong>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>S.No.</th>
                <th>Bed/Toilet No.</th>
                <th>Room No.</th>
                <th>B/T & Room No.</th>
                <th>${user?.role === "incharge" ? "Logged By" : "Shift"}</th>
                <th>Floor</th>
                <th>Nursing Station</th>
                <th>Date & Time</th>
                <th>Status</th>
                <th>Response Time</th>
                ${user?.role === "incharge" ? "<th>Countdown</th>" : ""}
              </tr>
            </thead>
            <tbody>
              ${filteredData
                .map((call, index) => {
                  const dateTime = formatDateTime(call.timestamp);
                  const deviceId = formatDeviceId(
                    call.device_type,
                    call.device_number
                  );
                  const status = call.event === "call" ? "ACTIVE" : "RESOLVED";
                  const responseTime = call.response_time_seconds
                    ? formatTime(call.response_time_seconds)
                    : call.event === "call"
                    ? "Pending"
                    : "-";
                  const duration =
                    call.event === "call"
                      ? formatTime(getCallDuration(call.timestamp))
                      : "-";

                  return `
                  <tr>
                    <td>${index + 1}</td>
                    <td>${deviceId}</td>
                    <td>${call.room_id}</td>
                    <td>${deviceId}-${call.room_id}</td>
                    <td class="shift-${call.shift.toLowerCase()}">${
                    user?.role === "incharge" ? call.logged_by : call.shift
                  }</td>
                    <td>${call.floor}</td>
                    <td>${call.station}</td>
                    <td>${dateTime.date} ${dateTime.time}</td>
                    <td class="status-${status.toLowerCase()}">${status}</td>
                    <td>${responseTime}</td>
                    ${user?.role === "incharge" ? `<td>${duration}</td>` : ""}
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
      link.download = `hospital-call-history-${dateRange.startDate}-to-${dateRange.endDate}.html`;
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

  // Export to Excel (Admin only)
  const exportToExcel = async () => {
    if (user?.role !== "admin") return;

    setIsExporting(true);
    try {
      // Simple CSV export
      const headers = [
        "S.No.",
        "Bed/Toilet No.",
        "Room No.",
        "B/T & Room No.",
        "Shift",
        "Floor",
        "Nursing Station",
        "Date",
        "Time",
        "Status",
        "Response Time",
        "Logged By",
        "Device Type",
        "Priority",
      ].join(",");

      const csvData = filteredData
        .map((call, index) => {
          const dateTime = formatDateTime(call.timestamp);
          const deviceId = formatDeviceId(call.device_type, call.device_number);
          const status = call.event === "call" ? "ACTIVE" : "RESOLVED";
          const responseTime = call.response_time_seconds
            ? formatTime(call.response_time_seconds)
            : call.event === "call"
            ? "Pending"
            : "-";

          return [
            index + 1,
            deviceId,
            call.room_id,
            `${deviceId}-${call.room_id}`,
            call.shift,
            call.floor,
            call.station,
            dateTime.date,
            dateTime.time,
            status,
            responseTime,
            call.logged_by || call.assigned_nurse,
            call.device_type,
            call.priority || "normal",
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
      link.download = `hospital-raw-data-${dateRange.startDate}-to-${dateRange.endDate}.csv`;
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

  const activeCalls = filteredData.filter((item) => item.event === "call");

  return (
    <div className="space-y-6">
      {/* Enhanced Stats Cards - All for current shift */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Calls - FIXED: Now shows total calls in current shift */}
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">
                Total Calls (Shift {stats.currentShift})
              </p>
              <p className="text-2xl font-bold mt-1">
                {stats.totalCalls.toLocaleString()}
              </p>
              <p className="text-blue-200 text-xs mt-2">
                {stats.resolvedCalls} resolved • {stats.activeCalls} active
              </p>
            </div>
            <Activity className="w-8 h-8 text-blue-200 opacity-80" />
          </div>
        </div>

        {/* Average Response Time */}
        <div className="bg-gradient-to-r from-green-500 to-emerald-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">
                Avg Response Time
              </p>
              <p className="text-2xl font-bold mt-1">
                {formatTimeInMinutes(stats.avgResponseTime)}
              </p>
              <p className="text-green-200 text-xs mt-2">minutes</p>
            </div>
            <Clock className="w-8 h-8 text-green-200 opacity-80" />
          </div>
        </div>

        {/* Active Calls - FIXED: Only shows active/pending calls */}
        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm font-medium">
                Active Calls (Shift {stats.currentShift})
              </p>
              <p className="text-2xl font-bold mt-1">{stats.activeCalls}</p>
              <p className="text-purple-200 text-xs mt-2">
                Currently pending response
              </p>
            </div>
            <Bell className="w-8 h-8 text-purple-200 opacity-80" />
          </div>
        </div>

        {/* Completion Rate */}
        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm font-medium">
                Completion Rate (Shift {stats.currentShift})
              </p>
              <p className="text-2xl font-bold mt-1">{stats.completionRate}%</p>
              <p className="text-orange-200 text-xs mt-2">
                {stats.resolvedCalls} of {stats.totalCalls} resolved
              </p>
            </div>
            <TrendingUp className="w-8 h-8 text-orange-200 opacity-80" />
          </div>
        </div>
      </div>

      {/* Call History Section */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-1">
              Call History
            </h3>
            <p className="text-gray-600">
              Detailed view of all call activities
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            {/* Enhanced Date Range Selector */}
            <div className="bg-gray-50 p-3 rounded-lg">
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
            <div className="bg-gray-50 p-3 rounded-lg">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Response Time
              </label>
              <select
                value={responseTimeFilter}
                onChange={(e) => setResponseTimeFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full"
              >
                {responseTimeFilters.map((filter) => (
                  <option key={filter.value} value={filter.value}>
                    {filter.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Room Filter */}
            <div className="bg-gray-50 p-3 rounded-lg">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Room
              </label>
              <select
                value={roomFilter}
                onChange={(e) => setRoomFilter(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full"
              >
                {uniqueRooms.map((room) => (
                  <option key={room} value={room}>
                    {room === "all" ? "All Rooms" : `Room ${room}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Enhanced Sort Dropdown */}
            <div className="relative mt-3">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sort By
              </label>
              <button
                onClick={() => setShowSortDropdown(!showSortDropdown)}
                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer w-full sm:w-auto justify-between min-w-[140px]"
              >
                <span>
                  {sortOrder === "latest"
                    ? "Latest First"
                    : sortOrder === "earliest"
                    ? "Earliest First"
                    : "Response Time"}
                </span>
                <ChevronDown className="w-4 h-4" />
              </button>

              {showSortDropdown && (
                <div className="absolute top-full mt-1 right-0 bg-white border border-gray-200 rounded-lg shadow-lg py-2 z-10 min-w-40">
                  <button
                    onClick={() => {
                      setSortOrder("latest");
                      setShowSortDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 ${
                      sortOrder === "latest"
                        ? "bg-blue-50 text-blue-600 font-medium"
                        : "text-gray-700"
                    }`}
                  >
                    Latest First
                  </button>
                  <button
                    onClick={() => {
                      setSortOrder("earliest");
                      setShowSortDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 ${
                      sortOrder === "earliest"
                        ? "bg-blue-50 text-blue-600 font-medium"
                        : "text-gray-700"
                    }`}
                  >
                    Earliest First
                  </button>
                  <button
                    onClick={() => {
                      setSortOrder("response_time");
                      setShowSortDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-100 ${
                      sortOrder === "response_time"
                        ? "bg-blue-50 text-blue-600 font-medium"
                        : "text-gray-700"
                    }`}
                  >
                    Response Time
                  </button>
                </div>
              )}
            </div>

            {/* Enhanced Export Buttons */}
            <div className="flex items-end gap-2 mb-2">
              <button
                onClick={exportToPDF}
                disabled={isExporting || filteredData.length === 0}
                className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed h-[42px]"
              >
                <Download className="w-4 h-4" />
                {isExporting ? "Exporting..." : "PDF"}
              </button>

              {user?.role === "admin" && (
                <button
                  onClick={exportToExcel}
                  disabled={isExporting || filteredData.length === 0}
                  className="flex items-center gap-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed h-[42px]"
                >
                  <Download className="w-4 h-4" />
                  {isExporting ? "Exporting..." : "Excel"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Enhanced Data Table */}
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          {filteredData.length > 0 ? (
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    S.No.
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Bed/Toilet No.
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Room No.
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    B/T & Room No.
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    {user?.role === "incharge" ? "Logged By" : "Shift"}
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Floor
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Nursing Station
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Date & Time
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Status
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    Response Time
                  </th>
                  {user?.role === "incharge" && (
                    <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                      Countdown
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredData.map((call, index) => {
                  const dateTime = formatDateTime(call.timestamp);
                  const isRealTime = String(call.id).startsWith("rt_");
                  const isCurrentShift =
                    call.shift === stats.currentShift &&
                    new Date(call.timestamp) >= getShiftStartTime();
                  const isActive = call.event === "call";
                  const callDuration = getCallDuration(call.timestamp);

                  return (
                    <tr
                      key={call.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        isActive
                          ? "bg-red-50 hover:bg-red-100 border-l-4 border-l-red-500"
                          : isRealTime
                          ? "bg-blue-50 hover:bg-blue-100"
                          : isCurrentShift
                          ? "bg-green-50 hover:bg-green-100"
                          : ""
                      }`}
                    >
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-gray-900">
                        {formatDeviceId(call.device_type, call.device_number)}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">
                        {call.room_id}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        {formatDeviceId(call.device_type, call.device_number)}-
                        {call.room_id}
                      </td>
                      <td className="py-3 px-4">
                        {user?.role === "incharge" ? (
                          <div className="flex items-center gap-2">
                            <User className="w-3 h-3 text-gray-500" />
                            <span className="text-sm text-gray-900">
                              {call.logged_by}
                            </span>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                              call.shift === "A"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-green-100 text-green-800"
                            }`}
                          >
                            {call.shift}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">
                        Floor {call.floor}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">
                        {call.station}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">
                        <div className="font-medium">{dateTime.date}</div>
                        <div className="text-xs text-gray-500">
                          {dateTime.time}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                            isActive
                              ? call.priority === "high"
                                ? "bg-red-100 text-red-800"
                                : "bg-yellow-100 text-yellow-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {isActive ? "ACTIVE" : "RESOLVED"}
                          {isActive && call.priority === "high" && " ⚡"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 font-medium">
                        {call.response_time_seconds ? (
                          formatTime(call.response_time_seconds)
                        ) : isActive ? (
                          <span className="text-orange-600">Pending</span>
                        ) : (
                          "-"
                        )}
                      </td>
                      {user?.role === "incharge" && (
                        <td className="py-3 px-4 text-sm text-gray-600 font-medium">
                          {isActive ? (
                            <div className="flex items-center gap-1 text-red-600">
                              <Clock className="w-3 h-3" />
                              {formatTime(callDuration)}
                            </div>
                          ) : (
                            "-"
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-500 text-lg mb-2">
                No data available
              </div>
              <div className="text-gray-400 text-sm">
                {new Date(dateRange.startDate) <
                new Date(new Date().setFullYear(new Date().getFullYear() - 1))
                  ? "Date range cannot exceed one year from current date"
                  : "No calls found for the selected filters"}
              </div>
            </div>
          )}
        </div>

        {/* Table Footer */}
        {filteredData.length > 0 && (
          <div className="mt-4 flex justify-between items-center text-sm text-gray-500">
            <div>
              Showing {filteredData.length} records • {activeCalls.length}{" "}
              active calls
            </div>
            <div className="flex items-center gap-2">
              <span>Current Shift: {stats.currentShift}</span>
              <span className="mx-2">•</span>
              <span>
                Sorted by{" "}
                {sortOrder === "latest"
                  ? "latest first"
                  : sortOrder === "earliest"
                  ? "earliest first"
                  : "response time"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OverviewDashboard;
