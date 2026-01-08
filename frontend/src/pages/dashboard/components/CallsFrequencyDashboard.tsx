import React, { useState, useEffect, useMemo } from "react";
import { BarChart3, Download, Calendar, Filter } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import type { DashboardFilters, Shift } from "../../../types";
import { exportCallsFrequencyToPDF } from "../../../utils/pdfExport";

const CallsFrequencyDashboard: React.FC = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<any[]>([]);
  const [data, setData] = useState<{
    totalCalls: number;
    callsByShift: Record<string, number>;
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

  // Calculate shift-specific totals
  const shiftTotals = useMemo(() => {
    if (!data) return { total: 0, morning: 0, evening: 0, night: 0 };

    return {
      total: data.totalCalls,
      morning: data.callsByShift.MORNING || 0,
      evening: data.callsByShift.EVENING || 0,
      night: data.callsByShift.NIGHT || 0,
    };
  }, [data]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">
            Calls Frequency Analysis
          </h1>
          <p className="text-gray-600 mt-1">
            Monitor call patterns across different shifts
          </p>
        </div>
        <div className="flex gap-3">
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
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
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
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <BarChart3 className="w-8 h-8 text-green-500" />
            </div>
            <p className="text-sm text-gray-600">Morning Shift</p>
            <p className="text-3xl font-bold text-green-600 mt-2">
              {shiftTotals.morning}
            </p>
            <p className="text-xs text-gray-500 mt-1">06:30 AM - 02:30 PM</p>
          </div>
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
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-2">
              <BarChart3 className="w-8 h-8 text-purple-500" />
            </div>
            <p className="text-sm text-gray-600">Night Shift</p>
            <p className="text-3xl font-bold text-purple-600 mt-2">
              {shiftTotals.night}
            </p>
            <p className="text-xs text-gray-500 mt-1">08:30 PM - 06:30 AM</p>
          </div>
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
                    {room.roomNumber} - {room.roomType}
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
            </div>

            {/* Chart Placeholder */}
            <div className="h-64 flex items-center justify-center bg-gray-50 rounded-lg mb-4">
              <div className="text-center">
                <BarChart3 className="w-16 h-16 text-gray-400 mx-auto mb-2" />
                <p className="text-gray-500">Chart visualization coming soon</p>
                <p className="text-sm text-gray-400 mt-1">
                  Data available: {filteredTrends.length} data points
                </p>
                {filteredTrends.length > 0 && (
                  <div className="mt-4 text-xs text-gray-500">
                    Average:{" "}
                    {(
                      filteredTrends.reduce(
                        (sum, t) => sum + (t.value || 0),
                        0
                      ) / filteredTrends.length
                    ).toFixed(1)}{" "}
                    total calls per period
                  </div>
                )}
              </div>
            </div>

            {/* Historical Data Table */}
            {filteredTrends.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                        Date
                      </th>
                      {selectedShift === "total" && (
                        <>
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                            Morning
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                            Evening
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                            Night
                          </th>
                          <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                            Total
                          </th>
                        </>
                      )}
                      {selectedShift !== "total" && (
                        <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">
                          Calls
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredTrends.map((trend) => (
                      <tr key={trend.date}>
                        <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                          {new Date(trend.date).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                        {selectedShift === "total" && (
                          <>
                            <td className="px-4 py-2 whitespace-nowrap text-gray-600">
                              {trend.morning}
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap text-gray-600">
                              {trend.evening}
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap text-gray-600">
                              {trend.night}
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap font-semibold text-gray-900">
                              {trend.value}
                            </td>
                          </>
                        )}
                        {selectedShift !== "total" && (
                          <td className="px-4 py-2 whitespace-nowrap font-semibold text-gray-900">
                            {trend.value}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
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
