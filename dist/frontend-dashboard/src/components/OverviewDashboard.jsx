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
  TrendingUp,
  Activity,
  User,
  AlertTriangle,
  CheckCircle,
} from "lucide-react";
import { useAuth } from "./AuthContext";

const OverviewDashboard = ({ realTimeData = [] }) => {
  const { user } = useAuth();

  const [filteredData, setFilteredData] = useState([]);
  const [isExporting, setIsExporting] = useState(false);
  const [responseTimeFilter, setResponseTimeFilter] = useState("all");

  const persistentData = useRef([]); // Use ref instead of state
  const realTimeDataRef = useRef([]);
  const statsRef = useRef({});
  const shiftInfoRef = useRef({});

  const responseTimeFilters = [
    { label: "All Responses", value: "all" },
    { label: "< 3 mins", value: "less3" },
    { label: "3-5 mins", value: "3to5" },
    { label: "5-10 mins", value: "5to10" },
    { label: "> 10 mins", value: "more10" },
  ];

  // Get current shift based on hospital timing - FIXED
  const getCurrentShift = useCallback(() => {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();

    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return "Morning";
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return "Evening";
    } else {
      return "Night";
    }
  }, []);

  // Get shift start time - FIXED
  const getShiftStartTime = useCallback(
    (shift = null) => {
      const now = new Date();
      const targetShift = shift || getCurrentShift();
      const shiftStart = new Date(now);

      switch (targetShift) {
        case "Morning":
          shiftStart.setHours(8, 30, 0, 0);
          break;
        case "Evening":
          shiftStart.setHours(14, 30, 0, 0);
          break;
        case "Night":
          if (
            now.getHours() < 8 ||
            (now.getHours() === 8 && now.getMinutes() < 30)
          ) {
            shiftStart.setDate(shiftStart.getDate() - 1);
          }
          shiftStart.setHours(20, 30, 0, 0);
          break;
        default:
          break;
      }
      return shiftStart;
    },
    [getCurrentShift]
  );

  // Get shift timing for display
  const getShiftTiming = useCallback((shift) => {
    switch (shift) {
      case "Morning":
        return "08:30 AM - 02:30 PM";
      case "Evening":
        return "02:30 PM - 08:30 PM";
      case "Night":
        return "08:30 PM - 08:30 AM";
      default:
        return "";
    }
  }, []);

  // Process real-time data - FIXED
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
}, [realTimeData, user?.role, user?.name]);

// ADD THIS: Define allData BEFORE the useEffect that uses it
const allData = [...realTimeDataRef.current, ...persistentData.current];

// Filter and sort data - FIXED: Response time filter logic
useEffect(() => {
  const currentShift = getCurrentShift();
  const shiftStartTime = getShiftStartTime(currentShift);

  let filtered = allData.filter((item) => {
    const itemTime = new Date(item.timestamp);
    const isCurrentShift =
      itemTime >= shiftStartTime && item.shift === currentShift;

    if (!isCurrentShift) return false;

    // ADD THIS: If user is incharge, only show Ward-3 data
    if (user?.role === "incharge" && item.station !== "Ward-3") {
      return false;
    }

    // Response time filter logic - FIXED
    if (responseTimeFilter !== "all") {
      // For active calls (pending), only show when filter is "all"
      if (item.event === "call") {
        return responseTimeFilter === "all";
      }

      // For resolved calls, apply response time filters
      if (item.event === "reset" && item.response_time_seconds) {
        const responseMinutes = item.response_time_seconds / 60;
        switch (responseTimeFilter) {
          case "less3":
            return responseMinutes < 3;
          case "3to5":
            return responseMinutes >= 3 && responseMinutes <= 5;
          case "5to10":
            return responseMinutes > 5 && responseMinutes <= 10;
          case "more10":
            return responseMinutes > 10;
          default:
            return true;
        }
      }
    }

    return true;
  });

  // Sort: Pending calls first, then by timestamp
  filtered = filtered.sort((a, b) => {
    const aIsPending = a.event === "call";
    const bIsPending = b.event === "call";

    if (aIsPending && !bIsPending) return -1;
    if (!aIsPending && bIsPending) return 1;

    return new Date(b.timestamp) - new Date(a.timestamp);
  });

  setFilteredData(filtered);
}, [allData, responseTimeFilter, getCurrentShift, getShiftStartTime, user?.role]); // ADD user?.role to dependencies

  // Calculate stats - FIXED: Memoized with stable dependencies
const calculateStats = useMemo(() => {
  const currentShift = getCurrentShift();
  const shiftStartTime = getShiftStartTime(currentShift);

  const currentShiftData = allData.filter((item) => {
    const itemTime = new Date(item.timestamp);
    const isCurrentShift =
      itemTime >= shiftStartTime && item.shift === currentShift;

    if (!isCurrentShift) return false;

    // ADD THIS: If user is incharge, only show Ward-3 data for stats too
    if (user?.role === "incharge" && item.station !== "Ward-3") {
      return false;
    }

    return true;
  });

  const callEvents = currentShiftData.filter(
    (item) => item.event === "call"
  ).length;
  const resetEventsTotal = currentShiftData.filter(
    (item) => item.event === "reset"
  ).length;
  const totalCalls = callEvents + resetEventsTotal;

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

  const activeCalls = currentShiftData.filter(
    (item) => item.event === "call"
  ).length;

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
}, [allData, getCurrentShift, getShiftStartTime, user?.role]); // ADD user?.role to dependencies

  // Update stats ref - FIXED: No infinite loop
  useEffect(() => {
    statsRef.current = calculateStats;
    shiftInfoRef.current = {
      currentShift: getCurrentShift(),
      shiftTiming: getShiftTiming(getCurrentShift()),
    };
  }, [calculateStats, getCurrentShift, getShiftTiming]);

  const stats = statsRef.current;
  const shiftInfo = shiftInfoRef.current;

  // Format device ID for display
  const formatDeviceId = (deviceType, deviceId) => {
    if (!deviceId) return "N/A";
    return deviceId;
  };

  const formatDateTime = (timestamp) => {
    const date = new Date(timestamp);
    return {
      date: date.toLocaleDateString("en-US"),
      time: date.toLocaleTimeString("en-US", { hour12: false }),
    };
  };

  // Format time for display (mm:ss)
  const formatTime = (seconds) => {
    if (!seconds) return "0:00";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  // Format time in minutes for display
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
          <title>Call History Report - Current Shift</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .header { text-align: center; margin-bottom: 30px; }
            .shift-info { text-align: center; margin-bottom: 20px; color: #666; font-size: 18px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
            th { background-color: #f2f2f2; font-weight: bold; }
            .status-active { background-color: #fef3c7; color: #92400e; }
            .status-resolved { background-color: #d1fae5; color: #065f46; }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>Call History Report - Current Shift</h1>
            <p>Generated by: ${user?.name} (${user?.role})</p>
            <p>Generated on: ${new Date().toLocaleString()}</p>
          </div>
          
          <div class="shift-info">
            <strong>Current Shift: ${shiftInfo.currentShift} (${
        shiftInfo.shiftTiming
      })</strong>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>S.No.</th>
                <th>Bed/Toilet No.</th>
                <th>Room No.</th>
                <th>Room Type</th>
                <th>${user?.role === "incharge" ? "Logged By" : "Shift"}</th>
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
                    call.device_id
                  );
                  const status = call.event === "call" ? "ACTIVE" : "RESOLVED";
                  const responseTime = call.response_time_seconds
                    ? formatTime(call.response_time_seconds)
                    : call.event === "call"
                    ? "In Progress"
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
                    <td>${call.room_type || "N/A"}</td>
                    <td>${
                      user?.role === "incharge" ? call.logged_by : call.shift
                    }</td>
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
      link.download = `hospital-calls-${
        shiftInfo.currentShift
      }-shift-${new Date().toISOString().slice(0, 10)}.html`;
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

  const activeCalls = filteredData.filter((item) => item.event === "call");
  const resolvedCalls = filteredData.filter((item) => item.event === "reset");

  return (
    <div className="space-y-6">
      {/* Overview Heading */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <h2 className="text-2xl font-bold text-[#0D5A96] mb-2">
          Overview Dashboard
        </h2>
        <p className="text-gray-600">
          Real-time monitoring of hospital call activities for the{" "}
          {shiftInfo.currentShift} shift
        </p>
      </div>
      {/* Enhanced Stats Cards with Asani/Imam Clinic Colors */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Active Calls - Eye-catching red (not harmful) */}
        <div className="bg-gradient-to-r from-[#dc2626] to-[#b91c1c] text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-red-100 text-sm font-medium">Active Calls</p>
              <p className="text-2xl font-bold mt-1">
                {stats.activeCalls || 0}
              </p>
              <p className="text-red-200 text-xs mt-2">
                Require immediate attention
              </p>
            </div>
            <AlertTriangle className="w-8 h-8 text-red-200 opacity-80" />
          </div>
        </div>

        {/* Total Calls - Asani Blue */}
        <div className="bg-gradient-to-r from-[#1e40af] to-[#1e3a8a] text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">
                Total Calls ({shiftInfo.currentShift || "Current"} Shift)
              </p>
              <p className="text-2xl font-bold mt-1">
                {(stats.totalCalls || 0).toLocaleString()}
              </p>
              <p className="text-blue-200 text-xs mt-2">
                {shiftInfo.shiftTiming}
              </p>
            </div>
            <Activity className="w-8 h-8 text-blue-200 opacity-80" />
          </div>
        </div>

        {/* Average Response Time - Imam Clinic Green */}
        <div className="bg-gradient-to-r from-[#059669] to-[#047857] text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">
                Avg Response Time
              </p>
              <p className="text-2xl font-bold mt-1">
                {formatTimeInMinutes(stats.avgResponseTime || 0)}
              </p>
              <p className="text-green-200 text-xs mt-2">minutes</p>
            </div>
            <Clock className="w-8 h-8 text-green-200 opacity-80" />
          </div>
        </div>

        {/* Completion Rate - Purple */}
        <div className="bg-gradient-to-r from-[#7c3aed] to-[#6d28d9] text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm font-medium">
                Completion Rate
              </p>
              <p className="text-2xl font-bold mt-1">
                {stats.completionRate || 0}%
              </p>
              <p className="text-purple-200 text-xs mt-2">
                {stats.resolvedCalls || 0} of {stats.totalCalls || 0} resolved
              </p>
            </div>
            <TrendingUp className="w-8 h-8 text-purple-200 opacity-80" />
          </div>
        </div>
      </div>

      {/* Call History Section */}
      <div className="rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-1">
              Current Shift Calls - {shiftInfo.currentShift || "Current"}
            </h3>
            <p className="text-gray-600">
              {shiftInfo.shiftTiming} • Pending calls shown first
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto">
            {/* Response Time Filter and Export Button in same line */}
            <div className="flex items-end gap-3">
              {/* Response Time Filter */}
              <div className="bg-gray-50 p-3 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Response Time
                </label>
                <select
                  value={responseTimeFilter}
                  onChange={(e) => setResponseTimeFilter(e.target.value)}
                  className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent w-full cursor-pointer"
                >
                  {responseTimeFilters.map((filter) => (
                    <option key={filter.value} value={filter.value}>
                      {filter.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Export Button - Now aligned with filter */}
              <button
                onClick={exportToPDF}
                disabled={isExporting || filteredData.length === 0}
                className="mb-3 flex items-center gap-2 bg-[#1e40af] hover:bg-[#1e3a8a] disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed h-[42px]"
              >
                <Download className="w-4 h-4" />
                {isExporting ? "Exporting..." : "Export PDF"}
              </button>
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
                    Room Type
                  </th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">
                    {user?.role === "incharge" ? "Logged By" : "Shift"}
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
                  const isActive = call.event === "call";
                  const callDuration = getCallDuration(call.timestamp);

                  return (
                    <tr
                      key={call.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        isActive
                          ? "bg-orange-50 hover:bg-orange-100 border-l-4 border-l-orange-500"
                          : "bg-green-50 hover:bg-green-100 border-l-4 border-l-green-500"
                      } ${isRealTime ? "ring-1 ring-blue-200" : ""}`}
                    >
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4 text-sm font-semibold text-gray-900">
                        {formatDeviceId(call.device_type, call.device_id)}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">
                        {call.room_id}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600">
                        {call.room_type || "N/A"}
                      </td>
                      <td className="py-3 px-4">
                        {user?.role === "incharge" ? (
                          <div className="flex items-center gap-2">
                            <User className="w-3 h-3 text-gray-500" />
                            <span className="text-sm text-gray-900">
                              {call.logged_by || call.assigned_nurse}
                            </span>
                          </div>
                        ) : (
                          <span
                            className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                              call.shift === "Morning"
                                ? "bg-blue-100 text-blue-800"
                                : call.shift === "Evening"
                                ? "bg-orange-100 text-orange-800"
                                : "bg-purple-100 text-purple-800"
                            }`}
                          >
                            {call.shift}
                          </span>
                        )}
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
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold ${
                            isActive
                              ? "bg-orange-100 text-orange-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {isActive ? (
                            <>
                              <AlertTriangle className="w-3 h-3" />
                              PENDING
                            </>
                          ) : (
                            <>
                              <CheckCircle className="w-3 h-3" />
                              RESOLVED
                            </>
                          )}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 font-medium">
                        {call.response_time_seconds ? (
                          formatTime(call.response_time_seconds)
                        ) : isActive ? (
                          <span className="text-orange-600">In Progress</span>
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
                No calls in current shift
              </div>
              <div className="text-gray-400 text-sm">
                No call activities found for the{" "}
                {shiftInfo.currentShift || "current"} shift
              </div>
            </div>
          )}
        </div>

        {/* Table Footer */}
{filteredData.length > 0 && (
  <div className="mt-4 flex justify-between items-center text-sm text-gray-500">
    <div>
      Showing {filteredData.length} calls •{" "}
      <span className="text-red-600 font-semibold">
        {activeCalls.length} pending
      </span>{" "}
      •{" "}
      <span className="text-green-600 font-semibold">
        {resolvedCalls.length} resolved
      </span>
    </div>
    <div className="flex items-center gap-2">
      <span>
        Current Shift: {shiftInfo.currentShift} ({shiftInfo.shiftTiming})
      </span>
    </div>
  </div>
)}
      </div>
    </div>
  );
};

export default OverviewDashboard;
