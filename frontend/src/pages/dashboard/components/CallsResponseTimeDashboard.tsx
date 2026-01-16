import React, { useState, useEffect, useMemo } from "react";
import { Clock, Download, TrendingUp } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import type { DashboardFilters } from "../../../types";
import { exportResponseTimeToPDF } from "../../../utils/pdfExport";
import { exportResponseTimeToExcel } from "../../../utils/excelExport";
import ResponseTimeChart from "../../../components/charts/ResponseTimeChart";
import { useTableSort } from "../../../hooks/useTableSort";

// Sortable trend type for table
type SortableResponseTrend = {
  date: string;
  morning: number;
  evening: number;
  night: number;
  total: number;
};

const CallsResponseTimeDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [shiftIncharges, setShiftIncharges] = useState<any[]>([]);
  const [data, setData] = useState<{
    avgResponseTime: number;
    responseTimeByShift: Record<string, number>;
    currentShiftStats: Record<string, { avg: number; count: number }>;
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
      total: number;
    }>;
    min: number;
    max: number;
    avg: number;
  } | null>(null);
  const [dateRangePreset, setDateRangePreset] = useState<
    "24h" | "7d" | "30d" | "custom"
  >("7d");
  const [selectedShift, setSelectedShift] = useState<
    "all" | "morning" | "evening" | "night"
  >("all");
  const [chartType, setChartType] = useState<"line" | "bar">("line");
  const [filters, setFilters] = useState<DashboardFilters>({
    dateRange: {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0],
      end: new Date().toISOString().split("T")[0],
    },
    responseTimeFilter: "all",
  });

  // Get current shift
  const getCurrentShift = (): "MORNING" | "EVENING" | "NIGHT" => {
    const now = new Date();
    const hour = now.getHours();
    const minute = now.getMinutes();
    const currentMinutes = hour * 60 + minute;

    const morningStart = 8 * 60 + 30; // 08:30
    const eveningStart = 14 * 60 + 30; // 14:30
    const nightStart = 20 * 60 + 30; // 20:30

    if (currentMinutes >= morningStart && currentMinutes < eveningStart) {
      return "MORNING";
    } else if (currentMinutes >= eveningStart && currentMinutes < nightStart) {
      return "EVENING";
    } else {
      return "NIGHT";
    }
  };

  const currentShift = getCurrentShift();
  const isShiftIncharge = user?.role === "SHIFT_INCHARGE";
  const isHeadNurse = user?.role === "HOUSE_NURSING";
  const isHouseOfNursing = user?.role === "HOUSE_OF_NURSING";
  const isAdmin = user?.role === "ADMIN";

  // Determine if user can see all filters or only ward filter
  const canSeeAllFilters = isAdmin || isHouseOfNursing;
  const canSeeWardFilter = isAdmin || isHouseOfNursing || isHeadNurse;

  // Fetch rooms, stations, and shift incharges for filters
  useEffect(() => {
    const fetchFilterData = async () => {
      try {
        const [roomsRes, stationsRes, usersRes] = await Promise.all([
          apiService.getRooms(),
          apiService.getStations(),
          apiService.getUsers({ role: "SHIFT_INCHARGE" }),
        ]);
        console.log("Fetched rooms:", roomsRes.rooms);
        setRooms(roomsRes.rooms);
        setStations(stationsRes.stations);
        setShiftIncharges(usersRes.users);
      } catch (error) {
        console.error("Error fetching filter data:", error);
      }
    };
    fetchFilterData();
  }, []);

  // Update date range based on preset
  useEffect(() => {
    const now = new Date();
    let start: Date;

    switch (dateRangePreset) {
      case "24h":
        start = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        break;
      case "7d":
        start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case "30d":
        start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        return; // Keep custom dates
    }

    setFilters((prev) => ({
      ...prev,
      dateRange: {
        start: start.toISOString().split("T")[0],
        end: now.toISOString().split("T")[0],
      },
    }));
  }, [dateRangePreset]);

  useEffect(() => {
    fetchData();
  }, [filters]);

  // Update filters when user changes (for RBAC-based filtering)
  useEffect(() => {
    if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
      // SI: Only their assigned ward & shift
      setFilters((prev) => ({
        ...prev,
        stationId: user.stationAssignments[0].stationId,
      }));
    } else if (user?.role === "HOUSE_NURSING" && user.stationAssignments?.[0]) {
      // HN: Only their assigned ward, all shifts
      setFilters((prev) => ({
        ...prev,
        stationId: user.stationAssignments[0].stationId,
      }));
    }
    // HON and ADMIN: No automatic filtering (can see all)
  }, [user]);

  const fetchData = async (): Promise<void> => {
    try {
      setLoading(true);
      const response = await apiService.getResponseTime(filters);
      console.log("Response Time API Response:", response);
      console.log("Trends:", response.trends);
      console.log("Current Shift Stats:", response.currentShiftStats);
      setData(response);
    } catch (error) {
      console.error("Error fetching response time data:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (): Promise<void> => {
    if (!data) return;
    const currentDate = new Date().toLocaleString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    await exportResponseTimeToPDF(data, currentDate, "response-time-chart");
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  // Filter trends by selected shift
  const filteredTrends = useMemo(() => {
    if (!data) return [];

    if (selectedShift === "all") {
      return data.trends.map((t) => ({
        ...t,
        value: t.total,
      }));
    }

    return data.trends.map((t) => ({
      ...t,
      value: t[selectedShift as "morning" | "evening" | "night"],
    }));
  }, [data, selectedShift]);

  // Calculate average response time for the selected shift
  const avgResponseTime = useMemo(() => {
    if (!data) return 0;

    if (selectedShift === "all") {
      return data.avgResponseTime;
    }

    const shiftKey = selectedShift.toUpperCase() as
      | "MORNING"
      | "EVENING"
      | "NIGHT";
    return data.responseTimeByShift[shiftKey] || 0;
  }, [data, selectedShift]);

  // Calculate shift-specific averages from currentShiftStats (today's data)
  const shiftAverages = useMemo(() => {
    if (!data) return { all: 0, morning: 0, evening: 0, night: 0 };

    return {
      all:
        (data.currentShiftStats?.MORNING?.avg || 0) +
        (data.currentShiftStats?.EVENING?.avg || 0) +
        (data.currentShiftStats?.NIGHT?.avg || 0),
      morning: data.currentShiftStats?.MORNING?.avg || 0,
      evening: data.currentShiftStats?.EVENING?.avg || 0,
      night: data.currentShiftStats?.NIGHT?.avg || 0,
    };
  }, [data]);

  // Create sortable data for tabular display
  const sortableResponseTrends: SortableResponseTrend[] = useMemo(() => {
    if (!data) return [];
    return data.trends.map((t) => ({
      date: t.date,
      morning: t.morning,
      evening: t.evening,
      night: t.night,
      total: t.total,
    }));
  }, [data]);

  const {
    sortedData: sortedResponseTrends,
    handleSort: handleResponseSort,
    getSortIcon: getResponseSortIcon,
    getSortClass: getResponseSortClass,
  } = useTableSort<SortableResponseTrend>(sortableResponseTrends);

  // Format response time in minutes and seconds
  const formatMinutes = (seconds: number) => {
    if (seconds === 0) return "-";
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="space-y-6 px-6 py-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Response Time Analysis
          </h1>
          <p className="text-sm text-gray-600">
            Track and improve response times across all shifts
          </p>
        </div>
        <div className="flex gap-3">
          {isAdmin && data && (
            <button
              onClick={() => exportResponseTimeToExcel(data)}
              style={{ backgroundColor: "#4F90C0" }}
              className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Excel
            </button>
          )}
          {/* All roles can export PDF */}
          <button
            onClick={handleExport}
            style={{ backgroundColor: "#4F90C0" }}
            className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      {data && (
        <div
          className={`grid grid-cols-1 gap-6 ${
            isShiftIncharge ? "md:grid-cols-1" : "md:grid-cols-4"
          }`}
        >
          {/* Show only current shift card for SHIFT_INCHARGE, all cards for MANAGER/ADMIN */}
          {!isShiftIncharge && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <Clock className="w-8 h-8 text-blue-500" />
              </div>
              <p className="text-sm text-gray-600">Avg Response Time</p>
              <p className="text-3xl font-bold text-blue-600 mt-2">
                {formatTime(Math.round(shiftAverages.all))}
              </p>
              <p className="text-xs text-gray-500 mt-1">All shifts combined</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "MORNING") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <TrendingUp className="w-8 h-8 text-green-500" />
              </div>
              <p className="text-sm text-gray-600">Morning Shift Avg</p>
              <p className="text-3xl font-bold text-green-600 mt-2">
                {formatTime(Math.round(shiftAverages.morning))}
              </p>
              <p className="text-xs text-gray-500 mt-1">08:30 AM - 02:30 PM</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "EVENING") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <TrendingUp className="w-8 h-8 text-orange-500" />
              </div>
              <p className="text-sm text-gray-600">Evening Shift Avg</p>
              <p className="text-3xl font-bold text-orange-600 mt-2">
                {formatTime(Math.round(shiftAverages.evening))}
              </p>
              <p className="text-xs text-gray-500 mt-1">02:30 PM - 08:30 PM</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "NIGHT") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <TrendingUp className="w-8 h-8 text-purple-500" />
              </div>
              <p className="text-sm text-gray-600">Night Shift Avg</p>
              <p className="text-3xl font-bold text-purple-600 mt-2">
                {formatTime(Math.round(shiftAverages.night))}
              </p>
              <p className="text-xs text-gray-500 mt-1">08:30 PM - 08:30 AM</p>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading response time data...</p>
        </div>
      ) : data ? (
        <>
          {/* Response Time Trends */}
          <div className="bg-white rounded-lg shadow p-6">
            {/* Title and Description */}
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-gray-900">
                Response Time Trends
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Monitor response time performance across different shifts
              </p>
            </div>

            {/* Filters Grid - First Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date Range
                </label>
                <select
                  value={dateRangePreset}
                  onChange={(e) => setDateRangePreset(e.target.value as any)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                >
                  <option value="24h">Last 24 Hours</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>
              {canSeeAllFilters && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Response Time
                  </label>
                  <select
                    value={filters.responseTimeFilter || "all"}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        responseTimeFilter: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                  >
                    <option value="all">All Responses</option>
                    <option value="less3">Less than 3 mins</option>
                    <option value="3to5">3-5 mins</option>
                    <option value="5to10">5-10 mins</option>
                    <option value="more10">More than 10 mins</option>
                  </select>
                </div>
              )}
              {canSeeAllFilters && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Room
                  </label>
                  <select
                    value={filters.roomId || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        roomId: e.target.value || undefined,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                  >
                    <option value="">All Rooms</option>
                    {rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.roomNumber} -{" "}
                        {typeof room.roomType === "object"
                          ? room.roomType?.name || room.roomType?.code
                          : room.roomType}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Filters Grid - Second Row */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Chart Type
                </label>
                <select
                  value={chartType}
                  onChange={(e) =>
                    setChartType(e.target.value as "line" | "bar")
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                >
                  <option value="line">Line Chart</option>
                  <option value="bar">Bar Chart</option>
                </select>
              </div>
              {canSeeAllFilters && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Shift Incharge
                  </label>
                  <select
                    value={(filters as any).loggedByUserId || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        loggedByUserId: e.target.value || undefined,
                      } as any)
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                  >
                    <option value="">All Incharges</option>
                    {shiftIncharges.map((incharge) => (
                      <option key={incharge.id} value={incharge.id}>
                        {incharge.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {canSeeWardFilter && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ward
                  </label>
                  <select
                    value={filters.stationId || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        stationId: e.target.value || undefined,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                    disabled={isHeadNurse || isShiftIncharge} // HN and SI have fixed ward
                  >
                    <option value="">All Wards</option>
                    {stations.map((station) => (
                      <option key={station.id} value={station.id}>
                        {station.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Custom Date Range (shown when custom is selected) */}
            {dateRangePreset === "custom" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={filters.dateRange?.start || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        dateRange: {
                          ...filters.dateRange!,
                          start: e.target.value,
                          end:
                            filters.dateRange?.end ||
                            new Date().toISOString().split("T")[0],
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={filters.dateRange?.end || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        dateRange: {
                          ...filters.dateRange!,
                          start: filters.dateRange?.start || "",
                          end: e.target.value,
                        },
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div className="hidden md:block"></div>
              </div>
            )}

            {/* Shift Selection Buttons */}
            <div className="flex gap-2 mb-6">
              {isShiftIncharge ? (
                /* SHIFT_INCHARGE: Show only their current shift button (non-clickable) */
                <div
                  style={{ backgroundColor: "#4F90C0" }}
                  className="px-4 py-2 rounded-lg font-medium text-white"
                >
                  {currentShift === "MORNING"
                    ? "Morning Shift"
                    : currentShift === "EVENING"
                    ? "Evening Shift"
                    : "Night Shift"}
                </div>
              ) : (
                /* MANAGER/ADMIN: Show all shift toggle buttons */
                <>
                  <button
                    onClick={() => setSelectedShift("all")}
                    style={
                      selectedShift === "all"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      selectedShift === "all"
                        ? "text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    All Shifts
                  </button>
                  <button
                    onClick={() => setSelectedShift("morning")}
                    style={
                      selectedShift === "morning"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      selectedShift === "morning"
                        ? "text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    Morning
                  </button>
                  <button
                    onClick={() => setSelectedShift("evening")}
                    style={
                      selectedShift === "evening"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      selectedShift === "evening"
                        ? "text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    Evening
                  </button>
                  <button
                    onClick={() => setSelectedShift("night")}
                    style={
                      selectedShift === "night"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      selectedShift === "night"
                        ? "text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    Night
                  </button>
                </>
              )}
            </div>

            {/* Response Time Chart */}
            <div id="response-time-chart" className="mb-6">
              <ResponseTimeChart
                data={data.trends}
                selectedShift={selectedShift}
                chartType={chartType}
                isShiftIncharge={isShiftIncharge}
                currentShift={currentShift}
              />
            </div>

            {/* Tabular Data */}
            <div className="border-t border-gray-200 pt-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">
                Daily Response Time Data
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th
                        onClick={() => handleResponseSort("date")}
                        className={`px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider ${getResponseSortClass(
                          "date"
                        )}`}
                      >
                        <div className="flex items-center gap-1">
                          Date
                          {getResponseSortIcon("date") && (
                            <span className="text-gray-400">
                              {getResponseSortIcon("date")}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleResponseSort("morning")}
                        className={`px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider ${getResponseSortClass(
                          "morning"
                        )}`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                          Morning
                          {getResponseSortIcon("morning") && (
                            <span className="text-gray-400">
                              {getResponseSortIcon("morning")}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleResponseSort("evening")}
                        className={`px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider ${getResponseSortClass(
                          "evening"
                        )}`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="w-2 h-2 bg-orange-500 rounded-full"></span>
                          Evening
                          {getResponseSortIcon("evening") && (
                            <span className="text-gray-400">
                              {getResponseSortIcon("evening")}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleResponseSort("night")}
                        className={`px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider ${getResponseSortClass(
                          "night"
                        )}`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          <span className="w-2 h-2 bg-purple-500 rounded-full"></span>
                          Night
                          {getResponseSortIcon("night") && (
                            <span className="text-gray-400">
                              {getResponseSortIcon("night")}
                            </span>
                          )}
                        </div>
                      </th>
                      <th
                        onClick={() => handleResponseSort("total")}
                        className={`px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider ${getResponseSortClass(
                          "total"
                        )}`}
                      >
                        <div className="flex items-center justify-center gap-1">
                          Average
                          {getResponseSortIcon("total") && (
                            <span className="text-gray-400">
                              {getResponseSortIcon("total")}
                            </span>
                          )}
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {sortedResponseTrends.map((trend, index) => (
                      <tr key={index} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                          {new Date(trend.date).toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-green-600 font-medium">
                          {formatMinutes(trend.morning)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-orange-600 font-medium">
                          {formatMinutes(trend.evening)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-purple-600 font-medium">
                          {formatMinutes(trend.night)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-bold text-gray-900">
                          {formatMinutes(trend.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50">
                    <tr>
                      <td className="px-4 py-3 text-sm font-bold text-gray-900">
                        Average
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-green-600">
                        {(() => {
                          const validTrends = data.trends.filter(
                            (t) => t.morning > 0
                          );
                          const avg =
                            validTrends.length > 0
                              ? validTrends.reduce(
                                  (sum, t) => sum + t.morning,
                                  0
                                ) / validTrends.length
                              : 0;
                          return formatMinutes(avg);
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-orange-600">
                        {(() => {
                          const validTrends = data.trends.filter(
                            (t) => t.evening > 0
                          );
                          const avg =
                            validTrends.length > 0
                              ? validTrends.reduce(
                                  (sum, t) => sum + t.evening,
                                  0
                                ) / validTrends.length
                              : 0;
                          return formatMinutes(avg);
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-purple-600">
                        {(() => {
                          const validTrends = data.trends.filter(
                            (t) => t.night > 0
                          );
                          const avg =
                            validTrends.length > 0
                              ? validTrends.reduce(
                                  (sum, t) => sum + t.night,
                                  0
                                ) / validTrends.length
                              : 0;
                          return formatMinutes(avg);
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-gray-900">
                        {(() => {
                          const validTrends = data.trends.filter(
                            (t) => t.total > 0
                          );
                          const avg =
                            validTrends.length > 0
                              ? validTrends.reduce(
                                  (sum, t) => sum + t.total,
                                  0
                                ) / validTrends.length
                              : 0;
                          return formatMinutes(avg);
                        })()}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <p className="text-gray-500">No data available</p>
        </div>
      )}
    </div>
  );
};

export default CallsResponseTimeDashboard;
