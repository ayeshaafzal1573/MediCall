import React, { useState, useEffect, useMemo } from "react";
import { BarChart3, Download, Filter } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import type { DashboardFilters } from "../../../types";
import { exportCallsFrequencyToPDF } from "../../../utils/pdfExport";
import { exportCallsFrequencyToExcel } from "../../../utils/excelExport";
import CallsFrequencyBarChart from "../../../components/charts/CallsFrequencyBarChart";

const CallsFrequencyDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<any[]>([]);
  const [data, setData] = useState<{
    totalCalls: number;
    callsByShift: Record<string, number>;
    currentShiftStats: Record<string, number>; // Today's data for KPI cards
    trends: Array<{
      date: string;
      morning: number;
      evening: number;
      night: number;
    }>;
    min: number;
    max: number;
    avg: number;
  } | null>(null);
  const [dateRangePreset, setDateRangePreset] = useState<
    "24h" | "7d" | "30d" | "custom"
  >("7d");
  const [selectedShift, setSelectedShift] = useState<
    "total" | "morning" | "evening" | "night"
  >("total");
  const [filters, setFilters] = useState<DashboardFilters>({
    dateRange: {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0],
      end: new Date().toISOString().split("T")[0],
    },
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

  // Fetch rooms for filter
  useEffect(() => {
    const fetchRooms = async () => {
      try {
        const response = await apiService.getRooms();
        setRooms(response.rooms);
      } catch (error) {
        console.error("Error fetching rooms:", error);
      }
    };
    fetchRooms();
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
      const response = await apiService.getCallFrequency(filters);
      console.log("API Response:", response);
      console.log("Trends:", response.trends);
      setData(response);
    } catch (error) {
      console.error("Error fetching call frequency data:", error);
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
    exportCallsFrequencyToPDF(data, currentDate);
  };

  // Filter trends by selected shift
  const filteredTrends = useMemo(() => {
    if (!data) return [];

    if (selectedShift === "total") {
      return data.trends.map((t) => ({
        ...t,
        value: t.morning + t.evening + t.night,
      }));
    }

    return data.trends.map((t) => ({
      ...t,
      value: t[selectedShift as "morning" | "evening" | "night"],
    }));
  }, [data, selectedShift]);

  // Calculate shift-specific totals from currentShiftStats (today's data)
  const shiftTotals = useMemo(() => {
    if (!data) return { total: 0, morning: 0, evening: 0, night: 0 };

    return {
      total:
        (data.currentShiftStats?.MORNING || 0) +
        (data.currentShiftStats?.EVENING || 0) +
        (data.currentShiftStats?.NIGHT || 0),
      morning: data.currentShiftStats?.MORNING || 0,
      evening: data.currentShiftStats?.EVENING || 0,
      night: data.currentShiftStats?.NIGHT || 0,
    };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-2">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Calls Frequency Analysis
          </h1>
          <p className="text-gray-600 mt-1">
            Monitor call patterns across different shifts
          </p>
        </div>
        <div className="flex gap-3">
          {user?.role === "ADMIN" && data && (
            <button
              onClick={() => exportCallsFrequencyToExcel(data)}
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
                <BarChart3 className="w-8 h-8 text-blue-500" />
              </div>
              <p className="text-sm text-gray-600">Total Calls</p>
              <p className="text-3xl font-bold text-blue-600 mt-2">
                {shiftTotals.total}
              </p>
              <p className="text-xs text-gray-500 mt-1">All shifts combined</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "MORNING") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <BarChart3 className="w-8 h-8 text-green-500" />
              </div>
              <p className="text-sm text-gray-600">Morning Shift</p>
              <p className="text-3xl font-bold text-green-600 mt-2">
                {shiftTotals.morning}
              </p>
              <p className="text-xs text-gray-500 mt-1">08:30 AM - 02:30 PM</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "EVENING") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <BarChart3 className="w-8 h-8 text-orange-500" />
              </div>
              <p className="text-sm text-gray-600">Evening Shift</p>
              <p className="text-3xl font-bold text-orange-600 mt-2">
                {shiftTotals.evening}
              </p>
              <p className="text-xs text-gray-500 mt-1">02:30 PM - 08:30 PM</p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "NIGHT") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <BarChart3 className="w-8 h-8 text-purple-500" />
              </div>
              <p className="text-sm text-gray-600">Night Shift</p>
              <p className="text-3xl font-bold text-purple-600 mt-2">
                {shiftTotals.night}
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
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading call frequency data...</p>
        </div>
      ) : data ? (
        <>
          {/* Call Frequency Trends */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">
                  Call Frequency Trends
                </h2>
                <p className="text-sm text-gray-600 mt-1">
                  Daily call distribution by shift over the selected period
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
                    onClick={() => setSelectedShift("total")}
                    style={
                      selectedShift === "total"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${
                      selectedShift === "total"
                        ? "text-white"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    Total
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

            {/* Bar Chart */}
            <div className="mb-4">
              <CallsFrequencyBarChart
                data={data.trends}
                selectedShift={selectedShift}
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

export default CallsFrequencyDashboard;
