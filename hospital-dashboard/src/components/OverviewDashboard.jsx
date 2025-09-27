import React, { useState, useEffect, useRef } from "react";
import {
  Bell,
  Clock,
  Download,
  Calendar,
  Filter,
  ChevronDown,
  TrendingUp,
  Activity,
} from "lucide-react";
import { hospitalData } from "./HospitalData";

const OverviewDashboard = ({ realTimeData = [] }) => {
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
    { label: "Custom Range", value: "custom" }
  ];

  // Get current shift (A: 7 AM - 7 PM, B: 7 PM - 7 AM)
  const getCurrentShift = () => {
    const currentHour = new Date().getHours();
    return currentHour >= 7 && currentHour < 19 ? "A" : "B";
  };

  // Get shift start time
  const getShiftStartTime = () => {
    const now = new Date();
    const currentHour = now.getHours();
    const shiftStart = new Date(now);
    
    if (currentHour >= 7 && currentHour < 19) {
      // Shift A (7 AM - 7 PM)
      shiftStart.setHours(7, 0, 0, 0);
    } else {
      // Shift B (7 PM - 7 AM)
      if (currentHour >= 19) {
        // Today 7 PM
        shiftStart.setHours(19, 0, 0, 0);
      } else {
        // Yesterday 7 PM
        shiftStart.setDate(shiftStart.getDate() - 1);
        shiftStart.setHours(19, 0, 0, 0);
      }
    }
    return shiftStart;
  };

  // Update localStorage when persistentData changes
  useEffect(() => {
    try {
      localStorage.setItem("hospitalCallData", JSON.stringify(persistentData));
    } catch (error) {
      console.warn("Could not save to localStorage:", error);
    }
  }, [persistentData]);

  // Process real-time data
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
        }));

      if (newData.length > 0) {
        realTimeDataRef.current = [...newData, ...realTimeDataRef.current];
        if (realTimeDataRef.current.length > 1000) {
          realTimeDataRef.current = realTimeDataRef.current.slice(0, 1000);
        }
      }
    }
  }, [realTimeData]);

  const allData = [...realTimeDataRef.current, ...persistentData];

  // Filter and sort data based on date range and sort order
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

    const filtered = allData.filter((item) => {
      const itemDate = new Date(item.timestamp);
      return itemDate >= start && itemDate <= end;
    });

    const sorted = filtered.sort((a, b) =>
      sortOrder === "latest"
        ? new Date(b.timestamp) - new Date(a.timestamp)
        : new Date(a.timestamp) - new Date(b.timestamp)
    );

    setFilteredData(sorted);
  }, [persistentData, realTimeData, sortOrder, dateRange.startDate, dateRange.endDate]);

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
      endDate: newEnd.toISOString().slice(0, 16)
    });
  };

  const handleDateChange = (field, value) => {
    const newDateRange = { ...dateRange, [field]: value };
    setDateRange(newDateRange);
    setPresetRange("custom");
  };

  const calculateStats = () => {
    const currentShift = getCurrentShift();
    const shiftStartTime = getShiftStartTime();
    
    // Filter data for current shift only
    const currentShiftData = allData.filter((item) => {
      const itemTime = new Date(item.timestamp);
      return itemTime >= shiftStartTime && item.shift === currentShift;
    });

    // Total Calls for current shift (real-time data only)
    const totalCalls = realTimeDataRef.current.filter(
      (item) => item.event === "call" && 
                new Date(item.timestamp) >= shiftStartTime && 
                item.shift === currentShift
    ).length;

    // Average Response Time for current shift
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

    // Active Calls for current shift
    const activeCalls = currentShiftData.filter(item => 
      item.event === "call" && 
      new Date(item.timestamp) >= shiftStartTime
    ).length;

    // Completion Rate for current shift
    const resolvedCalls = currentShiftData.filter(item => 
      item.event === "reset" && 
      new Date(item.timestamp) >= shiftStartTime
    ).length;
    
    const totalCallsThisShift = activeCalls + resolvedCalls;
    const completionRate = totalCallsThisShift > 0 ? 
      Math.round((resolvedCalls / totalCallsThisShift) * 100) : 0;

    return {
      totalCalls,
      avgResponseTime,
      activeCalls,
      resolvedCalls,
      completionRate,
      currentShift
    };
  };

  const stats = calculateStats();

  const formatDeviceId = (deviceType, deviceNumber) => {
    return `${deviceType === "bed" ? "B" : "T"}${deviceNumber}`;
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
    return `${mins}:${secs.toString().padStart(2, '0')}`;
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
            <p>Generated on: ${new Date().toLocaleString()}</p>
          </div>
          
          <div class="date-range">
            <strong>Date Range: ${new Date(dateRange.startDate).toLocaleDateString()} - ${new Date(dateRange.endDate).toLocaleDateString()}</strong>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>S.No.</th>
                <th>Bed/Toilet No.</th>
                <th>Room No.</th>
                <th>B/T & Room No.</th>
                <th>Shift</th>
                <th>Floor</th>
                <th>Nursing Station</th>
                <th>Date & Time</th>
                <th>Status</th>
                <th>Response Time</th>
              </tr>
            </thead>
            <tbody>
              ${filteredData
                .map((call, index) => {
                  const dateTime = formatDateTime(call.timestamp);
                  const deviceId = formatDeviceId(call.device_type, call.device_number);
                  const status = call.event === "call" ? "ACTIVE" : "RESOLVED";
                  const responseTime = call.response_time_seconds
                    ? formatTime(call.response_time_seconds)
                    : call.event === "call" ? "Pending" : "-";

                  return `
                  <tr>
                    <td>${index + 1}</td>
                    <td>${deviceId}</td>
                    <td>${call.room_id}</td>
                    <td>${deviceId}-${call.room_id}</td>
                    <td class="shift-${call.shift.toLowerCase()}">${call.shift}</td>
                    <td>${call.floor}</td>
                    <td>${call.station}</td>
                    <td>${dateTime.date} ${dateTime.time}</td>
                    <td class="status-${status.toLowerCase()}">${status}</td>
                    <td>${responseTime}</td>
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

  return (
    <div className="space-y-6">
      {/* Enhanced Stats Cards - All for current shift */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Calls */}
        <div className="bg-gradient-to-r from-blue-500 to-blue-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-blue-100 text-sm font-medium">Total Calls (Shift {stats.currentShift})</p>
              <p className="text-2xl font-bold mt-1">{stats.totalCalls.toLocaleString()}</p>
              <p className="text-blue-200 text-xs mt-2">This shift only</p>
            </div>
            <Activity className="w-8 h-8 text-blue-200 opacity-80" />
          </div>
        </div>

        {/* Average Response Time */}
        <div className="bg-gradient-to-r from-green-500 to-emerald-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-green-100 text-sm font-medium">Avg Response Time (Shift {stats.currentShift})</p>
              <p className="text-2xl font-bold mt-1">{formatTime(stats.avgResponseTime)}</p>
              <p className="text-green-200 text-xs mt-2">This shift average</p>
            </div>
            <Clock className="w-8 h-8 text-green-200 opacity-80" />
          </div>
        </div>

        {/* Active Calls */}
        <div className="bg-gradient-to-r from-purple-500 to-purple-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-purple-100 text-sm font-medium">Active Calls (Shift {stats.currentShift})</p>
              <p className="text-2xl font-bold mt-1">{stats.activeCalls}</p>
              <p className="text-purple-200 text-xs mt-2">Currently pending this shift</p>
            </div>
            <Bell className="w-8 h-8 text-purple-200 opacity-80" />
          </div>
        </div>

        {/* Completion Rate */}
        <div className="bg-gradient-to-r from-orange-500 to-orange-600 text-white p-6 rounded-xl shadow-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-orange-100 text-sm font-medium">Completion Rate (Shift {stats.currentShift})</p>
              <p className="text-2xl font-bold mt-1">{stats.completionRate}%</p>
              <p className="text-orange-200 text-xs mt-2">Resolved this shift</p>
            </div>
            <TrendingUp className="w-8 h-8 text-orange-200 opacity-80" />
          </div>
        </div>
      </div>

      {/* Call History Section */}
      <div className="bg-white rounded-xl shadow-lg p-6">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
          <div>
            <h3 className="text-xl font-bold text-gray-800 mb-1">Call History</h3>
            <p className="text-gray-600">Detailed view of all call activities</p>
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
                    onChange={(e) => handleDateChange("startDate", e.target.value)}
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

            {/* Enhanced Sort Dropdown */}
            <div className="relative mt-3">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sort By
              </label>
              <button
                onClick={() => setShowSortDropdown(!showSortDropdown)}
                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer w-full sm:w-auto justify-between min-w-[140px]"
              >
                <span>{sortOrder === "latest" ? "Latest First" : "Earliest First"}</span>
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
                      sortOrder === "latest" ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-700"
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
                      sortOrder === "earliest" ? "bg-blue-50 text-blue-600 font-medium" : "text-gray-700"
                    }`}
                  >
                    Earliest First
                  </button>
                </div>
              )}
            </div>

            {/* Enhanced Export Button */}
            <div className="flex items-end mb-2">
              <button
                onClick={exportToPDF}
                disabled={isExporting || filteredData.length === 0}
                className="flex items-center gap-2 bg-blue-500 hover:bg-blue-600 disabled:bg-gray-400 text-white px-4 py-2 rounded-lg text-sm transition-colors cursor-pointer disabled:cursor-not-allowed h-[42px]"
              >
                <Download className="w-4 h-4" />
                {isExporting ? "Exporting..." : "Export"}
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
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">S.No.</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Bed/Toilet No.</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Room No.</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">B/T & Room No.</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Shift</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Floor</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Nursing Station</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Date & Time</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Status</th>
                  <th className="text-left py-4 px-4 font-semibold text-gray-700 text-sm border-b">Response Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredData.map((call, index) => {
                  const dateTime = formatDateTime(call.timestamp);
                  const isRealTime = String(call.id).startsWith("rt_");
                  const isCurrentShift = call.shift === stats.currentShift && 
                                       new Date(call.timestamp) >= getShiftStartTime();
                  
                  return (
                    <tr
                      key={call.id}
                      className={`hover:bg-gray-50 transition-colors ${
                        isRealTime ? "bg-blue-50 hover:bg-blue-100" : 
                        isCurrentShift ? "bg-green-50 hover:bg-green-100" : ""
                      }`}
                    >
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">{index + 1}</td>
                      <td className="py-3 px-4 text-sm font-semibold text-gray-900">
                        {formatDeviceId(call.device_type, call.device_number)}
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">{call.room_id}</td>
                      <td className="py-3 px-4 text-sm text-gray-900 font-medium">
                        {formatDeviceId(call.device_type, call.device_number)}-{call.room_id}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                            call.shift === "A"
                              ? "bg-blue-100 text-blue-800"
                              : "bg-green-100 text-green-800"
                          } ${isCurrentShift ? '' : ''}`}
                        >
                          {call.shift}
                          {/* {isCurrentShift && " ⦿"} */}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-900">Floor {call.floor}</td>
                      <td className="py-3 px-4 text-sm text-gray-900">{call.station}</td>
                      <td className="py-3 px-4 text-sm text-gray-600">
                        <div className="font-medium">{dateTime.date}</div>
                        <div className="text-xs text-gray-500">{dateTime.time}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-3 py-1 rounded-full text-xs font-semibold ${
                            call.event === "call"
                              ? call.priority === "high"
                                ? "bg-red-100 text-red-800"
                                : "bg-yellow-100 text-yellow-800"
                              : "bg-green-100 text-green-800"
                          }`}
                        >
                          {call.event === "call" ? "ACTIVE" : "RESOLVED"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-sm text-gray-600 font-medium">
                        {call.response_time_seconds
                          ? formatTime(call.response_time_seconds)
                          : call.event === "call"
                          ? <span className="text-orange-600">Pending</span>
                          : "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-500 text-lg mb-2">No data available</div>
              <div className="text-gray-400 text-sm">
                {new Date(dateRange.startDate) < new Date(new Date().setFullYear(new Date().getFullYear() - 1))
                  ? "Date range cannot exceed one year from current date"
                  : "No calls found for the selected date range"}
              </div>
            </div>
          )}
        </div>

        {/* Table Footer */}
        {filteredData.length > 0 && (
          <div className="mt-4 flex justify-between items-center text-sm text-gray-500">
            <div>Showing {filteredData.length} records</div>
            <div className="flex items-center gap-2">
              <span>Current Shift: {stats.currentShift}</span>
              <span className="mx-2">•</span>
              <span>Sorted by {sortOrder === "latest" ? "latest first" : "earliest first"}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default OverviewDashboard;