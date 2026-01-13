import React, { useState, useEffect, useMemo } from "react";
import { Clock, Download, Filter, TrendingUp } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import type { DashboardFilters } from "../../../types";
import { exportResponseTimeToPDF } from "../../../utils/pdfExport";
import { exportResponseTimeToExcel } from "../../../utils/excelExport";
import ResponseTimeChart from "../../../components/charts/ResponseTimeChart";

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

  // Update filters when user changes (for SHIFT_INCHARGE station filtering)
  useEffect(() => {
    if (user?.role === "SHIFT_INCHARGE" && user.stationAssignments?.[0]) {
      setFilters((prev) => ({
        ...prev,
        stationId: user.stationAssignments[0].stationId,
      }));
    }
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

  const handleExport = (): void => {
    if (!data) return;
    const currentDate = new Date().toLocaleString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
    exportResponseTimeToPDF(data, currentDate);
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-2">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Response Time Analysis
          </h1>
          <p className="text-gray-600 mt-1">
            Track and improve response times across all shifts
          </p>
        </div>
        <div className="flex gap-3">
          {user?.role === "ADMIN" && data && (
            <button
              onClick={() => exportResponseTimeToExcel(data)}
              style={{ backgroundColor: "#4F90C0" }}
              className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Excel
            </button>
          )}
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

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center gap-4 flex-wrap">
          <Filter className="w-5 h-5 text-gray-500" />
          <div className="flex gap-4 flex-wrap">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Date Range
              </label>
              <select
                value={dateRangePreset}
                onChange={(e) => setDateRangePreset(e.target.value as any)}
                className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
              >
                <option value="24h">Last 24 hrs</option>
                <option value="7d">Last 7d</option>
                <option value="30d">Last 30d</option>
                <option value="custom">Custom Date Range</option>
              </select>
            </div>
            {dateRangePreset === "custom" && (
              <>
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
                    className="px-3 py-2 border border-gray-300 rounded-lg"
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
                    className="px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </>
            )}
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
                className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
              >
                <option value="all">All Responses</option>
                <option value="less3">Less than 3 mins</option>
                <option value="3to5">3-5 mins</option>
                <option value="5to10">5-10 mins</option>
                <option value="more10">More than 10 mins</option>
              </select>
            </div>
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
                className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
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
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Chart Type
              </label>
              <select
                value={chartType}
                onChange={(e) => setChartType(e.target.value as "line" | "bar")}
                className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
              >
                <option value="line">Line Chart</option>
                <option value="bar">Bar Chart</option>
              </select>
            </div>
            {user?.role === "ADMIN" || user?.role === "HOUSE_OF_NURSING" ? (
              <>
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
                    className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                  >
                    <option value="">All Incharges</option>
                    {shiftIncharges.map((incharge) => (
                      <option key={incharge.id} value={incharge.id}>
                        {incharge.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Station/Ward
                  </label>
                  <select
                    value={filters.stationId || ""}
                    onChange={(e) =>
                      setFilters({
                        ...filters,
                        stationId: e.target.value || undefined,
                      })
                    }
                    className="px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                  >
                    <option value="">All Wards</option>
                    {stations.map((station) => (
                      <option key={station.id} value={station.id}>
                        {station.name}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading response time data...</p>
        </div>
      ) : data ? (
        <>
          {/* Response Time Trends */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  Response Time Trends
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  Monitor response time performance across different shifts
                </p>
              </div>
            </div>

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
            <div className="mb-4">
              <ResponseTimeChart
                data={data.trends}
                selectedShift={selectedShift}
                chartType={chartType}
                isShiftIncharge={isShiftIncharge}
                currentShift={currentShift}
              />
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
