import React, { useState, useEffect, useMemo } from "react";
import { Bell, TrendingUp, Download } from "lucide-react";
import { useAuth } from "../../auth/hooks/useAuth";
import { apiService } from "../../../services/api";
import type { DashboardFilters } from "../../../types";
import { exportCallsFrequencyToExcel } from "../../../utils/excelExport";
import CallsFrequencyBarChart from "../../../components/charts/CallsFrequencyBarChart";
import { useTableSort } from "../../../hooks/useTableSort";
import { useShiftTimings } from "../../../hooks/useShiftTimings";
import { UniversalDropdown } from "../../../components/UniversalDropdown";
import { formatRoom } from "../../../utils/formatRoom";

// Sortable trend type for table
type SortableTrend = {
  date: string;
  morning: number;
  evening: number;
  night: number;
  total: number;
  morningPercent: number;
  eveningPercent: number;
  nightPercent: number;
};

const CallsFrequencyDashboard: React.FC = () => {
  const { user } = useAuth();
  const { getCurrentShift, getShiftTimingDisplay } = useShiftTimings();

  const [loading, setLoading] = useState(true);
  const [rooms, setRooms] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  const [shiftIncharges, setShiftIncharges] = useState<any[]>([]);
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
  const [selectedIncharge, setSelectedIncharge] = useState<string>("");
  const [responseTimeFilter, setResponseTimeFilter] = useState<string>("all");
  const [chartType, setChartType] = useState<"line" | "bar">("bar");
  const [filters, setFilters] = useState<DashboardFilters>({
    dateRange: {
      start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .split("T")[0],
      end: new Date().toISOString().split("T")[0],
    },
    responseTimeFilter: "all",
  });

  const currentShift = getCurrentShift();
  const isShiftIncharge = user?.role === "SNI";
  const isHeadNurse = user?.role === "HN";
  const isHouseOfNursing = user?.role === "HON";
  const isAdmin = user?.role === "ADMIN";

  // Determine if user can see all filters or only ward filter
  const canSeeAllFilters = isAdmin || isHouseOfNursing || isHeadNurse;
  const canSeeWardFilter = isAdmin || isHouseOfNursing || isHeadNurse;

  // Fetch rooms, stations, and shift incharges for filters
  useEffect(() => {
    const fetchFilterData = async () => {
      try {
        const [roomsRes, stationsRes, usersRes] = await Promise.all([
          apiService.getRooms(),
          canSeeWardFilter
            ? apiService.getStations()
            : Promise.resolve({ stations: [] }),
          apiService.getUsers({ role: "SNI" }),
        ]);
        setRooms(roomsRes.rooms);
        if (canSeeWardFilter) {
          setStations(stationsRes.stations);
        }
        setShiftIncharges(usersRes.users || []);
      } catch (error) {
        console.error("Error fetching filter data:", error);
      }
    };
    fetchFilterData();
  }, [canSeeWardFilter]);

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
    const assignedStationId = user?.stationAssignments?.[0]?.stationId;
    if (user?.role === "SNI" && assignedStationId) {
      // SNI: Only their assigned ward & shift
      setFilters((prev) => ({
        ...prev,
        stationId: [assignedStationId],
      }));
    }
    // HN, HON, ADMIN: No automatic filtering (can see all)
  }, [user]);

  // Sync selectedIncharge with filters
  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      loggedByUserId: selectedIncharge || undefined,
    }));
  }, [selectedIncharge]);

  // Sync responseTimeFilter with filters
  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      responseTimeFilter: responseTimeFilter as any,
    }));
  }, [responseTimeFilter]);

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

  // Calculate shift-specific totals from callsByShift (selected date range)
  const shiftTotals = useMemo(() => {
    if (!data) return { total: 0, morning: 0, evening: 0, night: 0 };

    return {
      total:
        (data.callsByShift?.MORNING || 0) +
        (data.callsByShift?.EVENING || 0) +
        (data.callsByShift?.NIGHT || 0),
      morning: data.callsByShift?.MORNING || 0,
      evening: data.callsByShift?.EVENING || 0,
      night: data.callsByShift?.NIGHT || 0,
    };
  }, [data]);

  // Create sortable data for tabular display
  const sortableTrends: SortableTrend[] = useMemo(() => {
    if (!data) return [];
    return data.trends.map((t) => {
      const total = t.morning + t.evening + t.night;
      return {
        date: t.date,
        morning: t.morning,
        evening: t.evening,
        night: t.night,
        total,
        morningPercent: total > 0 ? Math.round((t.morning / total) * 100) : 0,
        eveningPercent: total > 0 ? Math.round((t.evening / total) * 100) : 0,
        nightPercent: total > 0 ? Math.round((t.night / total) * 100) : 0,
      };
    });
  }, [data]);

  const [globalSearch, setGlobalSearch] = React.useState("");

  const {
    sortedData: sortedTrends,
    handleSort,
    getSortIcon,
  } = useTableSort<SortableTrend>(sortableTrends, undefined, "calls_frequency");

  const filteredTrends = React.useMemo(() => {
    if (!globalSearch.trim()) return sortedTrends;
    const query = globalSearch.toLowerCase().trim();
    return sortedTrends.filter((t) => {
      const dateStr = new Date(t.date).toLocaleDateString("en-US", {
        weekday: "short", month: "short", day: "numeric",
      }).toLowerCase();
      return (
        dateStr.includes(query) ||
        String(t.morning).includes(query) ||
        String(t.evening).includes(query) ||
        String(t.night).includes(query) ||
        String(t.total).includes(query) ||
        String(t.morningPercent).includes(query) ||
        String(t.eveningPercent).includes(query) ||
        String(t.nightPercent).includes(query)
      );
    });
  }, [sortedTrends, globalSearch]);

  return (
    <div className="space-y-6 px-6 py-6">
      {/* Header */}
      <div className="flex justify-between items-start mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">
            Calls Frequency Analysis
          </h1>
          <p className="text-sm text-gray-600">
            Monitor call patterns across different shifts
          </p>
        </div>
        <div className="flex gap-3">
          {isAdmin && data && (
            <>
              <button
                onClick={() => exportCallsFrequencyToExcel(data)}
                style={{ backgroundColor: "#4F90C0" }}
                className="px-4 py-2 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export Excel
              </button>
              
            </>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      {data && (
        <div
          className={`grid grid-cols-4 gap-6 ${isShiftIncharge ? "md:grid-cols-1" : "md:grid-cols-4"
            }`}
        >
          {/* Show only current shift card for SNI, all cards for HON/ADMIN */}
          {!isShiftIncharge && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <Bell className="w-8 h-8 text-blue-500" />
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
                <TrendingUp className="w-8 h-8 text-green-500" />
              </div>
              <p className="text-sm text-gray-600">Morning Shift</p>
              <p className="text-3xl font-bold text-green-600 mt-2">
                {shiftTotals.morning}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {getShiftTimingDisplay("MORNING")}
              </p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "EVENING") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <TrendingUp className="w-8 h-8 text-orange-500" />
              </div>
              <p className="text-sm text-gray-600">Evening Shift</p>
              <p className="text-3xl font-bold text-orange-600 mt-2">
                {shiftTotals.evening}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {getShiftTimingDisplay("EVENING")}
              </p>
            </div>
          )}
          {(!isShiftIncharge || currentShift === "NIGHT") && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-2">
                <TrendingUp className="w-8 h-8 text-purple-500" />
              </div>
              <p className="text-sm text-gray-600">Night Shift</p>
              <p className="text-3xl font-bold text-purple-600 mt-2">
                {shiftTotals.night}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {getShiftTimingDisplay("NIGHT")}
              </p>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading call frequency data...</p>
        </div>
      ) : data ? (
        <>
          {/* Call Frequency Trends */}
          <div className="bg-white rounded-lg shadow p-6">
            {/* Title and Description */}
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-gray-900">
                Call Frequency Trends
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                Daily call distribution by shift over the selected period
              </p>
            </div>

            {/* Filters */}
            <div
              className={`mb-6 grid grid-cols-1 gap-4 md:items-end ${dateRangePreset === "custom"
                  ? "md:grid-cols-2 xl:grid-cols-5"
                  : canSeeAllFilters
                    ? "md:grid-cols-3"
                    : canSeeWardFilter
                      ? "md:grid-cols-2"
                      : "md:grid-cols-1"
                }`}
            >
              <div className="w-full">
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
              {dateRangePreset === "custom" ? (
                <>
                  <div className="w-full">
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
                      className="h-[42px] w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                  <div className="w-full">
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
                      className="h-[42px] w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>
                </>
              ) : null}
              {/* Ward Filter (Universal Dropdown) */}
              {canSeeWardFilter && (
                <div className="w-full">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Ward
                  </label>
                  <UniversalDropdown
                    label="Ward"
                    items={stations}
                    selected={filters.stationId || []}
                    onChange={(ids) =>
                      setFilters({
                        ...filters,
                        stationId: ids.length ? ids : undefined,
                      })
                    }
                    multiple={true}
                    disabled={isShiftIncharge}
                  />
                </div>
              )}
              {/* Room Filter (Universal Dropdown) */}
              {canSeeAllFilters && (
                <div className="w-full">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Room
                  </label>
                  <UniversalDropdown
                    label="Room"
                    items={rooms}
                    selected={filters.roomId || []}
                    onChange={(ids) =>
                      setFilters({
                        ...filters,
                        roomId: ids.length ? ids : undefined,
                      })
                    }
                    multiple={true}
                    formatItemLabel={(room) => formatRoom(room.roomNumber || room.id)}
                  />
                </div>
              )}
              {/* Shift Incharge Filter */}
              {canSeeAllFilters && (
                <div className="w-full">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Shift Incharge
                  </label>
                  <select
                    value={selectedIncharge}
                    onChange={(e) => setSelectedIncharge(e.target.value)}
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
              {/* Response Time Filter */}
              {canSeeAllFilters && (
                <div className="w-full">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Response Time
                  </label>
                  <select
                    value={responseTimeFilter}
                    onChange={(e) => setResponseTimeFilter(e.target.value)}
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
              {/* Chart Type Selector */}
              <div className="w-full">
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Chart Type
                </label>
                <select
                  value={chartType}
                  onChange={(e) => setChartType(e.target.value as "line" | "bar")}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg cursor-pointer"
                >
                  <option value="bar">Bar Chart</option>
                  <option value="line">Line Chart</option>
                </select>
              </div>
            </div>

            {/* Shift Selection Buttons */}
            <div className="flex gap-2 mb-6">
              {isShiftIncharge ? (
                /* SNI: Show only their current shift button (non-clickable) */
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
                /* ADMIN, HON, HN: Show all shift toggle buttons */
                <>
                  <button
                    onClick={() => setSelectedShift("total")}
                    style={
                      selectedShift === "total"
                        ? { backgroundColor: "#4F90C0" }
                        : {}
                    }
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${selectedShift === "total"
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
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${selectedShift === "morning"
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
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${selectedShift === "evening"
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
                    className={`px-4 py-2 rounded-lg font-medium transition-colors cursor-pointer ${selectedShift === "night"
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
            <div id="calls-frequency-chart" className="mb-6">
              <CallsFrequencyBarChart
                data={data.trends}
                selectedShift={selectedShift}
                chartType={chartType}
                isShiftIncharge={isShiftIncharge}
                currentShift={currentShift}
              />
            </div>

            {/* Tabular Data */}
            <div className="border-t border-gray-200 pt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">
                  Daily Call Frequency Data
                </h3>
                <div className="relative w-72">
                  <input
                    type="text"
                    placeholder="Search across all columns..."
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:border-blue-400 focus:ring-1 focus:ring-blue-100 outline-none"
                  />
                  <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      {[
                        { key: "date", label: "Date", align: "text-left" },
                        { key: "morning", label: "Morning", align: "text-center" },
                        { key: "evening", label: "Evening", align: "text-center" },
                        { key: "night", label: "Night", align: "text-center" },
                        { key: "total", label: "Total", align: "text-center" },
                        { key: "morningPercent", label: "Morning %", align: "text-center" },
                        { key: "eveningPercent", label: "Evening %", align: "text-center" },
                        { key: "nightPercent", label: "Night %", align: "text-center" },
                      ].map((col) => (
                        <th
                          key={col.key}
                          onClick={() => handleSort(col.key)}
                          className={`px-4 py-3 ${col.align} text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer select-none hover:text-gray-700 transition-colors`}
                        >
                          <div className={`flex items-center gap-1 ${col.align === "text-center" ? "justify-center" : ""}`}>
                            {col.label}
                            {getSortIcon(col.key) || (
                              <svg className="w-3 h-3 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" /></svg>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {filteredTrends.map((trend, index) => (
                      <tr key={index} className="hover:bg-gray-50">
                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">
                          {new Date(trend.date).toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                          })}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-green-600 font-medium">
                          {trend.morning}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-orange-600 font-medium">
                          {trend.evening}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center text-purple-600 font-medium">
                          {trend.night}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-bold text-gray-900">
                          {trend.total}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-bold text-blue-600">
                          {trend.morningPercent}%
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-bold text-orange-600">
                          {trend.eveningPercent}%
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-sm text-center font-bold text-purple-600">
                          {trend.nightPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-gray-50">
                    <tr>
                      <td className="px-4 py-3 text-sm font-bold text-gray-900">
                        Total
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-green-600">
                        {data.trends.reduce((sum, t) => sum + t.morning, 0)}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-orange-600">
                        {data.trends.reduce((sum, t) => sum + t.evening, 0)}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-purple-600">
                        {data.trends.reduce((sum, t) => sum + t.night, 0)}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-gray-900">
                        {data.trends.reduce(
                          (sum, t) => sum + t.morning + t.evening + t.night,
                          0,
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-blue-600">
                        {(() => {
                          const total = data.trends.reduce(
                            (sum, t) => sum + t.morning + t.evening + t.night,
                            0,
                          );
                          const morningTotal = data.trends.reduce(
                            (sum, t) => sum + t.morning, 0,
                          );
                          return total > 0 ? Math.round((morningTotal / total) * 100) + "%" : "0%";
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-orange-600">
                        {(() => {
                          const total = data.trends.reduce(
                            (sum, t) => sum + t.morning + t.evening + t.night,
                            0,
                          );
                          const eveningTotal = data.trends.reduce(
                            (sum, t) => sum + t.evening, 0,
                          );
                          return total > 0 ? Math.round((eveningTotal / total) * 100) + "%" : "0%";
                        })()}
                      </td>
                      <td className="px-4 py-3 text-sm text-center font-bold text-purple-600">
                        {(() => {
                          const total = data.trends.reduce(
                            (sum, t) => sum + t.morning + t.evening + t.night,
                            0,
                          );
                          const nightTotal = data.trends.reduce(
                            (sum, t) => sum + t.night, 0,
                          );
                          return total > 0 ? Math.round((nightTotal / total) * 100) + "%" : "0%";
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

export default CallsFrequencyDashboard;
